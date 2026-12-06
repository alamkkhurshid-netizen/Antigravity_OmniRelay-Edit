import test from "node:test";
import assert from "node:assert/strict";

test("Task 2: 3-Stage Weekly Voice Audit Screener & Global Aggregator", async () => {
  const {
    screenClinicLogsDeterministically,
    evaluateClinicAuditHeuristically,
    aggregateGlobalProposals,
  } = await import("../lib/voice/audit-engine.ts");

  const sampleLogs = [
    {
      id: "c1",
      outcome: "caller_hung_up",
      duration_seconds: 11,
      latency_metrics: { avg_turn_ms: 2100 },
      transcript: [{ role: "user", content: "Do you do home blood collection on Sunday?" }],
    },
    {
      id: "c2",
      outcome: "caller_hung_up",
      duration_seconds: 9,
      latency_metrics: { avg_turn_ms: 1950 },
      transcript: [{ role: "user", content: "Home collection timing and charges?" }],
    },
    {
      id: "c3",
      outcome: "appointment_booked",
      duration_seconds: 95,
      latency_metrics: { avg_turn_ms: 820 },
      transcript: [{ role: "user", content: "Book Dr. Sen for 5 PM." }],
    },
  ];
  const sampleFeedback = [
    { rating: 2, sentiment: "negative", category_tags: ["wait_time"], action_note: "Slow greeting", escalation_status: "open" },
  ];

  const screened = screenClinicLogsDeterministically(sampleLogs, sampleFeedback);
  assert.equal(screened.totalCalls, 3);
  assert.equal(screened.flaggedLogs.length, 2);
  assert.ok(screened.shortHangupRate > 60);
  assert.ok(screened.avgLatencyMs > 1500);
  assert.ok(screened.qualityScore < 70);
  assert.equal(screened.riskTier, "red");

  const evalResult = evaluateClinicAuditHeuristically("City Diagnostic", screened);
  assert.ok(evalResult.suggestions.length >= 1);
  assert.ok(evalResult.unmetPatientIntents.some((u) => /home|collection|sunday|fasting/i.test(u.topic)));

  // Global aggregation requires >= 3 clinics affected & strips any raw patient names/phones
  const clinicResults = [1, 2, 3, 4].map((i) => ({
    organizationId: `org_${i}`,
    clinicName: `Clinic ${i}`,
    qualityScore: 68,
    riskTier: "amber",
    flaggedCount: 5,
    avgLatencyMs: 2100,
    shortHangupRate: 35,
    unmetIntents: ["Diagnostic test fasting & prep rules"],
    frictionTags: ["high_latency_turn", "short_hangup"],
  }));

  const globalProposals = aggregateGlobalProposals(clinicResults);
  assert.ok(globalProposals.length >= 1);
  assert.ok(globalProposals.some((p) => p.affectedClinicsCount >= 3));
  assert.ok(globalProposals.every((p) => !JSON.stringify(p).includes("+91")));
});
