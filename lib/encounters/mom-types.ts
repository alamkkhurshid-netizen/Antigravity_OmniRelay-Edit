export type ConsultationLanguageOption = {
  code: "" | "en" | "hi" | "mr" | "bn" | "ta" | "te" | "kn" | "ml" | "gu" | "pa" | "ur" | "as" | "ne";
  label: string;
  metroHint: string;
  promptName: string;
};

/** Major languages spoken across India's top metro OPDs and regional hubs (ISO 639-1 supported by Whisper + Gemini). */
export const INDIA_METRO_CONSULTATION_LANGUAGES: readonly ConsultationLanguageOption[] = [
  { code: "", label: "Auto (EN / Hinglish)", metroHint: "Pan-India Bilingual", promptName: "English or Indian code-mixed speech" },
  { code: "en", label: "English", metroHint: "All Metros", promptName: "English" },
  { code: "hi", label: "Hindi (हिन्दी)", metroHint: "Delhi NCR · Lucknow · Jaipur · Indore", promptName: "Hindi and English (Hinglish)" },
  { code: "mr", label: "Marathi (मराठी)", metroHint: "Mumbai · Pune · Nagpur", promptName: "Marathi and English" },
  { code: "bn", label: "Bengali (বাংলা)", metroHint: "Kolkata · Howrah", promptName: "Bengali and English (Benglish)" },
  { code: "ta", label: "Tamil (தமிழ்)", metroHint: "Chennai · Coimbatore", promptName: "Tamil and English (Tanglish)" },
  { code: "te", label: "Telugu (తెలుగు)", metroHint: "Hyderabad · Vijayawada", promptName: "Telugu and English" },
  { code: "kn", label: "Kannada (ಕನ್ನಡ)", metroHint: "Bengaluru · Mysuru", promptName: "Kannada and English (Kanglish)" },
  { code: "ml", label: "Malayalam (മലയാളം)", metroHint: "Kochi · Thiruvananthapuram", promptName: "Malayalam and English (Manglish)" },
  { code: "gu", label: "Gujarati (ગુજરાતી)", metroHint: "Ahmedabad · Surat · Vadodara", promptName: "Gujarati and English" },
  { code: "pa", label: "Punjabi (ਪੰਜਾਬੀ)", metroHint: "Chandigarh · Ludhiana · Delhi", promptName: "Punjabi and English" },
  { code: "ur", label: "Urdu (اردو)", metroHint: "Hyderabad · Lucknow · Old Delhi", promptName: "Urdu, Hindi and English" },
  { code: "as", label: "Assamese (অসমীয়া)", metroHint: "Guwahati · North-East", promptName: "Assamese and English" },
  { code: "ne", label: "Nepali (नेपाली)", metroHint: "Siliguri · Darjeeling · Sikkim", promptName: "Nepali and English" },
] as const;

const ALLOWED_LANG_CODES = new Set<string>(
  INDIA_METRO_CONSULTATION_LANGUAGES.map((l) => l.code).filter(Boolean),
);

/** Return a validated Whisper ISO-639-1 language code if supported, else empty string (Auto). */
export function normalizeConsultationLanguageCode(raw: string | null | undefined): string {
  const code = String(raw ?? "").trim().toLowerCase();
  return ALLOWED_LANG_CODES.has(code) ? code : "";
}

/** Build a clean clinical speech prompt matched to the clinic's active regional language. */
export function buildWhisperClinicalPrompt(languageCode?: string | null): string {
  const code = normalizeConsultationLanguageCode(languageCode);
  const entry = INDIA_METRO_CONSULTATION_LANGUAGES.find((l) => l.code === code);
  const spokenDesc = entry ? entry.promptName : "English or Indian code-mixed speech";
  return `Indian outpatient clinical consultation between a doctor and patient in ${spokenDesc}. Transcribe verbatim and accurately, preserving medical symptoms, diagnostic test names, and tablet dosages.`;
}

/** Choose Groq Whisper model: turbo ($0.04/hr) for Auto/EN/HI, full large-v3 ($0.111/hr) for non-Hindi Indian regional scripts & accents. */
export function selectWhisperModelForLanguage(
  languageCode?: string | null,
): "whisper-large-v3-turbo" | "whisper-large-v3" {
  const code = normalizeConsultationLanguageCode(languageCode);
  if (!code || code === "en" || code === "hi") {
    return "whisper-large-v3-turbo";
  }
  return "whisper-large-v3";
}

