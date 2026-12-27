import test from "node:test";
import assert from "node:assert/strict";
import { buildMonthlyReportMetrics } from "../lib/reports/monthly-summary.ts";
import { generateMonthlyReportHtml } from "../lib/reports/monthly-summary.ts";

test("Monthly Executive Report aggregates 150-patient split into doctor scorecards and operational observations", () => {
  const feedbackRows = [];
  for (let i = 0; i < 75; i++) {
    feedbackRows.push({
      doctor_name: i % 2 === 0 ? "Dr. Ananya Sen" : "Dr. Rahul Bose",
      sentiment: "positive",
      rating: 5,
      category_tags: ["doctor_care"],
      channel: i % 3 === 0 ? "whatsapp" : "voice",
      action_note: "Doctor explained medicines very clearly",
      google_review_sent: true,
      review_link_clicked_at: i < 30 ? "2026-12-20T10:00:00Z" : null,
    });
  }
  for (let i = 0; i < 75; i++) {
    feedbackRows.push({
      doctor_name: i < 50 ? "Dr. Ananya Sen" : "Dr. Vikram Roy",
      sentiment: "negative",
      rating: 2,
      category_tags: i < 50 ? ["wait_time", "staff_behavior"] : ["billing_clarity"],
      channel: i % 2 === 0 ? "voice" : "whatsapp",
      action_note: i < 50 ? "Waited 45 mins at reception desk" : "Billing counter took too long",
      google_review_sent: false,
      review_link_clicked_at: null,
    });
  }

  const metrics = buildMonthlyReportMetrics({
    organizationId: "org-1",
    organizationName: "Synthycon Clinic",
    month: "December 2026",
    booked: 165,
    completed: 150,
    noShow: 10,
    cancelled: 5,
    remindersDispatched: 400,
    remindersDelivered: 392,
    remindersRead: 350,
    avgWaitMinutes: 28,
    grossRevenuePaise: 12000000,
    onlineRevenuePaise: 7000000,
    patientFeedbackRows: feedbackRows,
  });

  assert.equal(metrics.experienceAnalytics?.totalTouched, 150);
  assert.equal(metrics.experienceAnalytics?.positivePct, 50);
  assert.equal(metrics.experienceAnalytics?.negativePct, 50);
  assert.equal(metrics.experienceAnalytics?.googleReviewsSent, 75);
  assert.equal(metrics.experienceAnalytics?.googleReviewsClicked, 30);
  assert.ok((metrics.experienceAnalytics?.doctorScorecards?.length ?? 0) >= 3);
  assert.ok(metrics.experienceAnalytics?.topCategoryIssues.some((c) => c.tag === "wait_time" && c.count === 50));

  const html = generateMonthlyReportHtml(metrics);
  assert.match(html, /Patient Experience &amp; Doctor Observations/);
  assert.match(html, /Dr\. Ananya Sen/);
  assert.match(html, /50% positive/);
});
