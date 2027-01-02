import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  classifyCopilotIntentPack,
  computeLeaveWorkflowStepPlan,
  computeNextCareWindowOpenIso,
  evaluateVoiceStepEligibility,
  isMissingRelationOrRpcError,
  shouldAdvanceStepStatus,
  summarizeWorkflowRun,
} from "@/lib/copilot/workflow-engine";

test("D5: computeNextCareWindowOpenIso defers 21:10 IST and 06:30 IST to 08:00 IST (02:30 UTC)", () => {
  // 21:10 IST on 2027-01-02 = 15:40 UTC -> next day 08:00 IST = 2027-01-03T02:30:00.000Z
  const night = computeNextCareWindowOpenIso(new Date("2027-01-02T15:40:00.000Z"));
  assert.equal(night, "2027-01-03T02:30:00.000Z");

  // 06:30 IST on 2027-01-03 = 01:00 UTC -> same day 08:00 IST = 2027-01-03T02:30:00.000Z
  const early = computeNextCareWindowOpenIso(new Date("2027-01-03T01:00:00.000Z"));
  assert.equal(early, "2027-01-03T02:30:00.000Z");

  // 10:00 IST on 2027-01-03 = 04:30 UTC -> stays now
  const open = new Date("2027-01-03T04:30:00.000Z");
  assert.equal(computeNextCareWindowOpenIso(open), open.toISOString());
});

test("D5 + D6: 10-patient night-time Leave plan sends WA now, defers Voice to 08:00 IST, blocks auto-refunds, and preserves siblings", () => {
  const visits = [
    // v1..v4: WA + Voice (prepaid: v1..v3)
    { appointmentId: "a1", patientId: "p1", isPrepaid: true, waEligible: true, voiceEligible: true },
    { appointmentId: "a2", patientId: "p2", isPrepaid: true, waEligible: true, voiceEligible: true },
    { appointmentId: "a3", patientId: "p3", isPrepaid: true, waEligible: true, voiceEligible: true },
    { appointmentId: "a4", patientId: "p4", isPrepaid: false, waEligible: true, voiceEligible: true },
    // v5..v8: WA only
    { appointmentId: "a5", patientId: "p5", isPrepaid: false, waEligible: true, voiceEligible: false },
    { appointmentId: "a6", patientId: "p6", isPrepaid: false, waEligible: true, voiceEligible: false },
    { appointmentId: "a7", patientId: "p7", isPrepaid: false, waEligible: true, voiceEligible: false },
    { appointmentId: "a8", patientId: "p8", isPrepaid: false, waEligible: true, voiceEligible: false },
    // v9: Voice only
    { appointmentId: "a9", patientId: "p9", isPrepaid: false, waEligible: false, voiceEligible: true },
    // v10: Neither -> desk task
    { appointmentId: "a10", patientId: "p10", isPrepaid: false, waEligible: false, voiceEligible: false },
  ];

  const plan = computeLeaveWorkflowStepPlan({
    runId: "run-123",
    now: new Date("2027-01-02T15:40:00.000Z"), // 21:10 IST
    channelChoice: "whatsapp_voice",
    refundsAllowed: true, // even if caller asks, policy D6 forces false
    visits,
  });

  assert.equal(plan.refundsAllowedInLeaveFlow, false);
  assert.equal(plan.callingWindowOpenNow, false);
  assert.equal(plan.counts.totalVisits, 10);
  assert.equal(plan.counts.waNow, 8);
  assert.equal(plan.counts.voiceNow, 0);
  assert.equal(plan.counts.voiceDeferred0800Ist, 5);
  assert.equal(plan.counts.deskTasks, 1);
  assert.equal(plan.counts.prepaidRescheduleFirst, 3);

  const keys = new Set(plan.steps.map((s) => s.idempotencyKey));
  assert.equal(keys.size, plan.steps.length); // every step has unique idempotency key

  const voiceSteps = plan.steps.filter((s) => s.stepType === "voice_call");
  assert.ok(voiceSteps.every((s) => s.deferredForQuietHours && s.scheduledForIso === "2027-01-03T02:30:00.000Z"));
  const prepaidSteps = plan.steps.filter((s) => s.isPrepaid);
  assert.ok(prepaidSteps.every((s) => /free reschedule first/i.test(s.policyNote)));
});

