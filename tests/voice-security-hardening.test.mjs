import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Voice Security Audit: Open-redirect, RBAC, Recording Stream & RLS Hardening", () => {
  const recordingsRoute = readFileSync(new URL("../app/api/voice/recordings/route.ts", import.meta.url), "utf8");
  const streamRoute = readFileSync(new URL("../app/api/voice/recordings/stream/route.ts", import.meta.url), "utf8");
  const feedbackRoute = readFileSync(new URL("../app/api/voice/feedback/route.ts", import.meta.url), "utf8");
  const configRoute = readFileSync(new URL("../app/api/voice/config/route.ts", import.meta.url), "utf8");
  const reviewRedirect = readFileSync(new URL("../app/review/[token]/route.ts", import.meta.url), "utf8");
  const dialRoute = readFileSync(new URL("../app/api/voice/dial/route.ts", import.meta.url), "utf8");
  const testCallRoute = readFileSync(new URL("../app/api/voice/test-call/route.ts", import.meta.url), "utf8");
  const campaignRoute = readFileSync(new URL("../app/api/voice/outbound/campaign/route.ts", import.meta.url), "utf8");
  const quotaRoute = readFileSync(new URL("../app/api/voice/quota-check/route.ts", import.meta.url), "utf8");
  const rlsMigration = readFileSync(
    new URL("../supabase/migrations/20261205233000_security_hardening_feedback_rls.sql", import.meta.url),
    "utf8"
  );

  // 1. Transcript & recording RBAC + DPDP audit logging enforced consistently
  assert.match(recordingsRoute, /getActorVoiceRole/);
  assert.match(recordingsRoute, /recordVoiceTranscriptAccessAudit/);
  assert.match(recordingsRoute, /maskPhoneNumber/);
  assert.match(recordingsRoute, /escapeIlikePattern/);
  assert.match(streamRoute, /canViewTranscripts/);
  assert.match(streamRoute, /isValidRecordingRelPath/);
  assert.match(streamRoute, /recordVoiceTranscriptAccessAudit/);
  assert.match(feedbackRoute, /getActorVoiceRole/);
  assert.match(feedbackRoute, /recordVoiceTranscriptAccessAudit/);
  assert.match(feedbackRoute, /maskPhoneNumber/);

  // 2. Google Review open-redirect & config injection blocked
  assert.match(configRoute, /sanitizeGoogleReviewUrl/);
  assert.match(reviewRedirect, /sanitizeGoogleReviewUrl/);

  // 3. Outbound caller_id spoofing, tenant binding & campaign RBAC/quota controls
  assert.match(dialRoute, /resolveAuthorizedCallerId/);
  assert.match(testCallRoute, /resolveAuthorizedCallerId/);
  assert.match(testCallRoute, /tenant_id:\s*organization\.id/);
  assert.match(campaignRoute, /resolveAuthorizedCallerId/);
  assert.match(campaignRoute, /getVoiceQuotaStatus/);
  assert.match(campaignRoute, /role !== "owner" && role !== "admin" && clinicRole !== "doctor"/);

  // 4. Constant-time API key comparison
  assert.match(quotaRoute, /timingSafeTokenEqual/);

  // 5. RLS migration prevents workspace member mutation of immutable redirect/attribution fields
  assert.match(rlsMigration, /guard_patient_feedback_immutable_fields/);
  assert.match(rlsMigration, /NEW\.google_review_url IS DISTINCT FROM OLD\.google_review_url/);
});
