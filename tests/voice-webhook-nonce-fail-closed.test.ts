/**
 * RED -> GREEN Regression Test — Wave 3B #22b (Voice Webhook Nonce Fail-Closed, B-#7)
 *
 * Contract:
 *   Trigger:  app/api/webhooks/voice/route.ts invokes consume_voice_request_nonce.
 *   Expected: When nonceErr occurs (DB outage/timeout), returns HTTP 503 fail-closed
 *             instead of logging a warning and accepting potentially replayed webhooks.
 *   Fallback: N/A — fail-closed by design so carrier/VM retries safely once DB recovers.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = fs.readFileSync(path.resolve("app/api/webhooks/voice/route.ts"), "utf8");
const idx = src.indexOf("if (nonceErr) {");
assert.ok(idx !== -1, "Missing nonceErr check");
const block = src.slice(idx, idx + 300);

assert.ok(
  block.includes("status: 503"),
  "RED: consume_voice_request_nonce DB error must return HTTP 503 (fail-closed)"
);

console.log("PASS: Wave 3B #22b voice webhook nonce check fails closed with 503");
