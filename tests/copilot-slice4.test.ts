import assert from "node:assert/strict";
import test from "node:test";
import {
  allowedMemoryMinRolesForCaller,
  normalizeMemorySearchQuery,
  resolvePreferenceRoleScope,
  sanitizeMemoryHref,
} from "@/lib/copilot/memory-helpers";
import {
  buildExperienceAnalytics,
  buildMonthlyReportMetrics,
  generateMonthlyEmailSummary,
  generateMonthlyReportHtml,
} from "@/lib/reports/monthly-summary";

test("sanitizeMemoryHref allows clean /app paths and blocks traversal, encoded slashes, and injection", () => {
  assert.equal(sanitizeMemoryHref("/app"), "/app");
  assert.equal(sanitizeMemoryHref("/app/conversations?id=abc"), "/app/conversations?id=abc");
  assert.equal(sanitizeMemoryHref("/app/appointments/123"), "/app/appointments/123");
  assert.equal(sanitizeMemoryHref("//evil.com/app"), "/app");
  assert.equal(sanitizeMemoryHref("/\\evil.com"), "/app");
  assert.equal(sanitizeMemoryHref("/application"), "/app");
  assert.equal(sanitizeMemoryHref("/app/../login"), "/app");
  assert.equal(sanitizeMemoryHref("/app/%2e%2e/login"), "/app");
  assert.equal(sanitizeMemoryHref("/app/%2f/evil.com"), "/app");
  assert.equal(sanitizeMemoryHref("/app/%5c/evil.com"), "/app");
  assert.equal(sanitizeMemoryHref("https://evil.com/app"), "/app");
  assert.equal(sanitizeMemoryHref("javascript:alert(1)"), "/app");
  assert.equal(sanitizeMemoryHref("/app\r\nSet-Cookie:x"), "/app");
  assert.equal(sanitizeMemoryHref(`/app/${"a".repeat(250)}`), "/app");
  assert.equal(sanitizeMemoryHref(null), "/app");
});

test("memory role scoping and preference role_scope resolution enforce strict RBAC", () => {
  assert.equal(resolvePreferenceRoleScope("owner", false), "owner");
  assert.equal(resolvePreferenceRoleScope("admin", false), "admin");
  assert.equal(resolvePreferenceRoleScope("member", false), "member");
  assert.equal(resolvePreferenceRoleScope("owner", true), "visiting_doctor");
  assert.equal(resolvePreferenceRoleScope(null, true), "visiting_doctor");

  assert.deepEqual(allowedMemoryMinRolesForCaller("owner", false), ["member", "admin", "owner"]);
  assert.deepEqual(allowedMemoryMinRolesForCaller("admin", false), ["member", "admin"]);
  assert.deepEqual(allowedMemoryMinRolesForCaller("member", false), ["member"]);
  assert.deepEqual(allowedMemoryMinRolesForCaller("owner", true), ["member"]);

  assert.equal(normalizeMemorySearchQuery("  Dr. ALAM  "), "dr. alam");
  assert.equal(normalizeMemorySearchQuery("a".repeat(200)).length, 80);
});

test("executive reports label weekly vs monthly accurately, strip CR/LF in subject, and omit raw patient action_note", () => {
  const analytics = buildExperienceAnalytics([
    {
      doctor_name: "Dr. Alam",
      sentiment: "negative",
      rating: 2,
      category_tags: ["wait_time"],
      channel: "whatsapp",
      action_note: "Patient Ramesh 9876543210 complained about fever",
    },
  ]);

  assert.equal(
    analytics.doctorScorecards[0]?.topPraiseOrIssue.includes("Ramesh"),
    false
  );
  assert.equal(
    analytics.keyPatientObservations.some((line) => line.includes("9876543210")),
    false
  );

  const metrics = buildMonthlyReportMetrics({
    month: "Week of 28 Dec 2026\r\nInjected",
    organizationId: "org-1",
    organizationName: "Apex Clinic\r\nBcc:evil@example.com",
    booked: 12,
    completed: 10,
    noShow: 0,
    cancelled: 0,
    remindersDispatched: 20,
    remindersDelivered: 19,
    remindersRead: 15,
    avgWaitMinutes: 12,
    grossRevenuePaise: 800000,
    onlineRevenuePaise: 500000,
    patientFeedbackRows: [
      {
        doctor_name: "Dr. Alam",
        sentiment: "negative",
        rating: 2,
        category_tags: ["wait_time"],
        channel: "whatsapp",
        action_note: "Patient Ramesh 9876543210 complained about fever",
      },
    ],
  });

  const weeklyHtml = generateMonthlyReportHtml(metrics, "weekly");
  assert.match(weeklyHtml, /Synthycon Weekly Executive/);
  assert.equal(weeklyHtml.includes("Ramesh"), false);

  const weeklyEmail = generateMonthlyEmailSummary(metrics, "weekly");
  assert.match(weeklyEmail.subject, /^Synthycon Weekly Executive Report:/);
  assert.equal(/[\r\n]/.test(weeklyEmail.subject), false);
  assert.match(weeklyEmail.html, /Priorities for Next Week/);
});
