import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getClientIp, todayIstDateKey } from "@/lib/sandbox/demo-engine";
import { findCachedPublicFaq, retrievePublicRagContext } from "@/lib/ai/synthycon-public-rag";
import { DEMO_LANGUAGES, type DemoLanguageId } from "@/lib/sandbox/cached-workflows";

export const dynamic = "force-dynamic";

type HistoryTurn = { role?: string; text?: string };

const MAX_CACHE_CLIPS = 200;
const ttsAudioCache = new Map<string, string>();
const ipRateWindows = new Map<string, { day: string; count: number; recentTs: number[] }>();
let globalDailyTtsState = { day: todayIstDateKey(), count: 0 };

const CONCIERGE_DAILY_TTS_LIMIT = Math.max(
  10,
  Number(process.env.CONCIERGE_DAILY_TTS_LIMIT || 150) || 150
);
const CONCIERGE_IP_DAILY_LIMIT = 25;

function getSarvamLangCode(langId: DemoLanguageId): string {
  const found = DEMO_LANGUAGES.find((l) => l.id === langId);
  return found ? found.sarvamCode : "en-IN";
}

function getLanguageName(langId: DemoLanguageId): string {
  const found = DEMO_LANGUAGES.find((l) => l.id === langId);
  return found ? found.label : "English (India)";
}

