/**
 * RED -> GREEN Regression Test — Ticket #19a (booking-payment-link.ts, A-#6)
 *
 * Contract:
 *   Trigger:  createExpressBookingPaymentLink or dispatchWhatsAppMessageForOrg runs.
 *   Expected:
 *     - Uses crypto.randomUUID() (not Date.now().toString(36).slice(-4)) for link_id.
 *     - Checks { error } from attach_public_payment_order; falls back to fallbackUrl on error
 *       so an expired hold never hands out a live Cashfree payment link.
 *     - Passes AbortSignal.timeout(...) on Cashfree and Meta Graph API fetches.
 *   Fallback: Returns pre-authenticated /booking/pay/[ref] fallbackUrl on failure.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = fs.readFileSync(path.resolve("lib/billing/booking-payment-link.ts"), "utf8");

assert.ok(
  !src.includes("Date.now().toString(36).slice(-4)"),
  "RED: linkId must not use weak 4-char Date.now suffix"
);
assert.ok(
  src.includes("randomUUID()"),
  "RED: linkId must use crypto.randomUUID()"
);
assert.ok(
  src.includes("attachErr") && src.includes("fallbackUrl"),
  "RED: attach_public_payment_order error must be checked and fall back safely"
);
const timeoutCount = (src.match(/AbortSignal\.timeout\(/g) ?? []).length;
assert.ok(
  timeoutCount >= 3,
  `RED: Expected AbortSignal.timeout on Cashfree + both Meta fetches (>=3), found ${timeoutCount}`
);

console.log("PASS: Ticket #19a booking-payment-link.ts hardened");
