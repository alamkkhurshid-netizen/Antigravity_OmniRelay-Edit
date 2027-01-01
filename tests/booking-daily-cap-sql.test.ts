/**
 * RED -> GREEN Regression Test — Ticket #18a (2/day cap & schedule_exceptions in booking RPCs)
 *
 * Contract:
 *   Trigger:  Patient books via create_public_appointment or book_express_slot (including
 *             fall-forward onto a different date).
 *   Expected:
 *     - create_public_appointment checks active public.schedule_exceptions and enforces
 *       the 2-booking/day cap per normalized phone number.
 *     - book_express_slot re-checks the 2-booking/day cap for each candidate slot's actual
 *       date (v_cand AT TIME ZONE v_tz)::date so fall-forward cannot bypass the cap.
 *   Fallback: Expand-only migration preserving both RPC signatures verbatim.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const migPath = path.resolve(
  "supabase/migrations/20270101100000_booking_daily_cap_and_exceptions.sql"
);
assert.ok(
  fs.existsSync(migPath),
  "RED: Migration 20270101100000_booking_daily_cap_and_exceptions.sql does not exist yet"
);

const sql = fs.readFileSync(migPath, "utf8");

const pubStart = sql.indexOf("FUNCTION public.create_public_appointment(");
const pubEnd = sql.indexOf("$function$;", pubStart);
assert.ok(pubStart !== -1 && pubEnd !== -1, "Missing create_public_appointment");
const pubBody = sql.slice(pubStart, pubEnd);
assert.match(pubBody, /schedule_exceptions/i, "create_public_appointment must check schedule_exceptions");
assert.match(pubBody, /v_day_confirmed\s*>=\s*2/i, "create_public_appointment must enforce 2/day cap");
assert.match(pubBody, /normalize_phone_identity/i, "create_public_appointment must normalize phone");

const expStart = sql.indexOf("FUNCTION public.book_express_slot(");
const expEnd = sql.indexOf("$function$;", expStart);
assert.ok(expStart !== -1 && expEnd !== -1, "Missing book_express_slot");
const expBody = sql.slice(expStart, expEnd);
assert.match(
  expBody,
  /FOREACH\s+v_cand\s+IN\s+ARRAY\s+v_candidates[\s\S]{0,900}v_cand\s+AT\s+TIME\s+ZONE\s+v_tz/i,
  "book_express_slot must re-check 2/day cap on candidate's actual local date inside loop"
);

console.log("PASS: Ticket #18a booking RPC daily cap and schedule_exceptions verified");
