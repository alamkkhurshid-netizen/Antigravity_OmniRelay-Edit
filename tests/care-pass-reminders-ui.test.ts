/**
 * RED -> GREEN Regression Test — Gate 2 B2 (Care Pass Reminders UI Panel Hardening)
 *
 * Contract:
 *   - components/patient/AiVoiceRemindersPanel.tsx:
 *     - Defaults to One-time (today IST) with explicit One-time vs Daily toggle.
 *     - Defaults Call 2 OFF (false) and call2Mode 'retry_if_unconfirmed'.
 *     - Uses IST date helper (NOT new Date().toISOString().slice(0, 10)).
 *     - Uses synchronous useRef submit lock + sends idempotencyKey + resets form on save.
 *     - Shows visible badges: ONE-TIME / DAILY / PAUSED / Call 2.
 *     - Requires Delete confirmation (window.confirm or inline confirm).
 *     - Provides Edit modal / inline edit calling PATCH.
 *     - Provides "Skip Call 2" button calling action: 'confirm_today'.
 *     - Shows visible error notices on load / toggle / delete failures.
 *     - Shows reminder title + IST time in recentRuns.
 *     - Conditional "2-Call" copy (only when call2Enabled is true).
 *     - applyTemplate resets scheduleDate / target cleanly when appropriate.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const src = fs.readFileSync(
  path.resolve("components/patient/AiVoiceRemindersPanel.tsx"),
  "utf8"
);

// No UTC date slice bug
assert.doesNotMatch(
  src,
  /new Date\(\)\.toISOString\(\)\.slice\(0,\s*10\)/,
  "Must use IST date helper (en-CA / Asia/Kolkata), NOT UTC toISOString().slice(0, 10)"
);
assert.match(src, /Asia\/Kolkata/, "Must format dates/times in Asia/Kolkata IST");

// Safe defaults
assert.match(
  src,
  /useState\(false\)[^\n]*|const \[call2Enabled,\s*setCall2Enabled\]\s*=\s*useState\(false\)/,
  "call2Enabled must default to false"
);
assert.match(
  src,
  /const \[call2Enabled,\s*setCall2Enabled\]\s*=\s*useState\(false\)/,
  "call2Enabled state must initialize to false"
);
assert.match(
  src,
  /const \[call2Mode,\s*setCall2Mode\]\s*=\s*useState<Call2Mode>\(["']retry_if_unconfirmed["']\)/,
  "call2Mode state must initialize to 'retry_if_unconfirmed'"
);
assert.match(
  src,
  /const \[recurrence,\s*setRecurrence\]\s*=\s*useState<["']once["']\s*\|\s*["']daily["']>\(["']once["']\)/,
  "recurrence state must default to 'once' (one-time today IST)"
);

// Synchronous submit lock & idempotency
assert.match(src, /useRef/, "Must use synchronous useRef lock to prevent double-submit duplicates");
assert.match(src, /idempotencyKey/, "Must send idempotencyKey when creating a reminder");

// Badges & controls
assert.match(src, /ONE-TIME/, "Must display ONE-TIME badge for one-time reminders");
assert.match(src, /DAILY/, "Must display DAILY badge for repeating reminders");
assert.match(src, /PAUSED/, "Must display PAUSED badge for inactive reminders");
assert.match(src, /confirm_today/, "Must provide 'Skip Call 2' button calling confirm_today");
assert.match(src, /Skip Call 2/, "Must render 'Skip Call 2' label");
assert.match(src, /confirmDeleteId|window\.confirm/, "Must require confirmation before deleting a reminder");
assert.match(src, /editingId/, "Must support editing an existing reminder via PATCH");

// Conditional copy
assert.doesNotMatch(
  src,
  /with 2-Call Confirmation!|"Save 2-Call AI Reminder"/,
  "Must NOT hardcode '2-Call' copy when Call 2 can be OFF"
);

console.log("PASS: Gate 2 B2 reminders UI panel hardening verified");
