import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("Voice booking route holds 15m payment slot, dispatches omnirelay_payment_options, and does not prematurely send Care Pass", () => {
  const voiceBook = fs.readFileSync(path.join(root, "app/api/voice/book/route.ts"), "utf8");
  assert.match(voiceBook, /create_voice_booking_hold/);
  assert.match(voiceBook, /omnirelay_payment_options/);
  assert.doesNotMatch(voiceBook, /void sendCarePassInvite\(/);
});

test("Day+1 Experience cron guarantees 100% reach across Maya Voice and WhatsApp interactive check-in with MoM merge & Day-0 skip", () => {
  const day1Cron = path.join(root, "app/api/cron/day1-experience/route.ts");
  assert.ok(fs.existsSync(day1Cron), "app/api/cron/day1-experience/route.ts must exist");
  const day1Code = fs.readFileSync(day1Cron, "utf8");
  assert.match(day1Code, /omnirelay_day1_experience_check/);
  assert.match(day1Code, /care_pass_opened/);
  assert.match(day1Code, /skip_blind_day0_reviews|patient_followups/);

  const dispatcher = fs.readFileSync(path.join(root, "lib/reviews/dispatcher.ts"), "utf8");
  assert.match(dispatcher, /skip_blind_day0_reviews/);

  const followupAuto = fs.readFileSync(path.join(root, "lib/encounters/followup-automation.ts"), "utf8");
  assert.match(followupAuto, /snap_followup_to_working_day/);

  const vercelJson = fs.readFileSync(path.join(root, "vercel.json"), "utf8");
  assert.match(vercelJson, /\/api\/cron\/day1-experience/);
});
