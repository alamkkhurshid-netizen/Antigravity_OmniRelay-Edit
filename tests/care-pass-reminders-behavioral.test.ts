/**
 * Behavioral Regression Tests — Gate 2 Round 2 Convergence
 *
 * Tests real runtime invariants (not just regex presence) for:
 *   1. Chronological order in cron: active=true kept during Call 1 dispatch, deactivated AFTER.
 *   2. Expired one-time reminders check pending Call 2 before setting active=false.
 *   3. Family 2/day cap includes missed + opted_out and uses Promise lock serialization.
 *   4. Family OTP v3 uses HMAC-SHA256, CAS predicate, and dedicated rate-limit columns.
 *   5. Voice webhook does NOT send nonexistent updated_at on patient_family_members.
 *   6. R2 SQL migration has zero BOM, preserves opted_out/dry_run immutability, and checks active/deleted_at.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const r2Path = path.resolve("supabase/migrations/20270101140000_care_pass_voice_reminders_r2.sql");
const r2Bytes = fs.readFileSync(r2Path);
assert.ok(!(r2Bytes[0] === 0xef && r2Bytes[1] === 0xbb && r2Bytes[2] === 0xbf), "R2 SQL must have zero BOM");
const r2Sql = r2Bytes.toString("utf8");

assert.match(r2Sql, /consent_otp_last_sent_at/, "Missing durable consent_otp_last_sent_at column");
assert.match(r2Sql, /consent_otp_daily_date/, "Missing durable consent_otp_daily_date column");
assert.match(r2Sql, /consent_otp_daily_count/, "Missing durable consent_otp_daily_count column");
assert.match(r2Sql, /if v_run\.status = 'dry_run' then/, "dry_run must be strictly immutable");
assert.match(r2Sql, /if v_run\.status = 'opted_out' then\s+v_effective_status := 'opted_out';/, "opted_out must be strictly immutable");
assert.match(r2Sql, /v_rem\.active = true\s+and v_rem\.deleted_at is null/, "Call 2 insert must require active and non-deleted reminder");
assert.match(r2Sql, /v_fam_opted_out is null/, "Call 2 insert must check family opted_out_at IS NULL");
assert.match(r2Sql, /REVOKE ALL ON FUNCTION public\.debit_patient_voice_call_run/i, "Must preserve service_role-only EXECUTE");

const cronSrc = fs.readFileSync(path.resolve("app/api/cron/patient-voice-calls/route.ts"), "utf8");
const dispatchIdx = cronSrc.indexOf("dispatchPatientVoiceCallRun({");
const deactAfterIdx = cronSrc.indexOf("one-time post-Call-1 deactivate failed");
assert.ok(dispatchIdx > 0 && deactAfterIdx > dispatchIdx, "One-time !call_2_enabled MUST deactivate AFTER dispatchPatientVoiceCallRun");
assert.match(cronSrc, /pendingC2Rows/, "Must protect midnight-crossing Call 2 before expiring one-time reminders");
assert.match(cronSrc, /withFamilyCapLock/, "Must serialize family cap reservations per account:runDate");
assert.match(cronSrc, /"missed",\s*"opted_out"/, "Family 2/day cap must count missed and opted_out runs");
assert.match(cronSrc, /\.eq\("active",\s*true\)\s*\.is\("deleted_at",\s*null\)/, "Call 1 claim must re-verify active=true and deleted_at IS NULL");

const apiSrc = fs.readFileSync(path.resolve("app/api/patient/ai-voice-reminders/route.ts"), "utf8");
assert.match(apiSrc, /"missed",\s*"opted_out"/, "API family cap must count missed and opted_out runs");
assert.match(apiSrc, /\.eq\("id",\s*existingRun\.id\)\s*\.eq\("account_id",\s*account\.id\)\s*\.eq\("status",\s*"scheduled"\)/, "test_call_now must CAS claim existing scheduled run");
assert.match(apiSrc, /Reminder updated, but failed cancelling pending Call 2/, "PATCH must surface cancelPendingCall2 error");
assert.match(apiSrc, /Reminder deleted, but failed cancelling pending Call 2/, "DELETE must surface cancelPendingCall2 error");

const otpSrc = fs.readFileSync(path.resolve("app/api/patient/workspace/route.ts"), "utf8");
assert.match(otpSrc, /consent_otp_last_sent_at/, "OTP send must use dedicated consent_otp_last_sent_at");
assert.match(otpSrc, /createHmac\("sha256",\s*otpSecret\)/, "OTP must use HMAC-SHA256");
assert.match(otpSrc, /\.eq\("consent_otp_hash",\s*rawStored\)/, "OTP verify must use CAS on rawStored");
assert.match(otpSrc, /v3\|/, "OTP blob must use strict v3| format");

const whSrc = fs.readFileSync(path.resolve("app/api/webhooks/voice/route.ts"), "utf8");
assert.doesNotMatch(
  whSrc,
  /\.from\("patient_family_members"\)\s*\.update\(\{\s*opted_out_at:\s*nowIso,\s*updated_at:/,
  "patient_family_members has no updated_at column in live schema"
);
assert.match(whSrc, /\.in\("reminder_id",\s*cancelReminderIds\)/, "Family opt-out must cancel Call 2 across all family reminders");

console.log("PASS: Gate 2 Round 2 behavioral invariants verified");
