/**
 * RED -> GREEN Regression Test — Ticket #18b (PKG_* 1-click booking uses book_express_slot RPC)
 *
 * Contract:
 *   Trigger:  Patient taps PKG_BOOK_TOMORROW or PKG_BOOK_WEEKEND in WhatsApp concierge.
 *   Expected: Uses db.rpc("book_express_slot", ...) after requiring active location/resource/service
 *             instead of raw appointments.insert() (which skipped NOT NULL cols, availability,
 *             schedule_exceptions, daily cap, access token, and reminders).
 *   Fallback: Sends polite coordinator fallback message on missing setup or RPC error.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = fs.readFileSync(
  path.resolve("supabase/functions/whatsapp-booking-concierge/index.ts"),
  "utf8"
);
const start = src.indexOf('const pkgPrefixMatch = inbound.match');
assert.ok(start !== -1, "Missing PKG_* handler");
const end = src.indexOf("if (pkgAction === \"BOOK_WEEKEND\")", start);
const block = src.slice(start, start + 5200);

assert.ok(end !== -1, "Missing PKG_BOOK_WEEKEND branch");
assert.ok(
  !block.includes('.from("appointments").insert('),
  "RED: PKG_* handler must not perform a raw appointments.insert()"
);
assert.ok(
  block.includes('db.rpc("book_express_slot"'),
  "RED: PKG_* handler must delegate booking to db.rpc('book_express_slot')"
);
assert.ok(
  block.includes("defaultLoc?.id") && block.includes("defaultRes?.id") && block.includes("defaultSvc?.id"),
  "RED: PKG_* handler must verify active defaultLoc, defaultRes, and defaultSvc before booking"
);

console.log("PASS: Ticket #18b PKG_* 1-click booking delegates to book_express_slot RPC");