test("08:00 IST Voice recheck skips rebooked/withdrawn, holds low wallet/kill-switch/budget, and monotonic status guards late webhooks", () => {
  const openNow = new Date("2027-01-03T02:35:00.000Z"); // 08:05 IST

  assert.deepEqual(
    evaluateVoiceStepEligibility({
      now: openNow,
      appointmentStatus: "confirmed",
      careConsent: true,
      voiceOptedOut: false,
      outboundVoiceEnabled: true,
      walletBalanceInr: 500,
      budgetAvailable: true,
    }),
    { action: "skip", status: "skipped", reason: "already_rebooked" }
  );

  assert.deepEqual(
    evaluateVoiceStepEligibility({
      now: openNow,
      appointmentStatus: "rescheduling_required",
      careConsent: false,
      voiceOptedOut: false,
      outboundVoiceEnabled: true,
      walletBalanceInr: 500,
      budgetAvailable: true,
    }),
    { action: "skip", status: "skipped", reason: "consent_withdrawn" }
  );

  const lowBal = evaluateVoiceStepEligibility({
    now: openNow,
    appointmentStatus: "rescheduling_required",
    careConsent: true,
    voiceOptedOut: false,
    outboundVoiceEnabled: true,
    walletBalanceInr: 0,
    budgetAvailable: true,
  });
  assert.equal(lowBal.action, "hold");
  assert.equal(lowBal.action === "hold" ? lowBal.status : "", "held_low_balance");

  const killSwitch = evaluateVoiceStepEligibility({
    now: openNow,
    appointmentStatus: "rescheduling_required",
    careConsent: true,
    voiceOptedOut: false,
    outboundVoiceEnabled: false,
    walletBalanceInr: 500,
    budgetAvailable: true,
  });
  assert.equal(killSwitch.action, "hold");
  assert.equal(killSwitch.action === "hold" ? killSwitch.status : "", "paused_by_kill_switch");

  assert.equal(
    evaluateVoiceStepEligibility({
      now: openNow,
      appointmentStatus: "rescheduling_required",
      careConsent: true,
      voiceOptedOut: false,
      outboundVoiceEnabled: true,
      walletBalanceInr: 500,
      budgetAvailable: true,
    }).action,
    "proceed"
  );

  // Monotonic webhook ordering
  assert.equal(shouldAdvanceStepStatus("read", "delivered"), false);
  assert.equal(shouldAdvanceStepStatus("delivered", "read"), true);
  assert.equal(shouldAdvanceStepStatus("accepted", "accepted"), false);

  // Fail-closed checks: null appointment, no_show, null wallet, NaN wallet
  assert.deepEqual(
    evaluateVoiceStepEligibility({
      now: openNow,
      appointmentStatus: null,
      careConsent: true,
      voiceOptedOut: false,
      outboundVoiceEnabled: true,
      walletBalanceInr: 500,
      budgetAvailable: true,
    }),
    { action: "skip", status: "skipped", reason: "appointment_not_found" }
  );
  assert.deepEqual(
    evaluateVoiceStepEligibility({
      now: openNow,
      appointmentStatus: "no_show",
      careConsent: true,
      voiceOptedOut: false,
      outboundVoiceEnabled: true,
      walletBalanceInr: 500,
      budgetAvailable: true,
    }),
    { action: "skip", status: "skipped", reason: "appointment_cancelled" }
  );
  const nullWallet = evaluateVoiceStepEligibility({
    now: openNow,
    appointmentStatus: "rescheduling_required",
    careConsent: true,
    voiceOptedOut: false,
    outboundVoiceEnabled: true,
    walletBalanceInr: null,
    budgetAvailable: true,
  });
  assert.equal(nullWallet.action === "hold" ? nullWallet.status : "", "held_low_balance");
  const nanWallet = evaluateVoiceStepEligibility({
    now: openNow,
    appointmentStatus: "rescheduling_required",
    careConsent: true,
    voiceOptedOut: false,
    outboundVoiceEnabled: true,
    walletBalanceInr: Number.NaN,
    budgetAvailable: true,
  });
  assert.equal(nanWallet.action === "hold" ? nanWallet.status : "", "held_low_balance");
});

