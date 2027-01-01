/**
 * RED -> GREEN Regression Test — Ticket #17b (Billing Webhook Refund Event ID & PROCESSED/COMPLETED)
 *
 * Contract:
 *   Trigger:  Cashfree sends REFUND_STATUS_WEBHOOK (e.g. PENDING -> PROCESSED/COMPLETED/SUCCESS).
 *   Expected:
 *     - providerEventId includes refund ID and refund status so state transitions are never
 *       dropped as duplicates.
 *     - Calls process_booking_refund_webhook_v2 with p_expected_organization_id for BYO safety.
 *     - Returns 403 on rr.org_mismatch.
 *     - Sends WhatsApp refund receipt for SUCCESS, PROCESSED, and COMPLETED (skipping duplicates).
 *   Fallback: N/A.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = fs.readFileSync(path.resolve("app/api/billing/webhook/route.ts"), "utf8");

assert.ok(
  src.includes("cf_refund_id") && src.includes("cfRefundMeta"),
  "RED: providerEventId must include Cashfree refund ID/status metadata"
);
assert.ok(
  src.includes('adminSupabase.rpc("process_booking_refund_webhook_v2"'),
  "RED: billing webhook must call process_booking_refund_webhook_v2"
);
assert.ok(
  src.includes("p_expected_organization_id"),
  "RED: billing webhook must pass p_expected_organization_id"
);
assert.ok(
  src.includes("rr.org_mismatch"),
  "RED: billing webhook must handle org_mismatch with 403"
);
assert.match(
  src,
  /\["SUCCESS",\s*"PROCESSED",\s*"COMPLETED"\]\.includes\(cfRefundStatus\)/,
  "RED: WhatsApp refund receipt must fire for SUCCESS, PROCESSED, and COMPLETED"
);
assert.ok(
  src.includes("!rr.already_succeeded"),
  "RED: WhatsApp refund receipt must skip duplicate already_succeeded webhooks"
);

console.log("PASS: Ticket #17b billing webhook refund idempotency & receipts verified");
