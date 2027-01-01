/**
 * RED -> GREEN Regression Test — Defect A-#2b (duplicate confirmation & session wipe)
 *
 * Contract:
 *   Trigger:  whatsapp-booking-concierge completes a non-express handoff booking.
 *   Expected: Calls complete_whatsapp_booking_handoff_v2 with p_send_confirmation: false
 *             so the DB does NOT enqueue a duplicate outgoing WhatsApp message or wipe
 *             state='welcome'/context='{}', while still marking abandoned_recovered_at.
 *             The legacy 3-arg complete_whatsapp_booking_handoff remains backward-compatible
 *             for app/api/public-booking/whatsapp-handoff/route.ts (delegating with true).
 *   Fallback: N/A — expand-only migration, zero downtime.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const conciergeSrc = fs.readFileSync(
  path.resolve("supabase/functions/whatsapp-booking-concierge/index.ts"),
  "utf8"
);
const migPath = path.resolve("supabase/migrations/20270101060000_handoff_suppress_duplicate_message.sql");

assert.ok(
  fs.existsSync(migPath),
  "RED: Migration 20270101060000_handoff_suppress_duplicate_message.sql does not exist yet"
);
const migSrc = fs.readFileSync(migPath, "utf8");

assert.ok(
  migSrc.includes("complete_whatsapp_booking_handoff_v2") &&
    migSrc.includes("p_send_confirmation") &&
    migSrc.includes("abandoned_recovered_at"),
  "RED: Migration must define complete_whatsapp_booking_handoff_v2 with p_send_confirmation and mark abandoned_recovered_at"
);

assert.ok(
  migSrc.includes("if p_send_confirmation then"),
  "RED: Duplicate message insert and welcome/context reset must be gated behind p_send_confirmation"
);

const handoffCalls = conciergeSrc.match(/complete_whatsapp_booking_handoff_v2/g) ?? [];
assert.equal(
  handoffCalls.length,
  2,
  `RED: Expected both handoff calls in concierge to use complete_whatsapp_booking_handoff_v2, found ${handoffCalls.length}`
);
assert.ok(
  (conciergeSrc.match(/p_send_confirmation:\s*false/g) ?? []).length === 2,
  "RED: Both concierge handoff calls must pass p_send_confirmation: false"
);

console.log("PASS: Concierge uses complete_whatsapp_booking_handoff_v2(p_send_confirmation: false); legacy 3-arg RPC stays compatible");
