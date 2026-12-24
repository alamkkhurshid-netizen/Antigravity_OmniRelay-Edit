import test from "node:test";
import assert from "node:assert/strict";
import {
  appendChunkTranscript,
  buildFallbackMomSummary,
  buildWhisperClinicalPrompt,
  deriveFollowUpLocalInput,
  formatDurationLabel,
  INDIA_METRO_CONSULTATION_LANGUAGES,
  normalizeConsultationLanguageCode,
  normalizeMomSummary,
  selectWhisperModelForLanguage,
} from "../lib/encounters/mom-types.ts";

test("formatDurationLabel formats seconds cleanly into MM:SS", () => {
  assert.equal(formatDurationLabel(0), "00:00");
  assert.equal(formatDurationLabel(65), "01:05");
  assert.equal(formatDurationLabel(900), "15:00");
  assert.equal(formatDurationLabel(-10), "00:00");
});

test("appendChunkTranscript accumulates 90s slices with clean timestamps", () => {
  const first = appendChunkTranscript("", "  Patient has dry cough   since 4 days. ", 0);
  assert.equal(first, "[00:00] Patient has dry cough since 4 days.");

  const second = appendChunkTranscript(first, "Doctor advised steam inhalation and CBC test.", 90);
  assert.equal(
    second,
    "[00:00] Patient has dry cough since 4 days.\n\n[01:30] Doctor advised steam inhalation and CBC test.",
  );

  // Ignores empty / silent chunk gracefully
  assert.equal(appendChunkTranscript(second, "   ", 180), second);
});

test("normalizeMomSummary deduplicates bullets, clamps follow-up days, and sets defaults", () => {
  const mom = normalizeMomSummary(
    {
      chief_complaint: "Persistent dry cough & mild evening fever",
      clinical_reasoning: "Suspected post-viral bronchitis; ordered CBC and Chest X-Ray.",
      verbal_advice_lifestyle: [
        "Take warm steam inhalation twice daily",
        "Take warm steam inhalation twice daily",
        "Avoid cold drinks and dusty air",
      ],
      warning_signs_explained: ["Return immediately if breathlessness or fever > 102F"],
      follow_up_plan: "Review with CBC report after 5 days",
      suggested_follow_up_days: 5,
    },
    { modelUsed: "gemini-2.5-flash", generatedAt: "2026-12-24T08:00:00.000Z" },
  );

  assert.equal(mom.chief_complaint, "Persistent dry cough & mild evening fever");
  assert.equal(mom.verbal_advice_lifestyle.length, 2);
  assert.equal(mom.warning_signs_explained.length, 1);
  assert.equal(mom.suggested_follow_up_days, 5);
  assert.equal(mom.model_used, "gemini-2.5-flash");

  // Out-of-bounds follow-up days becomes null
  const invalidDays = normalizeMomSummary({ suggested_follow_up_days: 9999 });
  assert.equal(invalidDays.suggested_follow_up_days, null);
});

test("deriveFollowUpLocalInput produces local datetime-local string and handles null", () => {
  assert.equal(deriveFollowUpLocalInput(null), "");
  const ref = new Date(2026, 11, 24, 9, 0, 0);
  const val = deriveFollowUpLocalInput(5, ref);
  assert.match(val, /^\d{4}-\d{2}-\d{2}T10:00$/);
});

test("buildFallbackMomSummary preserves diagnosis hint and strips timestamps for reasoning", () => {
  const fb = buildFallbackMomSummary("[00:00] Knee pain worse while climbing stairs.", "Osteoarthritis screen");
  assert.equal(fb.chief_complaint, "Osteoarthritis screen");
  assert.equal(fb.clinical_reasoning, "Knee pain worse while climbing stairs.");
  assert.equal(fb.model_used, "deterministic-fallback");
});

test("INDIA_METRO_CONSULTATION_LANGUAGES covers top metro languages and routes regional codes to whisper-large-v3", () => {
  const codes = new Set(INDIA_METRO_CONSULTATION_LANGUAGES.map((l) => l.code));
  for (const required of ["", "en", "hi", "mr", "bn", "ta", "te", "kn", "ml", "gu", "pa", "ur"]) {
    assert.ok(codes.has(required), `Missing metro language ${required}`);
  }
  assert.equal(normalizeConsultationLanguageCode("BN"), "bn");
  assert.equal(normalizeConsultationLanguageCode("xx"), "");
  assert.equal(selectWhisperModelForLanguage(""), "whisper-large-v3-turbo");
  assert.equal(selectWhisperModelForLanguage("hi"), "whisper-large-v3-turbo");
  assert.equal(selectWhisperModelForLanguage("ta"), "whisper-large-v3");
  assert.match(buildWhisperClinicalPrompt("bn"), /Bengali/i);
});
