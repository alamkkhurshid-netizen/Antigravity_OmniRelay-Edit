import test from "node:test";
import assert from "node:assert/strict";
import {
  AI_VOICE_REMINDER_TEMPLATES,
  PATIENT_VOICE_PACKS,
  buildPersonalAiReminderScript,
  calculate30SecPulseBilling,
  getWalletPackById,
} from "../lib/patient/ai-voice-reminders.ts";

test("calculate30SecPulseBilling bills 30s pulses cleanly and ₹0 when unanswered", () => {
  assert.deepEqual(calculate30SecPulseBilling(0, 399, false), {
    pulses: 0,
    pulseRatePaise: 200,
    totalPaise: 0,
  });
  assert.deepEqual(calculate30SecPulseBilling(22, 399, false), {
    pulses: 0,
    pulseRatePaise: 200,
    totalPaise: 0,
  });
  assert.deepEqual(calculate30SecPulseBilling(24, 399, true), {
    pulses: 1,
    pulseRatePaise: 200,
    totalPaise: 200,
  });
  assert.deepEqual(calculate30SecPulseBilling(45, 285, true), {
    pulses: 2,
    pulseRatePaise: 143,
    totalPaise: 286,
  });
});

test("buildPersonalAiReminderScript interpolates caller name for Call 1 and Call 2", () => {
  const tpl = AI_VOICE_REMINDER_TEMPLATES[0];
  const call1 = buildPersonalAiReminderScript({
    callerName: "Khurshid",
    customScript: tpl.scriptTemplate,
    title: "5 AM Workout",
    category: "workout",
    tone: "high_energy_coach",
    callStage: 1,
  });
  assert.match(call1, /Hey Khurshid/);
  assert.match(call1, /press 1 to confirm/i);

  const call2 = buildPersonalAiReminderScript({
    callerName: "Khurshid",
    customScript: tpl.scriptTemplate,
    title: "5 AM Workout",
    category: "workout",
    tone: "high_energy_coach",
    callStage: 2,
    delayMinutes: 15,
  });
  assert.match(call2, /Khurshid/);
  assert.match(call2, /15-minute accountability check/i);
  assert.match(call2, /5 AM Workout/);
});

test("PATIENT_VOICE_PACKS expose exact recharge rates from ₹3.99 down to ₹2.85/min", () => {
  assert.equal(PATIENT_VOICE_PACKS.length, 3);
  assert.equal(getWalletPackById("starter_99")?.ratePerMinPaise, 399);
  assert.equal(getWalletPackById("habit_249")?.ratePerMinPaise, 332);
  assert.equal(getWalletPackById("power_499")?.ratePerMinPaise, 285);
});
