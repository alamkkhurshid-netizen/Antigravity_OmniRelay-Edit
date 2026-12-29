import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

const DEFAULT_CARTESIA_VOICE_ID = "47f3bbb1-2085-4f86-9955-261529f51946";

const VOICE_PRESETS: Record<string, { cartesiaId: string; sarvamSpeaker: string; label: string }> = {
  maya_female: {
    cartesiaId: process.env.CARTESIA_VOICE_ID?.trim() || DEFAULT_CARTESIA_VOICE_ID,
    sarvamSpeaker: "priya",
    label: "Maya · Warm Indian Female",
  },
  aarav_male: {
    cartesiaId: process.env.CARTESIA_MALE_VOICE_ID?.trim() || "47c38ca4-5f35-497b-b1a3-415245fb35e1",
    sarvamSpeaker: "abhilash",
    label: "Aarav · Calm Indian Male",
  },
};

const LANG_MAP: Record<string, { cartesia: string; sarvam: string }> = {
  English: { cartesia: "en", sarvam: "en-IN" },
  Hindi: { cartesia: "hi", sarvam: "hi-IN" },
  Bengali: { cartesia: "bn", sarvam: "bn-IN" },
  Tamil: { cartesia: "ta", sarvam: "ta-IN" },
  Telugu: { cartesia: "te", sarvam: "te-IN" },
  Marathi: { cartesia: "mr", sarvam: "mr-IN" },
  Gujarati: { cartesia: "gu", sarvam: "gu-IN" },
  Kannada: { cartesia: "kn", sarvam: "kn-IN" },
};

const previewBuckets = new Map<string, { count: number; resetAt: number }>();
const ttsPreviewCache = new Map<string, { audioDataUrl: string; engine: string }>();

function allowVoicePreview(userId: string): boolean {
  const now = Date.now();
  const entry = previewBuckets.get(userId);
  if (!entry || entry.resetAt <= now) {
    previewBuckets.set(userId, { count: 1, resetAt: now + 600_000 });
    return true;
  }
  if (entry.count >= 45) return false;
  entry.count += 1;
  return true;
}

export async function POST(request: Request) {
  const { user } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    text?: string;
    language?: string;
    preset?: string;
  };

  const text = String(body.text || "").trim().slice(0, 800);
  if (text.length < 4) {
    return NextResponse.json({ error: "Enter a greeting message to preview." }, { status: 400 });
  }

  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const requestedLang = String(body.language || "English");
  const langKey = hasDevanagari && (requestedLang === "English" || requestedLang === "Auto")
    ? "Hindi"
    : requestedLang;
  const presetKey = String(body.preset || "maya_female");
  const ttsSpeed = presetKey === "aarav_male" ? 0.88 : 0.96;
  const sarvamPace = presetKey === "aarav_male" ? 0.94 : 1.0;
  const cacheKey = `${presetKey}:${langKey}:${ttsSpeed}:${text}`;
  const cached = ttsPreviewCache.get(cacheKey);
  if (cached) {
    return NextResponse.json({ ...cached, cached: true });
  }

  if (!allowVoicePreview(user.id)) {
    return NextResponse.json({ error: "Too many voice previews. Please wait a minute." }, { status: 429 });
  }

  const spokenText = text.replace(/\b(?:synthycon|synthecon|synthia\s+corner)\b/gi, "Sin-thi-kon");
  const langCfg = LANG_MAP[langKey] || LANG_MAP.English;
  const preset = VOICE_PRESETS[presetKey] || VOICE_PRESETS.maya_female;

  const cacheResult = (result: { audioDataUrl: string; engine: string }) => {
    if (ttsPreviewCache.size >= 80) {
      const oldest = ttsPreviewCache.keys().next().value;
      if (oldest) ttsPreviewCache.delete(oldest);
    }
    ttsPreviewCache.set(cacheKey, result);
    return NextResponse.json(result);
  };

  const tryCartesia = async () => {
    const cartesiaKey = process.env.CARTESIA_API_KEY?.trim();
    if (!cartesiaKey) return null;
    try {
      const cRes = await fetch("https://api.cartesia.ai/tts/bytes", {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: {
          "X-API-Key": cartesiaKey,
          "Cartesia-Version": "2025-04-16",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model_id: "sonic-3",
          transcript: spokenText,
          voice: { mode: "id", id: preset.cartesiaId },
          output_format: { container: "mp3", bit_rate: 128000, sample_rate: 44100 },
          language: langCfg.cartesia,
          generation_config: { speed: ttsSpeed },
        }),
      });
      if (cRes.ok) {
        const buf = Buffer.from(await cRes.arrayBuffer());
        if (buf.byteLength > 256) {
          return { audioDataUrl: `data:audio/mp3;base64,${buf.toString("base64")}`, engine: "cartesia" };
        }
      } else {
        console.warn("[voice-preview] Cartesia status:", cRes.status);
      }
    } catch (cErr) {
      console.warn("[voice-preview] Cartesia fallback triggered:", cErr instanceof Error ? cErr.message : String(cErr));
    }
    return null;
  };

  const trySarvam = async () => {
    const sarvamKey = process.env.SARVAM_API_KEY?.trim();
    if (!sarvamKey) return null;
    try {
      const sRes = await fetch("https://api.sarvam.ai/text-to-speech", {
        method: "POST",
        signal: AbortSignal.timeout(8000),
        headers: {
          "Content-Type": "application/json",
          "api-subscription-key": sarvamKey,
        },
        body: JSON.stringify({
          text: spokenText,
          target_language_code: langCfg.sarvam,
          speaker: preset.sarvamSpeaker,
          model: "bulbul:v3",
          pace: sarvamPace,
          temperature: 0.45,
          speech_sample_rate: 24000,
          output_audio_codec: "mp3",
        }),
      });
      if (sRes.ok) {
        const sJson = (await sRes.json().catch(() => ({}))) as { audios?: string[] };
        const b64 = sJson.audios?.[0];
        if (b64) {
          return { audioDataUrl: `data:audio/mp3;base64,${b64}`, engine: "sarvam" };
        }
      } else {
        console.warn("[voice-preview] Sarvam status:", sRes.status);
      }
    } catch (sErr) {
      console.warn("[voice-preview] Sarvam fallback triggered:", sErr instanceof Error ? sErr.message : String(sErr));
    }
    return null;
  };

  // Aarav prefers native Indian English male (Sarvam bulbul:v3 en-IN / abhilash) first, Cartesia fallback
  const primaryResult = presetKey === "aarav_male" ? await trySarvam() : await tryCartesia();
  if (primaryResult) return cacheResult(primaryResult);

  const fallbackResult = presetKey === "aarav_male" ? await tryCartesia() : await trySarvam();
  if (fallbackResult) return cacheResult(fallbackResult);

  return NextResponse.json({ audioDataUrl: null, engine: "browser_speech" });
}
