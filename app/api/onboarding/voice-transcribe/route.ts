import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { cleanEnvValue, fetchWithGeminiFallback } from "@/lib/ai/model-resolver";
import { NO_STORE_HEADERS } from "@/lib/patient/security";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const { user } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const formData = await request.formData().catch(() => null);
  const audio = formData?.get("audio");
  const language = String(formData?.get("language") || "en").trim();

  if (!audio || typeof audio !== "object" || !("arrayBuffer" in audio)) {
    return NextResponse.json({ error: "Audio clip is required." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const blob = audio as Blob;
  if (blob.size < 200 || blob.size > 8 * 1024 * 1024) {
    return NextResponse.json({ error: "Audio clip is invalid or too large." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const groqKey = cleanEnvValue(process.env.GROQ_API_KEY, "GROQ_API_KEY");
  if (groqKey) {
    try {
      const fd = new FormData();
      fd.append("file", blob, "voice-command.webm");
      fd.append("model", "whisper-large-v3-turbo");
      fd.append("response_format", "json");
      if (language && language !== "auto") {
        fd.append("language", language.slice(0, 2));
      }
      const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${groqKey}` },
        body: fd,
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { text?: string };
        if (data.text?.trim()) {
          return NextResponse.json({ text: data.text.trim() }, { headers: NO_STORE_HEADERS });
        }
      }
    } catch {
      // fall through
    }
  }

  const openaiKey = cleanEnvValue(process.env.OPENAI_API_KEY, "OPENAI_API_KEY");
  if (openaiKey) {
    try {
      const fd = new FormData();
      fd.append("file", blob, "voice-command.webm");
      fd.append("model", "whisper-1");
      fd.append("response_format", "json");
      const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
        method: "POST",
        headers: { Authorization: `Bearer ${openaiKey}` },
        body: fd,
      });
      if (res.ok) {
        const data = (await res.json().catch(() => ({}))) as { text?: string };
        if (data.text?.trim()) {
          return NextResponse.json({ text: data.text.trim() }, { headers: NO_STORE_HEADERS });
        }
      }
    } catch {
      // fall through
    }
  }

  const geminiKey = cleanEnvValue(process.env.GEMINI_API_KEY, "GEMINI_API_KEY");
  if (geminiKey) {
    try {
      const buf = Buffer.from(await blob.arrayBuffer());
      const gemResult = await fetchWithGeminiFallback({
        apiKey: geminiKey,
        buildUrl: (model) => `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        body: {
          contents: [
            {
              parts: [
                { text: "Transcribe this short onboarding voice question accurately. Return only the spoken text." },
                { inlineData: { mimeType: blob.type || "audio/webm", data: buf.toString("base64") } },
              ],
            },
          ],
          generationConfig: { temperature: 0.1 },
        },
      });
      if (gemResult.response?.ok) {
        const j = (await gemResult.response.json().catch(() => ({}))) as any;
        const txt = String(j?.candidates?.[0]?.content?.parts?.[0]?.text || "").trim();
        if (txt) {
          return NextResponse.json({ text: txt }, { headers: NO_STORE_HEADERS });
        }
      }
    } catch {
      // fall through
    }
  }

  return NextResponse.json(
    { error: "Could not transcribe audio command cleanly." },
    { status: 502, headers: NO_STORE_HEADERS }
  );
}
