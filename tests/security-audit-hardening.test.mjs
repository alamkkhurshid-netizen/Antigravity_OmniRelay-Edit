import test from "node:test";
import assert from "node:assert/strict";
import { renderInvoiceHtml, buildGstInvoiceData } from "../lib/billing/invoice.ts";
import { generateMonthlyReportHtml, buildMonthlyReportMetrics } from "../lib/reports/monthly-summary.ts";
import { generateDailyRosterCsv, generateRosterEmailHtml, buildDailyRosterData } from "../lib/daily-roster.ts";
import { signVaccineCertificate, verifyVaccineCertificateSignature } from "../lib/immunization/certificate.ts";

test("renderInvoiceHtml escapes XSS payloads in tenant name, address, GSTIN, and invoice number", () => {
  const inv = buildGstInvoiceData({
    invoiceNumber: 'INV-<script>alert(1)</script>',
    organizationId: "11111111-1111-1111-1111-111111111111",
    organizationName: 'Clinic <img src=x onerror="alert(2)">',
    amountPaise: 100000,
    razorpayPaymentId: 'pay_<svg onload=alert(3)>',
    customerGstin: '19ABCDE1234F1Z5"<script>',
    customerAddress: 'Street <b>1</b> <script>evil()</script>',
    issuedAt: "2026-12-24",
  });
  const html = renderInvoiceHtml(inv);
  assert.equal(html.includes("<script>alert(1)"), false);
  assert.equal(html.includes('<img src=x onerror="alert(2)">'), false);
  assert.equal(html.includes("<svg onload=alert(3)>"), false);
  assert.ok(html.includes("&lt;script&gt;"));
});

test("generateMonthlyReportHtml escapes month and organizationName payloads", () => {
  const metrics = buildMonthlyReportMetrics({
    organizationId: "11111111-1111-1111-1111-111111111111",
    organizationName: '<script>alert("xss")</script> Clinic',
    month: '2026-12"><img src=x onerror=alert(1)>',
    booked: 10,
    completed: 8,
    noShow: 1,
    cancelled: 1,
    remindersDispatched: 5,
    remindersDelivered: 5,
    remindersRead: 4,
    avgWaitMinutes: 12,
    grossRevenuePaise: 500000,
    onlineRevenuePaise: 200000,
  });
  const html = generateMonthlyReportHtml(metrics);
  assert.equal(html.includes('<script>alert("xss")</script>'), false);
  assert.equal(html.includes("<img src=x onerror=alert(1)>"), false);
  assert.ok(html.includes("&lt;script&gt;"));
});

test("generateDailyRosterCsv neutralizes CSV formula injection and generateRosterEmailHtml escapes names", () => {
  const roster = buildDailyRosterData({
    organizationName: 'Test <script>x</script>',
    date: "2026-12-24",
    appointments: [
      {
        id: "a1",
        customer_name: '=CMD("calc")',
        customer_phone: "+919876543210",
        starts_at: "2026-12-24T10:00:00+05:30",
        ends_at: "2026-12-24T10:30:00+05:30",
        status: "confirmed",
        notes: "+SUM(1,2)",
      },
    ],
  });
  const csv = generateDailyRosterCsv(roster);
  assert.ok(csv.includes("\"'=CMD"));
  assert.ok(csv.includes("\"'+SUM"));

  const email = generateRosterEmailHtml(roster);
  assert.equal(email.html.includes("<script>x</script>"), false);
});

test("vaccine certificate signature checks doseLabel and rejects tampered metadata", () => {
  const sig = signVaccineCertificate({
    certificateCode: "SYN-VAC-TEST1234",
    organizationId: "11111111-1111-1111-1111-111111111111",
    patientId: "22222222-2222-2222-2222-222222222222",
    vaccineName: "BCG",
    administeredDateIso: "2026-12-24T10:00:00.000Z",
    doseLabel: "Dose 1",
    batchLotNumber: "LOT-A1",
  });
  assert.equal(
    verifyVaccineCertificateSignature({
      certificateCode: "SYN-VAC-TEST1234",
      signature: sig,
      organizationId: "11111111-1111-1111-1111-111111111111",
      patientId: "22222222-2222-2222-2222-222222222222",
      vaccineName: "BCG",
      administeredDateIso: "2026-12-24T10:00:00.000Z",
      doseLabel: "Dose 1",
      batchLotNumber: "LOT-A1",
    }),
    true,
  );
  assert.equal(
    verifyVaccineCertificateSignature({
      certificateCode: "SYN-VAC-TEST1234",
      signature: sig,
      organizationId: "11111111-1111-1111-1111-111111111111",
      patientId: "22222222-2222-2222-2222-222222222222",
      vaccineName: "BCG",
      administeredDateIso: "2026-12-24T10:00:00.000Z",
      doseLabel: "Dose 2",
      batchLotNumber: "LOT-A1",
    }),
    false,
  );
});
