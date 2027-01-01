/**
 * RED -> GREEN Regression Test — Defect A-#2a (non-express WhatsApp booking)
 *
 * Contract:
 *   Trigger:  whatsapp-booking-concierge creates a non-express booking via
 *             create_whatsapp_handoff_appointment (which returns `appointment_id`,
 *             not `id`), optionally retrying via `recovered`.
 *   Expected: Uses `finalAppointment = recovered` on recovery and resolves
 *             `finalAppointment?.appointment_id ?? finalAppointment?.id` for both
 *             /api/appointments/notify-booking and context.managed_appointment.id.
 *   Fallback: N/A — prevents undefined appointment ID breaking notify-booking &
 *             immediate Reschedule/Cancel buttons.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const filePath = path.resolve("supabase/functions/whatsapp-booking-concierge/index.ts");
const src = fs.readFileSync(filePath, "utf8");

const match = src.match(/create_whatsapp_booking_handoff[\s\S]*?return json\(\{ ok: true, booking_confirmed: true, reference: ref/);
assert.ok(match, "non-express booking handoff block must exist");
const block = match[0];

// 1. Must reassign finalAppointment = recovered on recovery path
assert.ok(
  /let finalAppointment\s*=\s*appointment/.test(block) && /finalAppointment\s*=\s*recovered/.test(block),
  "RED: recovered appointment is never assigned to finalAppointment (leaves stale booking_reference)"
);

// 2. Must read appointment_id (falling back to id)
assert.ok(
  /finalAppointment\?\.appointment_id/.test(block),
  "RED: non-express path reads appointment.id instead of appointment.appointment_id!"
);

// 3. Must NOT pass raw appointment.id into notify-booking or managed_appointment
assert.ok(
  !/String\(appointment\.id\)/.test(block) && !/id:\s*appointment\.id/.test(block),
  "RED: must use finalApptId for notify-booking and managed_appointment.id"
);

console.log("PASS: Non-express WhatsApp booking uses finalAppointment.appointment_id (including recovery)");
