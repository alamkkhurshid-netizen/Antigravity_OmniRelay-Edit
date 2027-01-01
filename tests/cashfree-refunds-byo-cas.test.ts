/**
 * RED -> GREEN Regression Test — Defect C-#5 & C-#6
 *
 * Contract:
 *   Trigger:  processBookingRefundForAppointment() runs for a direct_byo Cashfree
 *             clinic or finishes posting a refund to Cashfree.
 *   Expected:
 *     1. direct_byo reads `cfg.public_key_id` + `cfg.secret_key` (never `cfg.app_id`),
 *        NEVER falls back to platform CASHFREE_APP_ID/CASHFREE_SECRET_KEY, and
 *        selects sandbox vs live Cashfree URL from `cfg.status`.
 *     2. Post-Cashfree booking_refunds update guards `.eq("status", "processing")`
 *        so a concurrent webhook transition to 'succeeded' is never downgraded.
 *   Fallback: Missing direct_byo credentials set `manual_desk_required` and alert
 *             the clinic desk instead of charging platform credentials.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const filePath = path.resolve("lib/billing/cashfree-refunds.ts");
const src = fs.readFileSync(filePath, "utf8");

// 1. Must NOT read non-existent cfg.app_id
assert.ok(
  !/cfg\.app_id/.test(src),
  "RED: cashfree-refunds.ts checks cfg.app_id instead of cfg.public_key_id — 100% of direct_byo refunds fall back to platform credentials!"
);
assert.ok(
  /cfg\.public_key_id/.test(src),
  "RED: Must read cfg.public_key_id from get_clinic_payment_runtime_config"
);

// 2. direct_byo must NOT silently keep platform credentials when RPC fails/empty
const byoBlockMatch = src.match(/if \(settlementMode === "direct_byo"\) \{([\s\S]*?)\n  \}/);
assert.ok(byoBlockMatch, "direct_byo block must exist");
const byoBlock = byoBlockMatch[1];
assert.ok(
  /appId\s*=\s*""/.test(byoBlock) && /secretKey\s*=\s*""/.test(byoBlock),
  "RED: direct_byo must clear platform creds first so missing BYO keys never fall back to platform account"
);

// 3. direct_byo must respect cfg.status === 'test' vs live URL
assert.ok(
  /cfg\.status/.test(byoBlock) && /sandbox\.cashfree\.com/.test(byoBlock),
  "RED: direct_byo must respect cfg.status (sandbox vs live Cashfree base URL)"
);

// 4. Post-Cashfree update must include .eq("status", "processing") CAS guard
const postUpdateMatch = src.match(/provider_refund_id:\s*providerRefundId,[\s\S]{0,350}?\.eq\("id",\s*refundRow\.id\)([\s\S]{0,120}?);/);
assert.ok(postUpdateMatch, "Post-Cashfree booking_refunds update must exist");
assert.ok(
  /\.eq\("status",\s*"processing"\)/.test(postUpdateMatch[1]),
  'RED: Post-Cashfree update omits .eq("status", "processing") and can downgrade webhook succeeded -> processing!'
);

console.log("PASS: direct_byo uses public_key_id/status with no platform fallback, and post-Cashfree update uses processing CAS");
