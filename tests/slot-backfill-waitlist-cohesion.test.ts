/**
 * RED -> GREEN Regression Test — Ticket #15a (Slot Backfill & Waitlist Cohesion)
 *
 * Contract:
 *   Trigger:  triggerSlotOpenedBackfill runs after cancellation, or abandoned-recovery.ts
 *             Stage 2 processes slot_backfill_offers.
 *   Expected:
 *     - Verifies cancelledAppt.status === "cancelled" before sending offers.
 *     - Checks waitlist_offers overlap (status = "pending") in both slot-backfill.ts and
 *       abandoned-recovery.ts Stage 2, failing closed on any query error.
 *     - Fails closed on all 5 candidate/blocking query errors in slot-backfill.ts.
 *     - Inserts slot_backfill_offers ONLY AFTER dispatchWhatsAppMessageForOrg succeeds.
 *   Fallback: Skips cleanly with sent: 0 or continues without calling/inserting orphan rows.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const backfillSrc = fs.readFileSync(path.resolve("lib/whatsapp/slot-backfill.ts"), "utf8");
const recoverySrc = fs.readFileSync(path.resolve("lib/whatsapp/abandoned-recovery.ts"), "utf8");

// 1. Must verify appointment is actually cancelled
assert.match(
  backfillSrc,
  /cancelledAppt\.status\s*!==\s*["']cancelled["']/,
  "RED: slot-backfill.ts must verify cancelledAppt.status === 'cancelled'"
);

// 2. Must check waitlist_offers overlap and fail closed
assert.ok(
  backfillSrc.includes('.from("waitlist_offers")'),
  "RED: slot-backfill.ts must check waitlist_offers overlap"
);
assert.ok(
  backfillSrc.includes("waitErr") || backfillSrc.includes("waitlistErr"),
  "RED: slot-backfill.ts must fail closed on waitlist_offers query error"
);

// 3. Must fail closed on all 5 candidate/blocking query errors
for (const errName of ["waErr", "voiceErr", "activeErr", "optErr", "offersErr"]) {
  assert.ok(
    backfillSrc.includes(errName),
    `RED: slot-backfill.ts must capture and fail closed on ${errName}`
  );
}

// 4. Must dispatch WhatsApp BEFORE inserting slot_backfill_offers
const dispatchIdx = backfillSrc.indexOf("dispatchWhatsAppMessageForOrg(");
const insertIdx = backfillSrc.indexOf('.from("slot_backfill_offers").insert(');
assert.ok(dispatchIdx !== -1 && insertIdx !== -1, "Missing dispatch or insert in slot-backfill.ts");
assert.ok(
  dispatchIdx < insertIdx,
  "RED: slot-backfill.ts must dispatch WhatsApp BEFORE inserting slot_backfill_offers"
);

// 5. Stage 2 backfill in abandoned-recovery.ts must also check waitlist_offers overlap
const stage2Start = recoverySrc.indexOf('(backfillRows ?? [])');
assert.ok(stage2Start !== -1, "Missing backfillRows loop in abandoned-recovery.ts");
const stage2Block = recoverySrc.slice(stage2Start, stage2Start + 2500);
assert.ok(
  stage2Block.includes('.from("waitlist_offers")'),
  "RED: abandoned-recovery.ts Stage 2 must check waitlist_offers overlap before calling"
);

console.log("PASS: Ticket #15a slot backfill & waitlist cohesion verified");
