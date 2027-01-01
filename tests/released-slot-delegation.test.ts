/**
 * RED -> GREEN Regression Test — Ticket #15b (Consolidate notifyUnbookedCustomersOnReleasedSlot)
 *
 * Contract:
 *   Trigger:  A caller invokes notifyUnbookedCustomersOnReleasedSlot after slot cancellation.
 *   Expected: Delegates directly to triggerSlotOpenedBackfill(admin, params) and returns
 *             { notified: res.sent } so there is a single waitlist-aware, fail-closed backfill
 *             engine that writes slot_backfill_offers only after WhatsApp dispatch succeeds.
 *   Fallback: Catches unexpected errors cleanly and returns { notified: 0 }.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = fs.readFileSync(path.resolve("lib/billing/cashfree-refunds.ts"), "utf8");
const fnIdx = src.indexOf("export async function notifyUnbookedCustomersOnReleasedSlot(");
assert.ok(fnIdx !== -1, "Missing notifyUnbookedCustomersOnReleasedSlot export");
const fnBody = src.slice(fnIdx);

assert.ok(
  src.includes('import { triggerSlotOpenedBackfill } from "@/lib/whatsapp/slot-backfill"'),
  "RED: cashfree-refunds.ts must import triggerSlotOpenedBackfill"
);
assert.ok(
  fnBody.includes("triggerSlotOpenedBackfill(admin, params)"),
  "RED: notifyUnbookedCustomersOnReleasedSlot must delegate to triggerSlotOpenedBackfill"
);
assert.ok(
  !fnBody.includes('.from("whatsapp_booking_sessions")'),
  "RED: duplicate uncoordinated whatsapp_booking_sessions scan must be removed"
);
assert.ok(
  !fnBody.includes("dispatchWhatsAppMessageForOrg("),
  "RED: duplicate uncoordinated dispatchWhatsAppMessageForOrg call must be removed"
);

console.log("PASS: Ticket #15b notifyUnbookedCustomersOnReleasedSlot delegates to triggerSlotOpenedBackfill");
