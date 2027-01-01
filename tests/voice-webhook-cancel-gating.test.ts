/**
 * RED -> GREEN Regression Test — Defect C-#1 & B-#4
 *
 * Contract:
 *   Trigger:  app/api/webhooks/voice/route.ts receives `outbound.reminder_cancelled`.
 *   Expected: Calls patient_cancel_appointment_atomic with an actor_type accepted
 *             by appointment_events_actor_type_check ('customer', NOT 'voice_agent'),
 *             and updates patient_followups + emits "Appointment Cancelled / Slot reopened"
 *             ONLY when cancelErr is null AND cancelObj.cancelled === true.
 *   Fallback: When RPC errors or returns cancelled: false (e.g. <4hr paid cutoff,
 *             past_appointment), NEVER mark followup cancelled or claim "Slot reopened";
 *             log/notify desk review (except benign already_cancelled).
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const routePath = path.resolve("app/api/webhooks/voice/route.ts");
const src = fs.readFileSync(routePath, "utf8");

const match = src.match(/case "outbound\.reminder_cancelled": \{([\s\S]*?)break;\s*\}/);
assert.ok(match, "case 'outbound.reminder_cancelled' block must exist");
const block = match[1];

// 1. Must NOT pass invalid actor_type "voice_agent" (violates appointment_events_actor_type_check)
assert.ok(
  !/p_actor_type:\s*"voice_agent"/.test(block),
  'RED: p_actor_type: "voice_agent" violates appointment_events_actor_type_check and ALWAYS rolls back!'
);
assert.ok(
  /p_actor_type:\s*"customer"/.test(block),
  'RED: Must pass valid p_actor_type: "customer" (with p_source: "outbound_voice_reminder")'
);

// 2. Follow-up cancellation update MUST be gated inside the cancelled===true check (not unconditional)
const cancelTrueIdx = block.indexOf("cancelObj.cancelled");
assert.ok(cancelTrueIdx > -1, "Must check cancelObj.cancelled");
const followUpIdx = block.indexOf('.from("patient_followups")');
assert.ok(followUpIdx > -1, "Must update patient_followups");
const notifyCancelledIdx = block.indexOf("Appointment Cancelled:");
assert.ok(notifyCancelledIdx > -1, "Must notify org admins on actual cancellation");

assert.ok(
  /didCancel\s*=\s*true/.test(block) &&
    /if\s*\(\s*didCancel/.test(block) &&
    block.indexOf("if (didCancel") < followUpIdx &&
    block.indexOf("if (didCancel") < notifyCancelledIdx,
  "RED: patient_followups update and 'Appointment Cancelled' alert must be strictly gated on didCancel (cancelObj.cancelled === true)"
);

// 3. Followup ID must be UUID-checked
assert.ok(
  /UUID_RE\.test\(String\(followupId\)\)/.test(block),
  "RED: followupId must be validated with UUID_RE before DB update"
);

// 4. Blocked/failed cancel (other than already_cancelled) must alert desk review, not claim Slot reopened
assert.ok(
  block.includes("Cancellation Blocked") || block.includes("Cancellation Failed"),
  "RED: Blocked or failed cancellation must emit a distinct desk-review alert"
);

console.log("PASS: outbound.reminder_cancelled uses valid actor_type and gates followup/alerts on cancelled===true");
