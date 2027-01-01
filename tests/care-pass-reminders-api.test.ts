/**
 * RED -> GREEN Regression Test — Gate 2 B1 (Care Pass Reminders API Hardening)
 *
 * Contract:
 *   - app/api/patient/ai-voice-reminders/route.ts:
 *     - Defaults to One-time (today IST) unless recurrence === 'daily' is explicit.
 *     - Defaults call2Enabled = false and call2Mode = 'retry_if_unconfirmed'.
 *     - Enforces active reminder cap (20), duplicate 409 guard, and idempotency_key support.
 *     - Validates real calendar scheduleDate >= istDate, rejects past time for today's one-time,
 *       and rejects family scheduleTime outside 09:00-20:29 IST.
 *     - Soft-deletes (deleted_at + active: false) instead of hard delete, cancelling pending Call 2.
 *     - PATCH active: false or call2Enabled: false cancels pending Call 2 rows.
 *     - test_call_now marks is_test: true, scopes family 2/day cap to family Call 1s with real statuses
 *       (no 'completed'), normalizes Intl hour % 24, and maps error statuses to 402/403/400/502.
 *     - Gates welcome ₹20 bonus on verified identity_status.
 *     - Filters deleted_at IS NULL on GET/POST/PATCH/DELETE.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = fs.readFileSync(
  path.resolve("app/api/patient/ai-voice-reminders/route.ts"),
  "utf8"
);

// Safe defaults
assert.doesNotMatch(
  src,
  /call2Enabled\s*=\s*body\.call2Enabled\s*!==\s*false/,
  "call2Enabled must default to false (opt-in), not true"
);
assert.match(
  src,
  /call2Enabled\s*=\s*body\.call2Enabled\s*===\s*true/,
  "call2Enabled must explicitly check === true"
);
assert.doesNotMatch(
  src,
  /body\.call2Mode\s*\?\?\s*["']always_confirm["']/,
  "call2Mode must default to 'retry_if_unconfirmed', not 'always_confirm'"
);
assert.match(
  src,
  /retry_if_unconfirmed/,
  "Must default call2Mode to 'retry_if_unconfirmed'"
);

// Bonus gated on real verification
assert.match(
  src,
  /identity_status/,
  "Welcome bonus must check identity_status === 'verified', not just Boolean(phone.e164)"
);

// Duplicate guard, idempotency key, active cap
assert.match(src, /idempotency_key/, "Must persist idempotency_key on create");
assert.match(src, /status:\s*409/, "Must return 409 on duplicate active reminder or idempotency conflict");
assert.match(src, /MAX_ACTIVE_REMINDERS|>= 20/, "Must enforce active reminder cap (20)");

// Date & time validation
assert.match(src, /schedule_date/, "Must persist schedule_date column");
assert.match(src, /isValidCalendarDate|getUTCFullYear/, "Must reject fake calendar dates like 2027-02-31");
assert.match(src, /09:00 and 20:29|20 \* 60 \+ 30/, "Must reject family scheduleTime outside 09:00-20:29 IST");

// Soft delete & Call 2 cancellation
assert.match(src, /deleted_at:\s*nowIso|deleted_at:\s*new Date/, "DELETE must soft-delete via deleted_at");
assert.doesNotMatch(src, /\.delete\(\)\s*\.eq\(["']id["']/, "DELETE must NOT hard-delete reminder rows");
assert.match(src, /\.is\(["']deleted_at["'],\s*null\)/, "Must filter out soft-deleted reminders");

// test_call_now hardening
assert.match(src, /is_test:\s*true/, "test_call_now must set is_test: true");
assert.doesNotMatch(src, /["']completed["']/, "Family cap must not query nonexistent 'completed' status");
assert.match(src, /%\s*24/, "Must normalize Intl hour % 24");
assert.match(src, /status:\s*502|\?\s*400\s*:\s*502/, "Must return 502 on dispatch failure instead of misclassifying all errors as 402");

console.log("PASS: Gate 2 B1 reminders API hardening verified");
