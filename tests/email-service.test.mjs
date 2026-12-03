import test from "node:test";
import assert from "node:assert/strict";

import {
  escapeHtml,
  getVerticalEmailCopy,
  renderBookingConfirmationEmail,
  renderBookingReminderEmail,
  renderBookingStatusEmail,
  renderPaymentReceiptEmail,
  renderLowWalletAlertEmail,
  sendEmail,
} from "../lib/email/index.ts";

test("vertical branding adapts across healthcare, retail, and hospitality", () => {
  const hc = getVerticalEmailCopy("healthcare");
  assert.equal(hc.bookingLabel, "Appointment");
  assert.equal(hc.venueLabel, "Clinic");

  const retail = getVerticalEmailCopy("retail");
  assert.equal(retail.bookingLabel, "Order / Visit");
  assert.equal(retail.venueLabel, "Store");

  const hosp = getVerticalEmailCopy("hospitality");
  assert.equal(hosp.bookingLabel, "Reservation");
  assert.equal(hosp.venueLabel, "Property");
});

test("templates escape untrusted HTML to prevent XSS injection", () => {
  const rendered = renderBookingConfirmationEmail({
    vertical: "healthcare",
    orgName: "Neoclinic <script>alert(1)</script>",
    customerName: '<img src=x onerror="alert(2)">',
    providerName: "Dr. Khurshid Alam",
    dateTimeLabel: "4 Dec 2026, 10:30 AM",
    bookingReference: "OR-123456",
  });

  assert.equal(rendered.html.includes("<script>"), false);
  assert.equal(rendered.html.includes("&lt;script&gt;"), true);
  assert.equal(rendered.html.includes("&lt;img src=x"), true);
  assert.equal(rendered.subject.includes("Appointment"), true);
});

test("reminder, status, payment receipt, and low-wallet templates render expected content", () => {
  const rem = renderBookingReminderEmail({
    vertical: "hospitality",
    orgName: "Taj Bengal",
    customerName: "Aarav",
    providerName: "Concierge",
    dateTimeLabel: "5 Dec, 8:00 PM",
    windowLabel: "In 2 Hours",
    manageUrl: "https://omnirelay.in/manage",
  });
  assert.match(rem.subject, /Reservation/);
  assert.match(rem.html, /In 2 Hours/);

  const cancelled = renderBookingStatusEmail({
    vertical: "retail",
    orgName: "Apollo Store",
    customerName: "Riya",
    dateTimeLabel: "6 Dec, 3:00 PM",
    action: "cancelled",
    reason: "Customer requested",
  });
  assert.match(cancelled.subject, /Cancelled: Order \/ Visit/);
  assert.match(cancelled.html, /Customer requested/);

  const receipt = renderPaymentReceiptEmail({
    orgName: "Neoclinic",
    customerName: "Suman",
    amountInr: 800,
    paymentId: "pay_test_123",
    bookingReference: "OR-999111",
  });
  assert.match(receipt.subject, /INR 800\.00/);
  assert.match(receipt.html, /pay_test_123/);

  const alert = renderLowWalletAlertEmail({
    orgName: "Neoclinic",
    alertType: "critical",
    balanceInr: 42.5,
    billingUrl: "https://omnirelay.in/app/billing",
  });
  assert.match(alert.subject, /CRITICAL/);
  assert.match(alert.html, /INR 42\.50/);
});

test("sendEmail simulates cleanly when RESEND_API_KEY is absent", async () => {
  const res = await sendEmail(
    {
      to: "patient@example.com",
      subject: "Test",
      html: "<p>Hello</p>",
    },
    { apiKey: "" }
  );
  assert.equal(res.success, true);
  assert.equal(res.simulated, true);
});

test("sendEmail retries once on 5xx and succeeds with tags and utf8 attachments", async () => {
  let calls = 0;
  let capturedBody = null;
  const fakeFetch = async (_url, init) => {
    calls += 1;
    capturedBody = JSON.parse(init.body);
    if (calls === 1) {
      return new Response("upstream error", { status: 503 });
    }
    return new Response(JSON.stringify({ id: "re_msg_001" }), { status: 200 });
  };

  const res = await sendEmail(
    {
      to: "patient@example.com",
      subject: "Confirmed",
      html: "<p>Booked</p>",
      vertical: "retail",
      templateId: "booking_confirmation",
      organizationId: "org_1",
      attachments: [{ filename: "invite.ics", content: "BEGIN:VCALENDAR", encoding: "utf8" }],
    },
    { apiKey: "re_test_key", fetchImpl: fakeFetch, retryDelayMs: 1 }
  );

  assert.equal(calls, 2);
  assert.equal(res.success, true);
  assert.equal(res.messageId, "re_msg_001");
  assert.equal(capturedBody.attachments[0].filename, "invite.ics");
  assert.equal(
    Buffer.from(capturedBody.attachments[0].content, "base64").toString("utf8"),
    "BEGIN:VCALENDAR"
  );
  assert.deepEqual(capturedBody.tags, [
    { name: "vertical", value: "retail" },
    { name: "template", value: "booking_confirmation" },
    { name: "org_id", value: "org_1" },
  ]);
});

test("escapeHtml handles nullish and numeric inputs safely", () => {
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(42), "42");
});
