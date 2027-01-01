/**
 * RED -> GREEN Regression Test — Ticket #15c (STOP/START Opt-Out Phone Normalization Parity)
 *
 * Contract:
 *   Trigger:  Patient sends STOP/UNSUBSCRIBE/OPT OUT (text or interactive button/list reply).
 *   Expected: private.capture_whatsapp_opt_out() normalizes phone with
 *             private.normalize_phone_identity() (matching restore_whatsapp_care_consent),
 *             parses interactive button/list reply titles/ids, matches patient_profiles via
 *             normalized_phone (with digits fallback), and updates campaign_recipients using
 *             private.normalize_phone_identity().
 *   Fallback: Expand-only CREATE OR REPLACE FUNCTION preserving trigger signature.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const migPath = path.resolve(
  "supabase/migrations/20270101080000_opt_out_phone_normalization_parity.sql"
);

assert.ok(
  fs.existsSync(migPath),
  "RED: Migration 20270101080000_opt_out_phone_normalization_parity.sql does not exist yet"
);

const sql = fs.readFileSync(migPath, "utf8");
assert.match(
  sql,
  /CREATE\s+OR\s+REPLACE\s+FUNCTION\s+private\.capture_whatsapp_opt_out\(\)/i,
  "Must replace private.capture_whatsapp_opt_out()"
);
assert.match(
  sql,
  /private\.normalize_phone_identity\(new\.contact_address\)/i,
  "Must normalize new.contact_address via private.normalize_phone_identity()"
);
assert.match(
  sql,
  /button_reply/i,
  "Must parse interactive button_reply payload"
);
assert.match(
  sql,
  /list_reply/i,
  "Must parse interactive list_reply payload"
);
assert.match(
  sql,
  /normalized_phone\s*=\s*v_normalized/i,
  "Must match patient_profiles.normalized_phone"
);
assert.match(
  sql,
  /private\.normalize_phone_identity\(recipient_address\)\s*=\s*v_normalized/i,
  "Must match campaign_recipients using private.normalize_phone_identity()"
);
assert.match(
  sql,
  /communication_opt_outs[\s\S]*v_normalized/i,
  "Must persist normalized address into communication_opt_outs"
);

console.log("PASS: Ticket #15c STOP/START phone normalization parity verified");
