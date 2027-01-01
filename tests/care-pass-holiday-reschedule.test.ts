/**
 * RED -> GREEN Regression Test — Ticket #14b (Care Pass request_holiday_refund & reschedule_appointment)
 *
 * Contract:
 *   Trigger:  Patient invokes Care Pass action "request_holiday_refund" or "reschedule_appointment".
 *   Expected:
 *     - request_holiday_refund delegates atomically to patient_request_holiday_refund_atomic
 *       (never writes invalid 'holiday_affected' or raw .update() on appointments), and when
 *       cancelled === true runs processBookingRefundForAppointment, notifyStaffAndDoctorBookingEmail("cancelled"),
 *       and triggerSlotOpenedBackfill.
 *     - reschedule_appointment rejects past timestamps strictly (parsedStart.getTime() <= Date.now()),
 *       delegates atomically to patient_reschedule_appointment_atomic (never raw .update() that
 *       resurrects cancelled visits or skips schedule_exceptions), and calls
 *       notifyStaffAndDoctorBookingEmail("rescheduled").
 *   Fallback: Returns 400/409 JSON errors on invalid, past, unavailable, or holiday slots.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const routePath = path.resolve("app/api/patient/workspace/route.ts");
const src = fs.readFileSync(routePath, "utf8");

// Extract request_holiday_refund block
const hrStart = src.indexOf('if (action === "request_holiday_refund")');
assert.ok(hrStart !== -1, "Missing request_holiday_refund handler");
const hrEnd = src.indexOf('if (action === "save_profile")', hrStart);
assert.ok(hrEnd !== -1, "Missing end boundary for request_holiday_refund");
const hrBlock = src.slice(hrStart, hrEnd);

assert.ok(
  !/['"]holiday_affected['"]/.test(hrBlock),
  "RED: request_holiday_refund must not reference invalid 'holiday_affected' status"
);
assert.ok(
  hrBlock.includes('admin.rpc("patient_request_holiday_refund_atomic"'),
  "RED: request_holiday_refund must delegate to patient_request_holiday_refund_atomic RPC"
);
assert.ok(
  !hrBlock.includes('.from("appointments")\n      .update(') &&
    !hrBlock.includes('.from("appointments")\r\n      .update('),
  "RED: request_holiday_refund must not perform a raw unguarded appointments update"
);
assert.ok(
  hrBlock.includes("processBookingRefundForAppointment("),
  "RED: request_holiday_refund must trigger processBookingRefundForAppointment"
);
assert.ok(
  hrBlock.includes('action: "cancelled"') && hrBlock.includes("notifyStaffAndDoctorBookingEmail("),
  "RED: request_holiday_refund must call notifyStaffAndDoctorBookingEmail with cancelled"
);
assert.ok(
  hrBlock.includes("triggerSlotOpenedBackfill("),
  "RED: request_holiday_refund must call triggerSlotOpenedBackfill"
);
assert.ok(
  hrBlock.includes("cancelObj.cancelled"),
  "RED: request_holiday_refund must gate side effects strictly on cancelObj.cancelled"
);

// Extract reschedule_appointment block (inside cancel_appointment || reschedule_appointment)
const rsStart = src.indexOf('if (!["pending", "confirmed", "rescheduling_required"].includes(String(targetAppt.status)))');
assert.ok(rsStart !== -1, "Missing reschedule_appointment status guard");
const rsEnd = src.indexOf('if (action === "unlock_share_pass")', rsStart);
assert.ok(rsEnd !== -1, "Missing end boundary for reschedule_appointment");
const rsBlock = src.slice(rsStart, rsEnd);

assert.ok(
  !rsBlock.includes("5 * 60 * 1000"),
  "RED: reschedule_appointment must not allow past timestamps within now - 5 min"
);
assert.ok(
  rsBlock.includes("parsedStart.getTime() <= Date.now()"),
  "RED: reschedule_appointment must strictly reject starts_at <= Date.now()"
);
assert.ok(
  rsBlock.includes('admin.rpc("patient_reschedule_appointment_atomic"'),
  "RED: reschedule_appointment must delegate to patient_reschedule_appointment_atomic RPC"
);
assert.ok(
  !rsBlock.includes('.from("appointments")\n      .update(') &&
    !rsBlock.includes('.from("appointments")\r\n      .update('),
  "RED: reschedule_appointment must not perform a raw unguarded appointments update"
);
assert.ok(
  rsBlock.includes('action: "rescheduled"') && rsBlock.includes("notifyStaffAndDoctorBookingEmail("),
  "RED: reschedule_appointment must call notifyStaffAndDoctorBookingEmail with rescheduled"
);

console.log("PASS: Ticket #14b Care Pass holiday refund and reschedule route verified");
