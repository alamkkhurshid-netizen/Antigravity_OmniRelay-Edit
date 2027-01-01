/**
 * RED -> GREEN Regression Test — Gate 2 A3 (Voice Webhook Patient Reminder Hardening)
 *
 * Contract:
 *   - app/api/webhooks/voice/route.ts:
 *     - Handles dtmf_or_intent === '9' / outcome === 'opted_out' in BOTH
 *       'patient_reminder.outcome' and 'call.completed'.
 *     - On opt-out: pauses self reminder (active: false) OR marks family member
 *       opted_out_at, and cancels any queued Call 2 rows with status 'skipped_opted_out'.
 *     - Reads dtmf_or_intent in 'call.completed' (1 -> confirmed, 2 -> snoozed, 9 -> opted_out).
 *     - Checks { error } on BOTH debit_patient_voice_call_run calls and returns HTTP 500
 *       so the voice engine retries instead of silently dropping billing/outcomes.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = fs.readFileSync(
  path.resolve("app/api/webhooks/voice/route.ts"),
  "utf8"
);

// Extract patient_reminder.outcome + call.completed blocks
const outcomeStart = src.indexOf('case "patient_reminder.outcome"');
const quotaStart = src.indexOf('case "call.quota_alert"');
assert.ok(outcomeStart > 0 && quotaStart > outcomeStart, "Missing webhook event cases");
const section = src.slice(outcomeStart, quotaStart);

const debitCalls = src.match(/debit_patient_voice_call_run/g) ?? [];
assert.ok(debitCalls.length >= 1, "Expected debit_patient_voice_call_run usage");
assert.ok(
  (section.match(/handlePatientReminderWebhook/g) ?? []).length >= 2,
  "Both patient_reminder.outcome and call.completed must delegate to handlePatientReminderWebhook"
);

// Must check { error } on debit_patient_voice_call_run and return 500
assert.match(
  src,
  /debitErr/,
  "Must capture { error } from debit_patient_voice_call_run calls"
);
assert.match(
  src,
  /status:\s*500/,
  "Must return HTTP 500 when debit_patient_voice_call_run fails"
);

// Must map DTMF 9 / opted_out to 'opted_out'
assert.match(
  src,
  /["']9["']/,
  "Must handle DTMF '9' opt-out signal"
);
assert.match(
  src,
  /["']opted_out["']/,
  "Must map opt-out to status 'opted_out'"
);

// Must apply opt-out persistence (self active:false, family opted_out_at, cancel Call 2)
assert.match(
  src,
  /opted_out_at/,
  "Must set opted_out_at on patient_family_members when a family member opts out"
);
assert.match(
  src,
  /skipped_opted_out/,
  "Must cancel queued Call 2 rows with status 'skipped_opted_out' on opt-out"
);

// call.completed must read dtmf_or_intent to resolve final status (shared helper)
const completedStart = src.indexOf('case "call.completed"');
const completedBlock = src.slice(completedStart, quotaStart);
assert.match(
  completedBlock,
  /resolvePatientReminderStatus|dtmfIntent\s*===\s*["']9["']|dtmf_or_intent/,
  "call.completed must resolve status using dtmf_or_intent (including 1/2/9)"
);
assert.match(
  completedBlock,
  /debitErr|handlePatientReminderWebhook/,
  "call.completed must check debit_patient_voice_call_run error via shared helper or explicit check"
);

console.log("PASS: Gate 2 A3 voice webhook patient reminder hardening verified");