test("summarizeWorkflowRun tracks explicit baseline coverage, missing relation helper, and D10 intent router", () => {
  const summary = summarizeWorkflowRun(
    4,
    [
      { step_type: "whatsapp_notice", appointment_id: "a1", status: "delivered" },
      { step_type: "voice_call", appointment_id: "a1", status: "skipped" },
      { step_type: "whatsapp_notice", appointment_id: "a2", status: "failed" },
      { step_type: "voice_call", appointment_id: "a2", status: "held_low_balance" },
      { step_type: "desk_task", appointment_id: "a3", status: "pending" },
    ]
  );
  assert.equal(summary.coveragePct, 75); // 3 of 4 accounted (not tautological 100%)
  assert.equal(summary.waDeliveredOrRead, 1);
  assert.equal(summary.waFailed, 1);
  assert.equal(summary.skipped, 1);
  assert.equal(summary.heldLowBalance, 1);
  assert.equal(summary.deskTasks, 1);
  assert.equal(summarizeWorkflowRun(null, []).coveragePct, null);

  assert.equal(isMissingRelationOrRpcError({ code: "42P01" }), true);
  assert.equal(isMissingRelationOrRpcError({ code: "PGRST205" }), true);
  assert.equal(isMissingRelationOrRpcError({ code: "PGRST202" }), true);
  assert.equal(isMissingRelationOrRpcError({ code: "23505", message: "duplicate key" }), false);

  assert.equal(classifyCopilotIntentPack("Broadcast this brochure to all patients"), "outreach_broadcast");
  assert.equal(classifyCopilotIntentPack("Launch a Maya voice call campaign"), "outreach_broadcast");
  assert.equal(classifyCopilotIntentPack("Show my monthly revenue report and wallet"), "analytics_billing");
  assert.equal(classifyCopilotIntentPack("Pause WhatsApp kill switch"), "admin_governance");
  assert.equal(classifyCopilotIntentPack("Check pending vaccine follow-ups"), "care_clinical_ops");
  assert.equal(classifyCopilotIntentPack("Dr. Alam is sick tomorrow"), "front_desk");
});

test("Expand-only Slice 3 SQL migration leaves existing tables untouched and hardens all 5 tables + 4 RPCs", () => {
  const sqlPath = path.join(
    process.cwd(),
    "supabase/migrations/20270102120000_copilot_slice3_workflow_engine.sql"
  );
  const sql = fs.readFileSync(sqlPath, "utf8");
  const sqlCodeOnly = sql
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith("--"))
    .join("\n");

  // Strictly expand-only: only ENABLE ROW LEVEL SECURITY on our 5 new tables
  const nonRlsAlter = sqlCodeOnly.match(/\bALTER\s+TABLE\s+[^\n;]+/gi) ?? [];
  assert.equal(nonRlsAlter.length, 5);
  assert.ok(nonRlsAlter.every((stmt) => /ENABLE ROW LEVEL SECURITY$/i.test(stmt.trim())));
  assert.ok(nonRlsAlter.every((stmt) => /public\.copilot_/i.test(stmt)));
  assert.equal(/\bDROP\s+TABLE\b/i.test(sqlCodeOnly), false);
  assert.equal(/\bTRUNCATE\b/i.test(sqlCodeOnly), false);

  // All 4 RPCs use SECURITY DEFINER + SET search_path = '' + service_role only
  const secDefCount = (sqlCodeOnly.match(/SECURITY DEFINER/g) ?? []).length;
  const searchPathCount = (sqlCodeOnly.match(/SET search_path = ''/g) ?? []).length;
  assert.equal(secDefCount, 4);
  assert.equal(searchPathCount, 4);

  // Uses real network_doctors table (never nonexistent doctor_profiles)
  assert.equal(/\bdoctor_profiles\b/i.test(sqlCodeOnly), false);
  assert.match(sqlCodeOnly, /public\.network_doctors/i);

  // Least-privilege revokes cover public, anon on all 5 tables
  assert.equal((sqlCodeOnly.match(/REVOKE ALL ON TABLE public\.copilot_/gi) ?? []).length, 5);
  assert.match(sqlCodeOnly, /FOREIGN KEY \(run_id, organization_id\)/i);
  assert.match(sqlCodeOnly, /held_quiet_hours/i);
  assert.match(sqlCodeOnly, /PARTITION BY s\.organization_id/i);
  assert.match(sqlCodeOnly, /role_scope = 'owner' AND public\.is_organization_member/i);
  assert.match(sqlCodeOnly, /allowed_min_role = 'member'/i);

  // Memory RLS enforces expires_at > now() directly in Postgres and blocks protocol-relative hrefs
  assert.match(sqlCodeOnly, /expires_at\s*>\s*now\(\)/i);
  assert.match(sqlCodeOnly, /source_href\s+NOT\s+LIKE\s+'\/\/%'/i);
  assert.match(sqlCodeOnly, /FOR UPDATE OF s SKIP LOCKED/i);
  const claimableBlock = sqlCodeOnly.match(/claimable\s+AS\s*\([\s\S]*?FOR UPDATE OF s SKIP LOCKED/i)?.[0] ?? "";
  assert.match(claimableBlock, /s\.status\s+IN\s*\('pending',\s*'held_quiet_hours'\)/i);
  assert.match(claimableBlock, /s\.attempts\s*<\s*s\.max_attempts/i);
  assert.match(sqlCodeOnly, /NOTIFY pgrst, 'reload schema'/i);
});
