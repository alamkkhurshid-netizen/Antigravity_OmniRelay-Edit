/**
 * RED -> GREEN Regression Test — Gate 2 A1 (Care Pass Voice Reminders SQL Hardening)
 *
 * Contract:
 *   Trigger:  Migration 20270101130000_care_pass_voice_reminders_hardening.sql runs.
 *   Expected:
 *     - Widens patient_ai_voice_call_runs_status_check to accept skipped_expired,
 *       skipped_inactive, skipped_opted_out, skipped_trai_window, and skipped_daily_cap.
 *     - Expands nullable columns on patient_ai_voice_reminders: schedule_date, idempotency_key,
 *       deleted_at; and on patient_ai_voice_call_runs: is_test boolean default false.
 *     - Adds idempotency_key unique index (non-null) to stop duplicate creation.
 *     - Hardens debit_patient_voice_call_run: preserves terminal 'confirmed'/'snoozed' against
 *       downgrades to 'answered'/'missed'/'failed', never schedules Call 2 on failed/opted_out/
 *       is_test runs, and never schedules Call 2 when call_2_enabled is false.
 *     - Restores least(active_rate_per_min_paise, v_rate) in credit_patient_voice_wallet.
 *   Fallback: Expand-only migration preserving all existing RPC signatures.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const migPath = path.resolve(
  "supabase/migrations/20270101130000_care_pass_voice_reminders_hardening.sql"
);
assert.ok(
  fs.existsSync(migPath),
  "RED: Migration 20270101130000_care_pass_voice_reminders_hardening.sql does not exist yet"
);

const sql = fs.readFileSync(migPath, "utf8");
for (const st of [
  "skipped_expired",
  "skipped_inactive",
  "skipped_opted_out",
  "skipped_trai_window",
  "skipped_daily_cap",
  "opted_out",
]) {
  assert.ok(sql.includes(`'${st}'`), `Missing status '${st}' in CHECK constraint`);
}
for (const col of ["schedule_date", "idempotency_key", "deleted_at", "is_test"]) {
  assert.ok(sql.includes(col), `Missing expand-only column '${col}'`);
}
assert.match(sql, /idx_patient_voice_reminders_idemp/i, "Missing idempotency unique index");
assert.match(
  sql,
  /in\s*\('confirmed',\s*'snoozed'\)\s*and\s*p_final_status\s+in\s*\('answered',\s*'missed',\s*'failed'\)/i,
  "debit_patient_voice_call_run must protect confirmed/snoozed against answered/missed/failed downgrades"
);
assert.match(
  sql,
  /coalesce\(v_run\.is_test,\s*false\)\s*=\s*false/i,
  "debit_patient_voice_call_run must never schedule Call 2 for is_test runs"
);
assert.match(
  sql,
  /least\(active_rate_per_min_paise,\s*v_rate\)/i,
  "credit_patient_voice_wallet must restore least() rate preservation"
);

console.log("PASS: Gate 2 A1 Care Pass voice reminders SQL hardening verified");
