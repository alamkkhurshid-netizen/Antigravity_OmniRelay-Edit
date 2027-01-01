/**
 * RED -> GREEN Regression Test — Defect C-NEW-2
 *
 * Contract:
 *   Trigger:  app/api/billing/webhook/route.ts receives a late booking payment
 *             whose 15-min hold expired with no open slot remaining (bp.refund_required === true).
 *   Expected: Uses notifyRefundAdmins() so every inserted app_notifications row
 *             includes NOT NULL recipient_user_id for active owner/admin users,
 *             and checks { error } on operational_events insert.
 *   Fallback: Logs errors explicitly instead of silently dropping the alert.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const webhookPath = path.resolve("app/api/billing/webhook/route.ts");
const src = fs.readFileSync(webhookPath, "utf8");

// Must NOT insert directly into app_notifications without recipient_user_id
const rawInsertMatch = src.match(/from\("app_notifications"\)\.insert\(\{([\s\S]*?)\}\)/);
assert.equal(
  rawInsertMatch,
  null,
  "RED: app/api/billing/webhook/route.ts inserts directly into app_notifications without NOT NULL recipient_user_id!"
);

// Must reuse shared notifyRefundAdmins helper
assert.ok(
  /notifyRefundAdmins\s*\(/.test(src),
  "RED: billing/webhook/route.ts must call notifyRefundAdmins() for late-payment slot-conflict alerts"
);

// Sibling operational_events insert must check { error }
const refundBlockMatch = src.match(/if \(bp\.refund_required === true\) \{([\s\S]*?)\} else if/);
assert.ok(refundBlockMatch, "bp.refund_required block must exist");
assert.ok(
  /error:\s*lateOpErr/.test(refundBlockMatch[1]),
  "RED: operational_events insert in late-payment conflict path must check { error }"
);

console.log("PASS: Late-payment slot-conflict alert uses notifyRefundAdmins (recipient_user_id set) and checks operational_events error");
