import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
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

  const groqKey = cleanEnvValue(process.env.GROQ_API_KEY, "GROQ_API_KEY");
  if (!groqKey) {
    return NextResponse.json(
      { error: "Voice transcription service is not configured (GROQ_API_KEY missing)." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }

  const formData = await request.formData().catch(() => null);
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
    const fd = new FormData();
    fd.append("file", audioEntry as Blob, filenameForMime(mime));
    fd.append("model", model);
    fd.append("temperature", "0");
    fd.append("response_format", "json");
    fd.append("prompt", promptText);
    if (languageCode) {
      fd.append("language", languageCode);
    }
    return fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqKey}` },
      body: fd,
    }).catch(() => null);
  }

  // Raw audio stays ephemeral for this single request and is discarded immediately upon return.
  let modelUsed = preferredModel;
  let groqRes = await callGroq(preferredModel);
  if ((!groqRes || !groqRes.ok) && preferredModel === "whisper-large-v3") {
    // Graceful fallback to turbo if large-v3 encounters temporary capacity limits
    modelUsed = "whisper-large-v3-turbo";
    groqRes = await callGroq("whisper-large-v3-turbo");
  }

  if (!groqRes) {
    return NextResponse.json(
      { error: "Unable to reach speech transcription provider." },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }

  if (!groqRes.ok) {
    const errBody = await groqRes.text().catch(() => "");
    return NextResponse.json(
      { error: `Transcription failed (${groqRes.status}): ${errBody.slice(0, 180) || "provider error"}` },
      { status: 502, headers: NO_STORE_HEADERS },
    );
  }

  const parsed = (await groqRes.json().catch(() => ({}))) as { text?: string };
  const text = String(parsed.text ?? "").replace(/\s+/g, " ").trim();

  return NextResponse.json({ text, modelUsed, languageCode: languageCode || "auto" }, { headers: NO_STORE_HEADERS });
}
