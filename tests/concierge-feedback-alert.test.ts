/**
 * RED -> GREEN Regression Test — Defect A-#1
 *
 * Contract:
 *   Trigger:  whatsapp-booking-concierge handles Day+1 negative/neutral feedback
 *             (state === "awaiting_experience_note").
 *   Expected: Queries active owner/admin users from public.agents, sets NOT NULL
 *             recipient_user_id on every app_notifications row, and checks
 *             { error } on patient_feedback, private_feedback, and app_notifications.
 *   Fallback: Logs errors explicitly instead of silently swallowing them.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const filePath = path.resolve("supabase/functions/whatsapp-booking-concierge/index.ts");
const src = fs.readFileSync(filePath, "utf8");

const blockMatch = src.match(/if \(state === "awaiting_experience_note"[\s\S]*?let carePassNudge = "";/);
assert.ok(blockMatch, "awaiting_experience_note handler block must exist");
const block = blockMatch[0];

// 1. app_notifications insert must set recipient_user_id (NOT NULL column)
assert.ok(
  /recipient_user_id\s*:/.test(block),
  "RED: app_notifications.insert omits NOT NULL column recipient_user_id (silently drops every feedback alert!)"
);

// 2. Must query public.agents for active owner/admin recipients
assert.ok(
  /from\("agents"\)/.test(block) && /"owner"/.test(block) && /"admin"/.test(block),
  "RED: Must query public.agents for active owner/admin recipients"
);

// 3. Must inspect { error } results instead of discarding Promise.allSettled
assert.ok(
  /patientFeedbackRes\.error|pfErr|patient_feedback insert error/.test(block) &&
    /notifErr|app_notifications insert error/.test(block),
  "RED: Must inspect and log { error } from feedback and app_notifications inserts"
);

console.log("PASS: Concierge feedback alert sets recipient_user_id for active owners/admins and logs insert errors");
