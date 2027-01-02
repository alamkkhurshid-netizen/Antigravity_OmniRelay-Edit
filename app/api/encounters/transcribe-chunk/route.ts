import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { cleanEnvValue } from "@/lib/ai/model-resolver";
import { NO_STORE_HEADERS } from "@/lib/patient/security";
import {
  buildWhisperClinicalPrompt,
  normalizeConsultationLanguageCode,
  selectWhisperModelForLanguage,
} from "@/lib/encounters/mom-types";

export const dynamic = "force-dynamic";

const MAX_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB limit per 90s compressed slice

const MIME_TO_EXT: Array<[string, string]> = [
  ["mp4", "audio.mp4"],
  ["m4a", "audio.m4a"],
  ["mpeg", "audio.mp3"],
  ["mp3", "audio.mp3"],
  ["ogg", "audio.ogg"],
  ["wav", "audio.wav"],
  ["webm", "audio.webm"],
];

function filenameForMime(mime: string): string {
  const low = (mime || "").toLowerCase();
  for (const [needle, ext] of MIME_TO_EXT) {
    if (low.includes(needle)) return ext;
  }
  return "audio.webm";
}

export async function POST(request: Request) {
  const { user, organization, memberRole, isVisitingDoctorOnly } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE_HEADERS });
  }
  if (!organization?.id || (!memberRole && !isVisitingDoctorOnly)) {
    return NextResponse.json(
      { error: "Active clinic staff or doctor access is required." },
      { status: 403, headers: NO_STORE_HEADERS },
    );
  }

  const [scribeFull, scribeCap] = await Promise.all([
    checkFeatureEntitlement(String(organization.id), "visit_notes_scribe"),
    checkFeatureEntitlement(String(organization.id), "visit_notes_scribe_capped"),
  ]);
  if (!scribeFull.allowed && !scribeCap.allowed) {
    return NextResponse.json(
      { error: scribeFull.reason || "Visit Notes Scribe transcription requires Voice Starter or Pro Growth Suite.", code: "UPGRADE_REQUIRED" },
      { status: 402, headers: NO_STORE_HEADERS },
    );
  }

  const groqKey = cleanEnvValue(process.env.GROQ_API_KEY, "GROQ_API_KEY");
  const openaiKey = cleanEnvValue(process.env.OPENAI_API_KEY, "OPENAI_API_KEY");
  const geminiKey = cleanEnvValue(process.env.GEMINI_API_KEY, "GEMINI_API_KEY");
  if (!groqKey && !openaiKey && !geminiKey) {
    return NextResponse.json(
      { error: "Voice transcription service is not configured." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const formData = await request.formData().catch(() => null);
  if (formData?.get("consentConfirmed") !== "true") {
    return NextResponse.json(
      { error: "Explicit patient verbal consent confirmation is required before transcribing audio." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }
  const audioEntry = formData?.get("audio");
  if (!(audioEntry instanceof Blob) || audioEntry.size === 0) {
    return NextResponse.json(
      { error: "Audio slice is required." },
      { status: 400, headers: NO_STORE_HEADERS },
    );
  }

  if (audioEntry.size > MAX_CHUNK_BYTES) {
    return NextResponse.json(
      { error: "Audio slice exceeds 4 MB limit. Please slice recordings into 90-second intervals." },
      { status: 413, headers: NO_STORE_HEADERS },
    );
  }

  const rawLang = String(formData?.get("language") ?? "").trim();
  const languageCode = normalizeConsultationLanguageCode(rawLang);
  const mime = audioEntry.type || "audio/webm";
  const preferredModel = selectWhisperModelForLanguage(languageCode);
  const promptText = buildWhisperClinicalPrompt(languageCode);

  async function callGroq(model: "whisper-large-v3-turbo" | "whisper-large-v3") {
    if (!groqKey) return null;
    const fd = new FormData();
    fd.append("file", audioEntry as Blob, filenameForMime(mime));
    fd.append("model", model);
    fd.append("temperature", "0");
    fd.append("response_format", "json");
    if (languageCode === "en") {
      fd.append("prompt", promptText);
    }
    if (languageCode) {
      fd.append("language", languageCode);
    }
    return fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqKey}` },
      body: fd,
    }).catch(() => null);
  }

  async function callOpenAiWhisper() {
    if (!openaiKey) return null;
    const fd = new FormData();
    fd.append("file", audioEntry as Blob, filenameForMime(mime));
    fd.append("model", "whisper-1");
    fd.append("temperature", "0");
    fd.append("response_format", "json");
    if (languageCode === "en") {
      fd.append("prompt", promptText);
    }
    if (languageCode) {
      fd.append("language", languageCode);
    }
    return fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${openaiKey}` },
      body: fd,
    }).catch(() => null);
  }

  async function callGeminiAudio(): Promise<{ text: string; modelUsed: string } | null> {
    if (!geminiKey) return null;
    try {
      const arrayBuf = await (audioEntry as Blob).arrayBuffer();
      const base64Audio = Buffer.from(arrayBuf).toString("base64");
      const cleanMime = mime.split(";")[0].trim() || "audio/webm";
      const model = cleanEnvValue(process.env.GEMINI_MODEL, "GEMINI_MODEL") || "gemini-flash-lite-latest";
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `Transcribe this Indian outpatient doctor-patient consultation accurately in the spoken language or clean English/code-mixed medical text${languageCode ? ` (primary language hint: ${languageCode})` : " (speaker may use English, Hindi, Bengali, regional Indian languages, or Hinglish/Banglish)"}. Preserve exact symptoms, test names (e.g., ultrasound, blood tests), and dosages. Never invent or hallucinate unrelated words. Output only the transcribed text with no commentary.`,
                  },
                  {
                    inlineData: {
                      mimeType: cleanMime,
                      data: base64Audio,
                    },
                  },
                ],
              },
            ],
            generationConfig: { temperature: 0, maxOutputTokens: 2048 },
          }),
        },
      );
      if (!res.ok) return null;
      const json = (await res.json().catch(() => null)) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      } | null;
      const text = json?.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("").trim() || "";
      return text ? { text, modelUsed: model } : null;
    } catch {
      return null;
    }
  }

  // Raw audio stays ephemeral for this single request and is discarded immediately upon return.
  // Prefer Gemini multimodal audio first for Auto & Indian regional languages (prevents Whisper English hallucinations on Bengali/regional speech).
  if (geminiKey && (!languageCode || (languageCode !== "en" && languageCode !== "hi"))) {
    const geminiPrimary = await callGeminiAudio();
    if (geminiPrimary) {
      const cleaned = geminiPrimary.text.replace(/\s+/g, " ").trim();
      return NextResponse.json(
        {
          text: cleaned,
          modelUsed: geminiPrimary.modelUsed,
          languageCode: languageCode || "auto",
          mimeType: mime,
        },
        { status: 200, headers: NO_STORE_HEADERS },
      );
    }
  }

  let modelUsed: string = preferredModel;
  let sttRes = await callGroq(preferredModel);
  if ((!sttRes || !sttRes.ok) && preferredModel === "whisper-large-v3" && groqKey) {
    // Graceful fallback to turbo if large-v3 encounters temporary capacity limits
    modelUsed = "whisper-large-v3-turbo";
    sttRes = await callGroq("whisper-large-v3-turbo");
  }

  if ((!sttRes || !sttRes.ok) && openaiKey) {
    modelUsed = "openai-whisper-1";
    sttRes = await callOpenAiWhisper();
  }

  if (!sttRes || !sttRes.ok) {
    const geminiResult = await callGeminiAudio();
    if (geminiResult) {
      const cleaned = geminiResult.text.replace(/\s+/g, " ").trim();
      return NextResponse.json(
        { text: cleaned, modelUsed: geminiResult.modelUsed, languageCode: languageCode || "auto" },
        { headers: NO_STORE_HEADERS },
      );
    }
  }

  if (!sttRes) {
    return NextResponse.json(
      { error: "Unable to reach speech transcription provider." },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }

  if (!sttRes.ok) {
    await sttRes.text().catch(() => "");
    return NextResponse.json(
      { error: `Transcription failed (${sttRes.status}). Please retry shortly.` },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = (await sttRes.json().catch(() => ({}))) as { text?: string };
  const text = String(parsed.text ?? "").replace(/\s+/g, " ").trim();

  return NextResponse.json({ text, modelUsed, languageCode: languageCode || "auto" }, { headers: NO_STORE_HEADERS });
}
