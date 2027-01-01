/**
 * RED -> GREEN Regression Test — Gate 2 A2 (Care Pass Voice Dispatch & Cron Hardening)
 *
 * Contract:
 *   - lib/patient/ai-voice-dispatch.ts:
 *     - Sandbox mode MUST record status 'dry_run' and MUST NOT call debit_patient_voice_call_run.
 *     - Must merge metadata (not overwrite existing keys) and check { error } on DB calls.
 *     - Must send Idempotency-Key header equal to callRunId on /api/voice/dial.
 *     - Must NOT send client-supplied bypass_trai_window flag.
 *     - Must skip inactive, soft-deleted, or call_2_enabled=false Call 2 runs with skipped_inactive.
 *   - app/api/cron/patient-voice-calls/route.ts:
 *     - Must normalize Intl hour % 24 and wrap isScheduleDueNow modulo 1440.
 *     - Must reap stale 'dialing' runs (>15 min) to 'failed' with stale_dialing_reaped.
 *     - Must exclude deleted_at IS NOT NULL and order/chunk activeReminders & dueCall2 queries.
 *     - Must support schedule_date + legacy @YYYY-MM-DD one-time reminders and auto-deactivate after firing.
 *     - Must check family 2/day cap BEFORE claiming last_triggered_date, scoped to family Call 1 runs,
 *       with real statuses (no nonexistent 'completed') and record skipped_daily_cap.
 *     - Must expire Call 2 by scheduled_for (< now - 2 hours), not run_date < istDate.
 *     - Must check rem.call_2_enabled and rem.deleted_at before dialing Call 2.
 *     - Must check { error } on primary DB reads/writes.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dispatchSrc = fs.readFileSync(
  path.resolve("lib/patient/ai-voice-dispatch.ts"),
  "utf8"
);
const cronSrc = fs.readFileSync(
  path.resolve("app/api/cron/patient-voice-calls/route.ts"),
  "utf8"
);

// --- Dispatch assertions ---
assert.match(
  dispatchSrc,
  /status:\s*["']dry_run["']/,
  "Sandbox mode must write and return status 'dry_run'"
);
assert.doesNotMatch(
  dispatchSrc,
  /debit_patient_voice_call_run/,
  "Sandbox mode in ai-voice-dispatch.ts must NOT debit the real wallet"
);
assert.match(
  dispatchSrc,
  /["']Idempotency-Key["']\s*:\s*callRunId/,
  "Must send Idempotency-Key header to /api/voice/dial"
);
assert.doesNotMatch(
  dispatchSrc,
  /bypass_trai_window/,
  "Must NOT send client-supplied bypass_trai_window flag to voice VM"
);
assert.match(
  dispatchSrc,
  /callStage\s*===\s*2\s*&&\s*reminder\.call_2_enabled\s*===\s*false/,
  "Must skip Call 2 when call_2_enabled is false"
);
assert.match(
  dispatchSrc,
  /reminder\.deleted_at/,
  "Must skip soft-deleted reminders"
);
assert.match(
  dispatchSrc,
  /\.select\(["']metadata["']\)|existingMetadata/,
  "Must read/merge existing metadata instead of overwriting"
);
assert.match(
  dispatchSrc,
  /error:\s*[a-zA-Z]+Err/,
  "Must capture and check DB { error } results in ai-voice-dispatch.ts"
);

// --- Cron assertions ---
assert.match(
  cronSrc,
  /Number\(get\(["']hour["']\)\)\s*%\s*24/,
  "Must normalize Intl en-GB hour % 24 for midnight"
);
assert.match(
  cronSrc,
  /%\s*1440/,
  "isScheduleDueNow must wrap modulo 1440"
);
assert.match(
  cronSrc,
  /stale_dialing_reaped/,
  "Cron must reap stale 'dialing' runs (>15m)"
);
assert.match(
  cronSrc,
  /\.is\(["']deleted_at["'],\s*null\)/,
  "Cron must filter out soft-deleted reminders"
);
assert.match(
  cronSrc,
  /\.order\(["']schedule_time["']/,
  "Cron must order activeReminders query deterministically"
);
assert.match(
  cronSrc,
  /\.order\(["']scheduled_for["']/,
  "Cron must order dueCall2 query deterministically"
);
assert.match(
  cronSrc,
  /schedule_date/,
  "Cron must support schedule_date column for one-time reminders"
);
assert.match(
  cronSrc,
  /active:\s*false/,
  "Cron must auto-deactivate one-time reminders after firing or expiring"
);
assert.match(
  cronSrc,
  /skipped_daily_cap/,
  "Cron must record skipped_daily_cap when family 2/day cap is hit"
);
assert.doesNotMatch(
  cronSrc,
  /["']completed["']/,
  "Cron must NOT query nonexistent status 'completed' in patient_ai_voice_call_runs"
);
assert.match(
  cronSrc,
  /rem\.call_2_enabled/,
  "Cron must re-check rem.call_2_enabled before dialing Call 2"
);
assert.match(
  cronSrc,
  /\.lt\(["']scheduled_for["']/,
  "Cron must expire stale Call 2 runs by scheduled_for, not run_date < istDate"
);
assert.doesNotMatch(
  cronSrc,
  /\.lt\(["']run_date["'],\s*istDate\)/,
  "Cron must NOT prematurely expire Call 2 runs at midnight via run_date < istDate"
);
assert.match(
  cronSrc,
  /\.eq\(["']call_stage["'],\s*1\)/,
  "Family 2/day cap must be scoped to call_stage = 1"
);

// Ensure family cap check occurs BEFORE claiming last_triggered_date
const capIdx = cronSrc.indexOf("skipped_daily_cap");
const claimIdx = cronSrc.search(/last_triggered_date:\s*(istDate|runDate)/);
assert.ok(
  capIdx > 0 && claimIdx > 0 && capIdx < claimIdx,
  "Family 2/day cap check must execute BEFORE claiming last_triggered_date"
);

console.log("PASS: Gate 2 A2 dispatch & cron hardening verified");
