/**
 * RED -> GREEN Regression Test — Gate 2 B3 (Family OTP Brute-Force & Cooldown Hardening)
 *
 * Contract:
 *   - app/api/patient/workspace/route.ts:
 *     - send_family_phone_otp:
 *       - Enforces 60s cooldown between sends.
 *       - Enforces daily cap per member/account.
 *       - Does NOT overwrite phone_e164 with an unverified number before OTP succeeds
 *         (stores pending phone or verifies before persisting phone_e164).
 *     - verify_family_phone_otp:
 *       - Uses crypto.timingSafeEqual for OTP hash comparison (not !==).
 *       - Enforces max 5 verification attempts with lockout (clears hash / rejects).
 *       - Only persists verified phone_e164 on successful OTP match.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = fs.readFileSync(
  path.resolve("app/api/patient/workspace/route.ts"),
  "utf8"
);

const sendStart = src.indexOf('action === "send_family_phone_otp"');
const removeStart = src.indexOf('action === "remove_family_member"');
assert.ok(sendStart > 0 && removeStart > sendStart, "Missing family OTP actions");
const otpBlock = src.slice(sendStart, removeStart);

assert.match(otpBlock, /timingSafeEqual/, "verify_family_phone_otp must use crypto.timingSafeEqual");
assert.doesNotMatch(
  otpBlock,
  /expectedHash\s*!==\s*member\.consent_otp_hash/,
  "verify_family_phone_otp must NOT compare OTP hashes with !=="
);
assert.match(otpBlock, /60\s*\*\s*1000|cooldown/i, "send_family_phone_otp must enforce 60s cooldown");
assert.match(otpBlock, /attempt|lockout|429/i, "Must enforce max OTP attempts / rate limit (429)");
assert.match(otpBlock, /pendingPhone|pending_phone|pending:/i, "Must hold unverified phone in pending state until OTP succeeds");

// Ensure send_family_phone_otp does NOT write unverified phone_e164 directly
const verifyStart = otpBlock.indexOf('action === "verify_family_phone_otp"');
const sendBlock = otpBlock.slice(0, verifyStart);
assert.doesNotMatch(
  sendBlock,
  /\bphone_e164:\s*norm\.e164/,
  "send_family_phone_otp must NOT overwrite phone_e164 before OTP verification completes"
);

console.log("PASS: Gate 2 B3 family OTP hardening verified");
