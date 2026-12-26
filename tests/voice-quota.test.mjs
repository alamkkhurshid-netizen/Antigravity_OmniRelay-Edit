import test from "node:test";
import assert from "node:assert/strict";

// Mirror pure functions from lib/billing/voice-quota.ts for zero-dependency Node test execution
function computePulseMinutes(durationSeconds) {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  return Math.max(1, Math.ceil(durationSeconds / 60));
}

function evaluateVoiceAllowance(input) {
  const remainingIncludedMinutes = Math.max(0, input.quotaMinutes - input.minutesUsed);
  const overageRatePaise = Math.max(0, input.overageRatePaise);
  const walletBalancePaise = input.walletBalancePaise;

  let allowed = false;
  let reason = "QUOTA_AND_WALLET_EXHAUSTED";

  if (!input.aiVoiceEnabled) {
    allowed = false;
    reason = "PLAN_VOICE_DISABLED";
  } else if (remainingIncludedMinutes > 0) {
    allowed = true;
    reason = "INCLUDED_QUOTA";
  } else if (overageRatePaise > 0 && walletBalancePaise >= overageRatePaise) {
    allowed = true;
    reason = "WALLET_OVERAGE";
  }

  return { allowed, reason, remainingIncludedMinutes, walletBalancePaise, overageRatePaise };
}

test("1-minute pulse rounding matches Exotel/telephony billing", () => {
  assert.equal(computePulseMinutes(0), 0);
  assert.equal(computePulseMinutes(1), 1);
  assert.equal(computePulseMinutes(60), 1);
  assert.equal(computePulseMinutes(61), 2);
  assert.equal(computePulseMinutes(125), 3);
});

test("Simulates customer with ₹10 wallet & dynamic 500-min Pro Growth plan through exhaustion", () => {
  let minutesUsed = 498;
  const quotaMinutes = 500;
  const overageRatePaise = 500; // ₹5/min
  let walletBalancePaise = 1000; // ₹10.00

  // Call A: 125s -> 3 pulse mins (2 mins from included, 1 min overage = ₹5)
  const preA = evaluateVoiceAllowance({ aiVoiceEnabled: true, quotaMinutes, minutesUsed, walletBalancePaise, overageRatePaise });
  assert.equal(preA.allowed, true);
  assert.equal(preA.reason, "INCLUDED_QUOTA");

  const pulseA = computePulseMinutes(125);
  const incA = Math.min(pulseA, Math.max(0, quotaMinutes - minutesUsed));
  const ovA = pulseA - incA;
  minutesUsed += pulseA;
  walletBalancePaise -= ovA * overageRatePaise;

  assert.equal(incA, 2);
  assert.equal(ovA, 1);
  assert.equal(walletBalancePaise, 500); // ₹5.00 left

  // Call B: 45s -> 1 pulse min (0 included left, 1 min overage = ₹5)
  const preB = evaluateVoiceAllowance({ aiVoiceEnabled: true, quotaMinutes, minutesUsed, walletBalancePaise, overageRatePaise });
  assert.equal(preB.allowed, true);
  assert.equal(preB.reason, "WALLET_OVERAGE");

  const pulseB = computePulseMinutes(45);
  minutesUsed += pulseB;
  walletBalancePaise -= pulseB * overageRatePaise;
  assert.equal(walletBalancePaise, 0); // ₹0.00 left

  // Call C: Quota & wallet both exhausted -> auto-stop calling
  const preC = evaluateVoiceAllowance({ aiVoiceEnabled: true, quotaMinutes, minutesUsed, walletBalancePaise, overageRatePaise });
  assert.equal(preC.allowed, false);
  assert.equal(preC.reason, "QUOTA_AND_WALLET_EXHAUSTED");
});

test("Clinic CRM / Free plans block AI voice cleanly", () => {
  const res = evaluateVoiceAllowance({
    aiVoiceEnabled: false,
    quotaMinutes: 0,
    minutesUsed: 0,
    walletBalancePaise: 100000,
    overageRatePaise: 0,
  });
  assert.equal(res.allowed, false);
  assert.equal(res.reason, "PLAN_VOICE_DISABLED");
});

test("Real evaluateVoiceAllowance + getPaygSlabRatePaise enforce strict 250-min cutoff & progressive slabs", async () => {
  const { evaluateVoiceAllowance: realEval, getPaygSlabRatePaise } = await import("../lib/billing/voice-quota.ts");

  const at249 = realEval({
    aiVoiceEnabled: true,
    quotaMinutes: 250,
    minutesUsed: 249,
    walletBalancePaise: 0,
    overageRatePaise: 600,
  });
  assert.equal(at249.allowed, true);
  assert.equal(at249.remainingIncludedMinutes, 1);
  assert.equal(at249.maxAllowedCallSeconds, 60);

  const at250 = realEval({
    aiVoiceEnabled: true,
    quotaMinutes: 250,
    minutesUsed: 250,
    walletBalancePaise: 0,
    overageRatePaise: 600,
  });
  assert.equal(at250.allowed, false);
  assert.equal(at250.reason, "QUOTA_AND_WALLET_EXHAUSTED");
  assert.equal(at250.maxAllowedCallSeconds, 0);

  assert.equal(getPaygSlabRatePaise(0), 650);
  assert.equal(getPaygSlabRatePaise(249), 650);
  assert.equal(getPaygSlabRatePaise(250), 599);
  assert.equal(getPaygSlabRatePaise(500), 549);
});
