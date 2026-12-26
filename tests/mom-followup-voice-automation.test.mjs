import test from "node:test";
import assert from "node:assert/strict";
import {
  computeLabPrepReminderIso,
  deriveDayBeforeVoiceCallAt,
  isWithinWindowMs,
  mapCaseTypeToDbFollowUpType,
  normalizeFollowUpCaseType,
  normalizeIndianPhoneOrNull,
  normalizeMomSummary,
  normalizeRecommendedTests,
} from "../lib/encounters/mom-types.ts";
import {
  buildFollowupDialPayload,
  hasRecentUploadedReport,
  isAlreadyBookedForFollowupWindow,
  isWithinTraiCallingHours,
} from "../lib/encounters/followup-voice-cron.ts";
import { signCopilotProposal, verifyCopilotProposal } from "../lib/copilot/proposal-token.ts";

test("normalizeMomSummary extracts case type, spoken language, vitals, SOS, and dedupes tests", () => {
  const mom = normalizeMomSummary({
    chief_complaint: "HbA1c follow-up",
    clinical_reasoning: "Evaluate glycemic response after metformin titration.",
    follow_up_plan: "Get HbA1c and Lipid Profile done before returning in 10 days.",
    suggested_follow_up_days: 10,
    follow_up_case_type: "lab_review",
    patient_spoken_language: "bn",
    recommended_tests: [
      { test_name: "HbA1c", prep_days_before_visit: 2, prep_note: "No fasting needed" },
      { test_name: "hba1c", prep_days_before_visit: 5, prep_note: "Duplicate case" },
      { test_name: "Fasting Lipid Profile", prep_days_before_visit: 3, prep_note: "10h fasting" },
    ],
    vitals_to_monitor: ["Fasting Blood Sugar", "Weight", "Weight"],
    sos_condition: "Severe dizziness or fasting sugar below 70 mg/dL",
  });

  assert.equal(mom.follow_up_case_type, "lab_review");
  assert.equal(mom.patient_spoken_language, "bn");
  assert.equal(mom.recommended_tests?.length, 2);
  assert.equal(mom.recommended_tests?.[1].prep_days_before_visit, 3);
  assert.deepEqual(mom.vitals_to_monitor, ["Fasting Blood Sugar", "Weight"]);
  assert.equal(mom.sos_condition, "Severe dizziness or fasting sugar below 70 mg/dL");
});

test("mapCaseTypeToDbFollowUpType maps extended MoM categories onto checked SQL enum values", () => {
  assert.equal(mapCaseTypeToDbFollowUpType("lab_review"), "lab_review");
  assert.equal(mapCaseTypeToDbFollowUpType("post_procedure"), "post_procedure");
  assert.equal(mapCaseTypeToDbFollowUpType("referral"), "routine_followup");
  assert.equal(mapCaseTypeToDbFollowUpType("elective_counseling"), "routine_followup");
  assert.equal(normalizeFollowUpCaseType("unknown", 10, 2), "lab_review");
  assert.equal(normalizeFollowUpCaseType("unknown", 10, 0), "routine_followup");
  assert.equal(normalizeRecommendedTests([{ test_name: "CBC", prep_days_before_visit: 99 }])[0].prep_days_before_visit, 2);
});

test("phone normalization, dedupe window, and Day N-1 + lab prep scheduling helpers", () => {
  assert.equal(normalizeIndianPhoneOrNull("9830011223"), "+919830011223");
  assert.equal(normalizeIndianPhoneOrNull("+91 98300-11223"), "+919830011223");

  const targetIso = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000).toISOString();
  const callAt = deriveDayBeforeVoiceCallAt(targetIso);
  assert.ok(Date.parse(callAt) < Date.parse(targetIso));

  const labIso = computeLabPrepReminderIso(targetIso, [
    { test_name: "Lipid Profile", prep_days_before_visit: 3, prep_note: "Fasting" },
  ]);
  assert.ok(Date.parse(labIso) < Date.parse(callAt));

  assert.equal(isWithinWindowMs(new Date(Date.parse(targetIso) + 24 * 3600_000).toISOString(), targetIso, 48 * 3600_000), true);
  assert.equal(isWithinWindowMs(new Date(Date.parse(targetIso) + 72 * 3600_000).toISOString(), targetIso, 48 * 3600_000), false);
});

test("TRAI calling window, duplicate booking guard, recent report guard, and dial payload", () => {
  // 03:00 UTC = 08:30 IST (outside TRAI)
  assert.equal(isWithinTraiCallingHours(new Date("2026-12-27T03:00:00Z")), false);
  // 05:00 UTC = 10:30 IST (inside TRAI)
  assert.equal(isWithinTraiCallingHours(new Date("2026-12-27T05:00:00Z")), true);
  // 15:30 UTC = 21:00 IST (outside TRAI)
  assert.equal(isWithinTraiCallingHours(new Date("2026-12-27T15:30:00Z")), false);

  const due = "2026-12-30T10:00:00+05:30";
  assert.equal(isAlreadyBookedForFollowupWindow([{ starts_at: "2026-12-29T11:00:00+05:30", status: "confirmed" }], due), true);
  assert.equal(isAlreadyBookedForFollowupWindow([{ starts_at: "2026-12-29T11:00:00+05:30", status: "cancelled" }], due), false);

  assert.equal(hasRecentUploadedReport([{ created_at: "2026-12-25T10:00:00Z" }], 14, new Date("2026-12-27T00:00:00Z")), true);
  assert.equal(hasRecentUploadedReport([{ created_at: "2026-11-01T10:00:00Z" }], 14, new Date("2026-12-27T00:00:00Z")), false);

  const payload = buildFollowupDialPayload({
    followupId: "fu-123",
    organizationId: "org-1",
    patientName: "Ravi Roy",
    patientPhoneE164: "+919830011223",
    doctorName: "Dr. Sen",
    dueAtIso: due,
    followupType: "lab_review",
    reason: "Review HbA1c",
    preferredLanguage: "hi",
    recommendedTests: [{ test_name: "HbA1c", prep_days_before_visit: 2, prep_note: "" }],
    hasUploadedReports: false,
    callerId: "08047283676",
  });
  assert.equal(payload.custom_context.followup_id, "fu-123");
  assert.equal(payload.custom_context.preferred_language, "hi");
  assert.equal(payload.custom_context.recommended_tests.length, 1);
});

test("Copilot schedule_patient_followup proposal signs and verifies cleanly", () => {
  process.env.COPILOT_PROPOSAL_SECRET = "test-copilot-signing-secret-123456";
  const token = signCopilotProposal({
    organizationId: "org-abc",
    userId: "user-1",
    actionType: "schedule_patient_followup",
    payload: { patientId: "pat-1", followUpAtIso: "2027-01-06T04:30:00.000Z" },
    idempotencyKey: "k-1",
  });
  const verified = verifyCopilotProposal({
    token,
    expectedOrganizationId: "org-abc",
    expectedUserId: "user-1",
  });
  assert.equal(verified.ok, true);
  if (verified.ok) {
    assert.equal(verified.data.actionType, "schedule_patient_followup");
    assert.equal(verified.data.payload.patientId, "pat-1");
  }
});
