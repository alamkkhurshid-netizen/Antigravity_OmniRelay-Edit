import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const migrationPath = path.resolve(
  process.cwd(),
  "supabase/migrations/20261230000000_payment_carepass_day1_lifecycle.sql"
);

test("20261230000000 lifecycle migration defines permanent Care Pass, voice holds, Day+1 analytics, and MoM date snapping", () => {
  assert.equal(fs.existsSync(migrationPath), true, "Migration SQL file must exist");
  const sql = fs.readFileSync(migrationPath, "utf8");

  // 1. WhatsApp template event types allowed
  assert.match(sql, /'payment_options_voice'/);
  assert.match(sql, /'day1_experience_check'/);

  // 2. Permanent Care Pass + device trust & OTP
  assert.match(sql, /CREATE TABLE IF NOT EXISTS private\.patient_portal_devices/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS private\.patient_portal_otp_challenges/i);
  assert.match(sql, /interval '50 years'/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.exchange_patient_portal_link_v2/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.request_care_pass_device_otp/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.verify_care_pass_device_otp/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.mark_care_pass_pwa_installed/i);
  assert.match(sql, /'care_pass_stage'/);

  // 3. Voice booking 15-min hold + fallback Pay at Clinic vs expire release
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.create_voice_booking_hold/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.resolve_voice_booking_choice/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.finalize_expired_voice_booking_holds/i);
  assert.match(sql, /payment_status\s*=\s*'not_required'/);

  // 4. Day+1 hybrid feedback + MoM date snapping
  assert.match(sql, /ADD COLUMN IF NOT EXISTS doctor_id uuid/i);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS channel text/i);
  assert.match(sql, /ADD COLUMN IF NOT EXISTS day1_experience_mode text/i);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.snap_followup_to_working_day/i);
});