export type ConsultationMomSummary = {
  chief_complaint: string;
  clinical_reasoning: string;
  verbal_advice_lifestyle: string[];
  warning_signs_explained: string[];
  follow_up_plan: string;
  suggested_follow_up_days: number | null;
  generated_at: string;
  model_used?: string | null;
};

export const MAX_CONSULTATION_DURATION_SEC = 15 * 60; // 15 minutes max per recording
export const CHUNK_SLICE_SECONDS = 90; // 90s compressed Opus slices (~250 KB each)

/** Format non-negative elapsed seconds as MM:SS. */
export function formatDurationLabel(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

/** Append a newly transcribed slice with a clean [MM:SS] timestamp anchor. */
export function appendChunkTranscript(
  existingTranscript: string,
  chunkText: string,
  chunkStartSeconds: number,
  speakerTag?: "Doctor" | "Patient" | null,
): string {
  const cleanChunk = String(chunkText ?? "").replace(/\s+/g, " ").trim();
  if (!cleanChunk) return String(existingTranscript ?? "").trim();

  const stamp = `[${formatDurationLabel(chunkStartSeconds)}]`;
  const prefix = speakerTag ? `${stamp} ${speakerTag}: ` : `${stamp} `;
  const line = `${prefix}${cleanChunk}`;
  const prev = String(existingTranscript ?? "").trim();
  return prev ? `${prev}\n\n${line}` : line;
}

function sanitizeLine(raw: unknown, maxLen = 400): string {
  return String(raw ?? "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim().slice(0, maxLen);
}

function sanitizeBulletList(raw: unknown, maxItems = 6): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = sanitizeLine(item, 220);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= maxItems) break;
  }
  return out;
}

/** Normalize raw LLM or stored JSON into a bounded ConsultationMomSummary. */
export function normalizeMomSummary(
  raw: unknown,
  meta?: { modelUsed?: string | null; generatedAt?: string },
): ConsultationMomSummary {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const daysRaw = Number(r.suggested_follow_up_days);
  const suggestedDays =
    Number.isFinite(daysRaw) && daysRaw >= 1 && daysRaw <= 365 ? Math.round(daysRaw) : null;

  return {
    chief_complaint: sanitizeLine(r.chief_complaint, 280) || "Consultation discussion recorded.",
    clinical_reasoning:
      sanitizeLine(r.clinical_reasoning, 500) ||
      "Clinical evaluation and discussion completed during visit.",
    verbal_advice_lifestyle: sanitizeBulletList(r.verbal_advice_lifestyle, 6),
    warning_signs_explained: sanitizeBulletList(r.warning_signs_explained, 5),
    follow_up_plan:
      sanitizeLine(r.follow_up_plan, 320) || "Review progress as scheduled or earlier if symptoms persist.",
    suggested_follow_up_days: suggestedDays,
    generated_at: meta?.generatedAt || sanitizeLine(r.generated_at, 40) || new Date().toISOString(),
    model_used: meta?.modelUsed ?? (r.model_used ? sanitizeLine(r.model_used, 80) : null),
  };
}

/** Convert suggested follow-up days into a local datetime-local string (`YYYY-MM-DDTHH:mm`) for form prefill. */
export function deriveFollowUpLocalInput(days: number | null | undefined, nowDate = new Date()): string {
  if (!days || !Number.isFinite(days) || days < 1) return "";
  const dt = new Date(nowDate.getTime());
  dt.setDate(dt.getDate() + Math.min(365, Math.round(days)));
  dt.setHours(10, 0, 0, 0);
  return new Date(dt.getTime() - dt.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

/** Deterministic fallback MOM builder if Gemini is unreachable or unconfigured. */
export function buildFallbackMomSummary(transcript: string, diagnosisHint?: string | null): ConsultationMomSummary {
  const plain = String(transcript ?? "").replace(/\[\d{2}:\d{2}\]/g, "").replace(/\s+/g, " ").trim();
  const excerpt = plain.slice(0, 260) + (plain.length > 260 ? "…" : "");
  return normalizeMomSummary(
    {
      chief_complaint: diagnosisHint?.trim() || "Consultation summary from voice transcript",
      clinical_reasoning: excerpt || "Verbatim consultation transcript captured.",
      verbal_advice_lifestyle: [],
      warning_signs_explained: [],
      follow_up_plan: "Follow clinic instructions and prescribed schedule.",
      suggested_follow_up_days: null,
    },
    { modelUsed: "deterministic-fallback" },
  );
}