function sanitizeSpokenText(raw: string): string {
  return raw
    .replace(/[*#`_~>]/g, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 480);
}

async function transcribeWithGroqWhisper(audioFile: Blob): Promise<string | null> {
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) return null;
  try {
    const fd = new FormData();
    fd.append("file", audioFile, "voice.webm");
    fd.append("model", "whisper-large-v3-turbo");
    fd.append("response_format", "json");
    const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${groqKey}` },
      body: fd,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { text?: string };
    return data.text ? data.text.trim() : null;
  } catch {
    return null;
  }
}

async function generateRagReply({
  question,
  languageLabel,
  history,
  contextText,
}: {
  question: string;
  languageLabel: string;
  history: HistoryTurn[];
  contextText: string;
}): Promise<string | null> {
  const systemPrompt = [
    "You are Myna, Synthycon's own language model and live AI concierge.",
    "Answer ONLY using the verified Synthycon RAG context below. Never invent prices, routes, or unverified features.",
    `Respond in ${languageLabel} (use clear spoken phrasing suitable for voice playback; keep replies under 3 short crisp sentences, max 75 words, plain text with zero markdown or bullet asterisks).`,
    "If asked something outside Synthycon's public details, politely invite them to book a 15-minute Zoom call via Cal.com or message WhatsApp +91 93304 83304.",
    "",
    "VERIFIED SYNTHYCON RAG CONTEXT:",
    contextText,
  ].join("\n");

  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    try {
      const messages = [
        { role: "system", content: systemPrompt },
        ...history
          .slice(-4)
          .map((h) => ({
            role: h.role === "assistant" ? "assistant" : "user",
            content: String(h.text || "").slice(0, 300),
          }))
          .filter((m) => m.content),
        { role: "user", content: question },
      ];
      const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${groqKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: process.env.GROQ_RAG_MODEL || "llama-3.1-8b-instant",
          messages,
          temperature: 0.2,
          max_tokens: 180,
        }),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const out = json.choices?.[0]?.message?.content;
        if (out?.trim()) return sanitizeSpokenText(out);
      }
    } catch {
      // Fall through to Gemini fallback
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const model = process.env.GEMINI_MODEL || "gemini-2.5-flash-lite";
      const contents = [
        ...history
          .slice(-4)
          .map((h) => ({
            role: h.role === "assistant" ? "model" : "user",
            parts: [{ text: String(h.text || "").slice(0, 300) }],
          }))
          .filter((m) => m.parts[0].text),
        { role: "user", parts: [{ text: question }] },
      ];
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": geminiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents,
            generationConfig: { temperature: 0.2, maxOutputTokens: 180 },
          }),
        }
      );
      if (res.ok) {
        const json = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("") || "";
        if (text.trim()) return sanitizeSpokenText(text);
      }
    } catch {
      // Ignore upstream errors gracefully
    }
  }

  return null;
}

async function synthesizeMynaAudio({
  text,
  langId,
}: {
  text: string;
  langId: DemoLanguageId;
}): Promise<{ audioDataUrl: string | null; ttsCached: boolean }> {
  const sarvamLang = getSarvamLangCode(langId);
  const hashKey = crypto
    .createHash("sha256")
    .update(`${sarvamLang}:${text}`)
    .digest("hex");

  const existing = ttsAudioCache.get(hashKey);
  if (existing) {
    return { audioDataUrl: existing, ttsCached: true };
  }

  const today = todayIstDateKey();
  if (globalDailyTtsState.day !== today) {
    globalDailyTtsState = { day: today, count: 0 };
  }
  if (globalDailyTtsState.count >= CONCIERGE_DAILY_TTS_LIMIT) {
    return { audioDataUrl: null, ttsCached: false };
  }

  const sarvamKey = process.env.SARVAM_API_KEY;
  if (!sarvamKey) {
    return { audioDataUrl: null, ttsCached: false };
  }

  try {
    const res = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-subscription-key": sarvamKey,
      },
      body: JSON.stringify({
        text: text.slice(0, 420),
        target_language_code: sarvamLang,
        speaker: "priya",
        model: "bulbul:v3",
        pace: 1.02,
        speech_sample_rate: 16000,
        output_audio_codec: "mp3",
      }),
    });
    if (!res.ok) {
      return { audioDataUrl: null, ttsCached: false };
    }
    const json = (await res.json()) as { audios?: string[] };
    const b64 = json.audios?.[0];
    if (!b64) return { audioDataUrl: null, ttsCached: false };

    globalDailyTtsState.count += 1;
    const dataUrl = `data:audio/mp3;base64,${b64}`;
    if (ttsAudioCache.size >= MAX_CACHE_CLIPS) {
      const oldestKey = ttsAudioCache.keys().next().value;
      if (oldestKey) ttsAudioCache.delete(oldestKey);
    }
    ttsAudioCache.set(hashKey, dataUrl);
    return { audioDataUrl: dataUrl, ttsCached: false };
  } catch {
    return { audioDataUrl: null, ttsCached: false };
  }
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const today = todayIstDateKey();
    const now = Date.now();
    const record = ipRateWindows.get(ip);
    const freshRecord =
      record && record.day === today
        ? {
            day: today,
            count: record.count,
            recentTs: record.recentTs.filter((t) => now - t < 10 * 60 * 1000),
          }
        : { day: today, count: 0, recentTs: [] };

    if (freshRecord.count >= CONCIERGE_IP_DAILY_LIMIT || freshRecord.recentTs.length >= 12) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Session question limit reached. Feel free to book a 15-minute live Zoom call on Cal.com or message +91 93304 83304 on WhatsApp.",
        },
        { status: 429 }
      );
    }
    freshRecord.count += 1;
    freshRecord.recentTs.push(now);
    ipRateWindows.set(ip, freshRecord);

    let question = "";
    let langId: DemoLanguageId = "en-IN";
    let history: HistoryTurn[] = [];
    let wantAudio = true;

    const ct = request.headers.get("content-type") || "";
    if (ct.includes("multipart/form-data")) {
      const fd = await request.formData();
      langId = (String(fd.get("language") || "en-IN") as DemoLanguageId) || "en-IN";
      wantAudio = fd.get("wantAudio") !== "false";
      try {
        history = JSON.parse(String(fd.get("history") || "[]")) as HistoryTurn[];
      } catch {
        history = [];
      }
      const audioBlob = fd.get("audio");
      const typedText = String(fd.get("question") || "").trim();
      if (typedText) {
        question = typedText;
      } else if (audioBlob && typeof audioBlob === "object" && "arrayBuffer" in audioBlob) {
        const sttText = await transcribeWithGroqWhisper(audioBlob as Blob);
        if (!sttText) {
          return NextResponse.json(
            { ok: false, error: "Could not hear clearly. Please speak again or type your question." },
            { status: 400 }
          );
        }
        question = sttText;
      }
    } else {
      const body = (await request.json().catch(() => ({}))) as {
        question?: string;
        language?: DemoLanguageId;
        history?: HistoryTurn[];
        wantAudio?: boolean;
      };
      question = String(body.question || "").trim();
      langId = body.language || "en-IN";
      history = Array.isArray(body.history) ? body.history : [];
      wantAudio = body.wantAudio !== false;
    }

    if (question.length < 2 || question.length > 500) {
      return NextResponse.json(
        { ok: false, error: "Please ask a question between 2 and 500 characters." },
        { status: 400 }
      );
    }

    // Step 1: Zero-cost FAQ cache when visitor speaks English (or default EN)
    const cachedFaq = langId === "en-IN" ? findCachedPublicFaq(question) : null;
    const chunks = retrievePublicRagContext(
      question,
      history.map((h) => String(h.text || ""))
    );

    let replyText = cachedFaq?.answer || null;
    let ragCached = Boolean(cachedFaq);
    const primaryAction =
      cachedFaq?.actionHref
        ? { label: cachedFaq.actionLabel || "Learn More", href: cachedFaq.actionHref }
        : chunks[0]?.actionHref
        ? { label: chunks[0].actionLabel || "Explore", href: chunks[0].actionHref }
        : { label: "Book 15-Min Call", href: "/book-a-demo" };

    if (!replyText) {
      const contextText = chunks
        .map((c, idx) => `[${idx + 1}] ${c.title}: ${c.content}`)
        .join("\n\n");
      const llmReply = await generateRagReply({
        question,
        languageLabel: getLanguageName(langId),
        history,
        contextText,
      });
      if (llmReply) {
        replyText = llmReply;
      } else {
        // Pure deterministic zero-API fallback using top RAG chunk
        replyText = sanitizeSpokenText(chunks[0].content);
        ragCached = true;
      }
    }

    const { audioDataUrl, ttsCached } = wantAudio
      ? await synthesizeMynaAudio({ text: replyText, langId })
      : { audioDataUrl: null, ttsCached: false };

    return NextResponse.json(
      {
        ok: true,
        question,
        answer: replyText,
        language: langId,
        mynaModel: "Myna · Synthycon Language Model",
        ragCached,
        ttsCached,
        audioDataUrl,
        actionCard: primaryAction,
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[Public Voice Concierge Error]:", err);
    return NextResponse.json(
      { ok: false, error: "Unable to process your question right now." },
      { status: 500 }
    );
  }
}
