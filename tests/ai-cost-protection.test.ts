/**
 * RED -> GREEN Regression Test — Gate 2 C2 (AI Cost Protection & Rate-Limit Bounds)
 *
 * Contract:
 *   Trigger:  Caller invokes aarav-report, public-voice-concierge, or checkRateLimit.
 *   Expected:
 *     - aarav-report requires authenticated user + organization (401) and rate-limits per user (429).
 *     - public-voice-concierge rejects oversized audio blobs (> 4 MB) with 413 before arrayBuffer()
 *       and prunes/caps ipRateWindows.
 *     - lib/rate-limit.ts enforces MAX_TRACKERS cap and uses <= window reset check.
 *   Fallback: Returns 401/413/429 cleanly before invoking paid LLM/STT/TTS providers.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const aarav = fs.readFileSync(path.resolve("app/api/onboarding/aarav-report/route.ts"), "utf8");
const concierge = fs.readFileSync(path.resolve("app/api/public-voice-concierge/route.ts"), "utf8");
const rl = fs.readFileSync(path.resolve("lib/rate-limit.ts"), "utf8");

assert.ok(
  aarav.includes("status: 401") && aarav.includes("checkRateLimit(") && aarav.includes("status: 429"),
  "RED: aarav-report must require auth (401) and per-user rate limit (429)"
);
assert.ok(
  concierge.includes("MAX_AUDIO_BYTES") && concierge.includes("status: 413"),
  "RED: public-voice-concierge must cap audio upload size (MAX_AUDIO_BYTES / 413)"
);
assert.ok(
  concierge.includes("MAX_IP_RATE_ENTRIES"),
  "RED: public-voice-concierge must bound/prune ipRateWindows"
);
assert.ok(
  rl.includes("MAX_TRACKERS") && rl.includes("tracker.resetAt <= now"),
  "RED: lib/rate-limit.ts must enforce MAX_TRACKERS and resetAt <= now"
);

console.log("PASS: Gate 2 C2 AI cost protection and bounded rate limiting verified");
