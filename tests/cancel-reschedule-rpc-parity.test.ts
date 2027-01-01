/**
 * RED -> GREEN Regression Test — Ticket #14a (Cancel & Reschedule RPC Parity)
 *
 * Contract:
 *   Trigger:  Patient cancels or reschedules via WhatsApp, Patient Portal,
 *             Public Web link, or Care Pass atomic RPCs.
 *   Expected: All cancel/reschedule RPCs lock FOR UPDATE, enforce starts_at > now(),
 *             check active public.schedule_exceptions, guard non-null duration/buffer/tz,
 *             preserve 'pending' on reschedule, reset reschedule_status from
 *             'awaiting_patient_choice' to 'rescheduled', allow 'payment_pending' cancel,
 *             cancel 'processing' reminder_events, release immunization_records and
 *             patient_followups, and provide service_role-only atomic Care Pass RPCs.
 *   Fallback: Expand-only SQL migration; existing RPC signatures remain unchanged.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const migPath = path.resolve(
  "supabase/migrations/20270101070000_cancel_reschedule_rpc_parity.sql"
);

assert.ok(
  fs.existsSync(migPath),
  "RED: Migration 20270101070000_cancel_reschedule_rpc_parity.sql does not exist yet"
);

const sql = fs.readFileSync(migPath, "utf8");

function getFnBlock(name: string): string {
  const idx = sql.indexOf(`FUNCTION ${name}(`);
  assert.ok(idx !== -1, `Missing function definition: ${name}`);
  const end = sql.indexOf("$function$;", idx);
  assert.ok(end !== -1, `Missing terminator for function: ${name}`);
  return sql.slice(idx, end);
}

// 1. All 4 reschedule RPCs must enforce schedule_exceptions, FOR UPDATE, starts_at > now(),
//    non-null service/resource guard, preserve 'pending', reset reschedule_status, cancel 'processing' reminders.
for (const fn of [
  "public.manage_whatsapp_appointment",
  "public.patient_portal_reschedule",
  "private.reschedule_customer_booking_core",
  "public.patient_reschedule_appointment_atomic",
]) {
  const body = getFnBlock(fn);
  assert.match(body, /FOR UPDATE/i, `${fn} must lock row FOR UPDATE`);
  assert.match(body, /schedule_exceptions/i, `${fn} must check schedule_exceptions`);
  assert.match(body, /status\s*=\s*'active'/i, `${fn} must filter schedule_exceptions.status = 'active'`);
  assert.match(body, /starts_at\s*(>|<=)\s*(now\(\)|v_now)/i, `${fn} must guard existing starts_at against now()`);
  assert.match(
    body,
    /duration_mins\s+IS\s+NULL\s+OR\s+buffer_mins\s+IS\s+NULL\s+OR\s+tz\s+IS\s+NULL/i,
    `${fn} must fail closed when service or resource metadata is NULL/inactive`
  );
  assert.match(
    body,
    /CASE\s+WHEN\s+\w+\.status\s*=\s*'pending'\s+THEN\s+'pending'\s+ELSE\s+'confirmed'\s+END/i,
    `${fn} must preserve 'pending' status on reschedule`
  );
  assert.match(
    body,
    /awaiting_patient_choice'\s+THEN\s+'rescheduled'/i,
    `${fn} must reset reschedule_status from awaiting_patient_choice to rescheduled`
  );
  assert.match(
    body,
    /status\s+IN\s*\('scheduled',\s*'processing'\)/i,
    `${fn} must cancel both scheduled and processing reminder_events`
  );
}

// 2. Cancel RPCs must lock FOR UPDATE, allow payment_pending, cancel processing reminders,
//    set omnirelay.cancel_actor, and release immunization_records + patient_followups.
for (const fn of [
  "public.manage_whatsapp_appointment",
  "private.cancel_customer_booking_core",
  "public.patient_portal_cancel",
]) {
  const body = getFnBlock(fn);
  assert.match(body, /FOR UPDATE/i, `${fn} must lock row FOR UPDATE`);
  assert.match(body, /'payment_pending'/i, `${fn} must allow cancelling payment_pending`);
  assert.match(body, /omnirelay\.cancel_actor/i, `${fn} must set omnirelay.cancel_actor`);
  assert.match(body, /status\s+IN\s*\('scheduled',\s*'processing'\)/i, `${fn} must cancel processing reminders`);
  assert.match(body, /immunization_records/i, `${fn} must release immunization_records`);
  assert.match(body, /patient_followups/i, `${fn} must release patient_followups`);
}

// 3. New Care Pass holiday refund RPC must enforce valid awaiting_patient_choice,
//    upcoming visit, status allowlist, omnirelay.cancel_actor = 'clinic_holiday', and cleanup.
const holidayBody = getFnBlock("public.patient_request_holiday_refund_atomic");
assert.match(holidayBody, /FOR UPDATE/i, "holiday refund must lock FOR UPDATE");
assert.match(holidayBody, /awaiting_patient_choice/i, "holiday refund must require awaiting_patient_choice");
assert.ok(!holidayBody.includes("'holiday_affected'"), "holiday refund must never reference invalid 'holiday_affected' status");
assert.match(holidayBody, /refund_initiated/i, "holiday refund must set reschedule_status='refund_initiated'");
assert.match(holidayBody, /'clinic_holiday'/i, "holiday refund must set cancel_actor='clinic_holiday'");
assert.match(holidayBody, /starts_at\s*<=\s*v_now/i, "holiday refund must reject past appointments");
assert.match(holidayBody, /immunization_records/i, "holiday refund must release immunization_records");
assert.match(holidayBody, /patient_followups/i, "holiday refund must release patient_followups");
assert.match(holidayBody, /appointment_events/i, "holiday refund must insert appointment_events");

// 4. Both new atomic Care Pass RPCs must be restricted to service_role only.
assert.match(
  sql,
  /REVOKE ALL ON FUNCTION public\.patient_reschedule_appointment_atomic[\s\S]*?FROM PUBLIC, anon, authenticated;/i,
  "patient_reschedule_appointment_atomic must revoke public/anon/authenticated"
);
assert.match(
  sql,
  /GRANT EXECUTE ON FUNCTION public\.patient_reschedule_appointment_atomic[\s\S]*?TO service_role;/i,
  "patient_reschedule_appointment_atomic must grant execute to service_role"
);
assert.match(
  sql,
  /REVOKE ALL ON FUNCTION public\.patient_request_holiday_refund_atomic[\s\S]*?FROM PUBLIC, anon, authenticated;/i,
  "patient_request_holiday_refund_atomic must revoke public/anon/authenticated"
);
assert.match(
  sql,
  /GRANT EXECUTE ON FUNCTION public\.patient_request_holiday_refund_atomic[\s\S]*?TO service_role;/i,
  "patient_request_holiday_refund_atomic must grant execute to service_role"
);

console.log("PASS: Ticket #14a cancel/reschedule RPC parity migration verified");
