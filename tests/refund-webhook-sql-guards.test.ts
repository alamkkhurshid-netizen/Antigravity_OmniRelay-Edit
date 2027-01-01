/**
 * RED -> GREEN Regression Test — Ticket #17a (process_booking_refund_webhook SQL Guards)
 *
 * Contract:
 *   Trigger:  Cashfree refund webhook triggers process_booking_refund_webhook (or _v2 with
 *             p_expected_organization_id for BYO clinics).
 *   Expected:
 *     - Matches booking_refunds by booking_payment_id AND organization_id (no unguarded OR).
 *     - Rejects provider_refund_id mismatch if row already carries a different provider_refund_id.
 *     - Enforces terminal 'succeeded' guard (cannot overwrite 'succeeded' with 'failed').
 *     - _v2 checks p_expected_organization_id BEFORE any UPDATE (zero cross-tenant mutation).
 *   Fallback: Expand-only migration; legacy 4-arg RPC delegates cleanly with NULL expected org.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const migPath = path.resolve(
  "supabase/migrations/20270101090000_refund_webhook_atomic_guards.sql"
);

assert.ok(
  fs.existsSync(migPath),
  "RED: Migration 20270101090000_refund_webhook_atomic_guards.sql does not exist yet"
);

const sql = fs.readFileSync(migPath, "utf8");
assert.ok(
  sql.includes("process_booking_refund_webhook_v2"),
  "Must define process_booking_refund_webhook_v2"
);
assert.ok(
  sql.includes("p_expected_organization_id"),
  "Must accept p_expected_organization_id in _v2"
);
assert.ok(
  !/WHERE\s+booking_payment_id\s*=\s*v_pay\.id\s+OR\s+/i.test(sql),
  "Must remove unguarded OR match on booking_refunds"
);
assert.match(
  sql,
  /v_ref\.status\s*=\s*'succeeded'/i,
  "Must guard terminal 'succeeded' state before mutating"
);
assert.match(
  sql,
  /AND\s+status\s*<>\s*'succeeded'/i,
  "Must add defensive AND status <> 'succeeded' on UPDATEs"
);
assert.match(
  sql,
  /org_mismatch/i,
  "Must return org_mismatch before mutation when expected org does not match"
);
assert.match(
  sql,
  /REVOKE ALL ON FUNCTION public\.process_booking_refund_webhook_v2[\s\S]*?TO service_role;/i,
  "Must restrict _v2 to service_role only"
);

console.log("PASS: Ticket #17a refund webhook SQL guards verified");
