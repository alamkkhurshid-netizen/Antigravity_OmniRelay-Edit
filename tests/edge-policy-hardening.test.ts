/**
 * RED -> GREEN Regression Test — Ticket #19b (A-N2 .or() injection, WABA limit, policy IST)
 *
 * Contract:
 *   Trigger:  Concierge resolves WhatsApp credentials, webhook falls back to WABA lookup,
 *             or policy.mjs computes nextSevenDates().
 *   Expected:
 *     - concierge/index.ts eliminates unsanitized .or(`address.eq.${resolvedPhoneId},status.eq.connected`).
 *     - whatsapp-webhook/index.ts adds .limit(1) on WABA fallback and AbortSignal.timeout on concierge fetch.
 *     - policy.mjs nextSevenDates formats dates in Asia/Kolkata (not UTC toISOString().slice(0,10)).
 *   Fallback: Safe lookup avoids PGRST116 and filter injection.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const conciergeSrc = fs.readFileSync(
  path.resolve("supabase/functions/whatsapp-booking-concierge/index.ts"),
  "utf8"
);
const webhookSrc = fs.readFileSync(
  path.resolve("supabase/functions/whatsapp-webhook/index.ts"),
  "utf8"
);
const policySrc = fs.readFileSync(
  path.resolve("supabase/functions/whatsapp-booking-concierge/policy.mjs"),
  "utf8"
);

assert.ok(
  !conciergeSrc.includes(".or(`address.eq.${resolvedPhoneId},status.eq.connected`)"),
  "RED: concierge must not use unsanitized .or() filter with resolvedPhoneId"
);
assert.match(
  webhookSrc,
  /\.eq\("external_account_id",\s*wabaId\)[\s\S]{0,200}\.limit\(1\)/,
  "RED: whatsapp-webhook WABA lookup must include .limit(1) to prevent PGRST116"
);
assert.match(
  webhookSrc,
  /functions\/v1\/whatsapp-booking-concierge`[\s\S]{0,450}AbortSignal\.timeout\(/,
  "RED: whatsapp-webhook concierge invocation must include AbortSignal.timeout"
);

const fnIdx = policySrc.indexOf("export function nextSevenDates(");
assert.ok(fnIdx !== -1, "Missing nextSevenDates in policy.mjs");
const fnBlock = policySrc.slice(fnIdx, fnIdx + 400);
assert.ok(
  fnBlock.includes("Asia/Kolkata") && !fnBlock.includes("toISOString().slice(0, 10)"),
  "RED: nextSevenDates must format dates in Asia/Kolkata, not UTC"
);

console.log("PASS: Ticket #19b concierge .or(), webhook WABA/timeout, and policy IST verified");
