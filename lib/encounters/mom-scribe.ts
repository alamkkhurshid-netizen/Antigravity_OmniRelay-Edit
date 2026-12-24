import { cleanEnvValue, fetchWithGeminiFallback } from "@/lib/ai/model-resolver";
import {
  buildFallbackMomSummary,
  normalizeMomSummary,
  type ConsultationMomSummary,
} from "./mom-types";

export * from "./mom-types";

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = String(raw ?? "")
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        return null;
      }
    }
    return null;
  }
}

/**
 * Distill a verbatim doctor–patient transcript (2–15 min consultation) into a crisp clinical MOM.
 * Only operates on text transcript — no raw audio is persisted or sent to Gemini.
 */
export async function generateConsultationMom(params: {
  transcript: string;
  diagnosisHint?: string | null;
  visitType?: string | null;
  patientName?: string | null;
  apiKey?: string | null;
}): Promise<{ mom: ConsultationMomSummary; modelUsed: string | null }> {
  const transcript = String(params.transcript ?? "").trim().slice(0, 32_000);
  if (!transcript) {
    throw new Error("Transcript text is required to generate a Consultation MOM.");
  }

  const geminiKey = cleanEnvValue(params.apiKey ?? process.env.GEMINI_API_KEY, "GEMINI_API_KEY");
  if (!geminiKey) {
    const fallback = buildFallbackMomSummary(transcript, params.diagnosisHint);
    return { mom: fallback, modelUsed: fallback.model_used ?? null };
  }

  const systemInstruction = [
    "You are a senior clinical medical scribe summarizing an Indian outpatient consultation between a doctor and patient (which may contain English, Hinglish, Marathi, Bengali, Tamil, Telugu, Kannada, Malayalam, Gujarati, Punjabi, Urdu, Assamese, or Nepali speech/script).",
    "Extract ONLY facts explicitly spoken or clearly discussed in the transcript. Never invent diagnoses, test values, doses, or advice not discussed.",
    "Write crisp, scannable clinical English so the doctor remembers the exact clinical reasoning on the next visit AND a patient could understand the advice clearly if shared.",
    "Return strict JSON matching this exact schema:",
    `{"chief_complaint":string,"clinical_reasoning":string,"verbal_advice_lifestyle":string[],"warning_signs_explained":string[],"follow_up_plan":string,"suggested_follow_up_days":number|null}`,
  ].join("\n");

  const userPrompt = [
    params.visitType ? `Visit type: ${params.visitType}` : null,
    params.diagnosisHint ? `Preliminary diagnosis hint: ${params.diagnosisHint}` : null,
    params.patientName ? `Patient: ${params.patientName}` : null,
    "",
    "Verbatim timestamped transcript:",
    transcript,
  ]
    .filter((line) => line !== null)
    .join("\n");

  const { response, model } = await fetchWithGeminiFallback({
    apiKey: geminiKey,
    preferredModel: "gemini-2.5-flash",
    buildUrl: (m) => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,
    body: {
      systemInstruction: { parts: [{ text: systemInstruction }] },
      contents: [{ role: "user", parts: [{ text: userPrompt }] }],
      generationConfig: {
        temperature: 0,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
      },
    },
  });

  if (!response || !response.ok) {
    const fallback = buildFallbackMomSummary(transcript, params.diagnosisHint);
    return { mom: fallback, modelUsed: fallback.model_used ?? null };
  }

  const payload = (await response.json().catch(() => ({}))) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  const parsed = extractJsonObject(rawText);
  if (!parsed) {
    const fallback = buildFallbackMomSummary(transcript, params.diagnosisHint);
    return { mom: fallback, modelUsed: fallback.model_used ?? null };
  }

  const mom = normalizeMomSummary(parsed, { modelUsed: model || "gemini" });
  return { mom, modelUsed: mom.model_used ?? null };
}
