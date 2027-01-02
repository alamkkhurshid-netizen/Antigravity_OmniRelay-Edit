import assert from "node:assert/strict";
import test from "node:test";
import { computeMorningSnapshot } from "@/lib/copilot/morning-snapshot";

test("computeMorningSnapshot separates online paid, pay-at-clinic expected, collected, pending, and refunded", () => {
  const now = new Date("2027-01-02T03:30:00.000Z"); // 09:00 IST on 2027-01-02
  const snap = computeMorningSnapshot({
    now,
    isAdminOrOwner: true,
    walletBalancePaise: 32000, // ₹320
    walletThresholdPaise: 50000, // ₹500
    whatsappStatus: "connected",
    pendingApprovalsCount: 2,
    operationalEvents: [
      { id: "1", event_source: "whatsapp_delivery", error_code: "131026", severity: "warning", safe_message: "WhatsApp could not deliver" },
      { id: "2", event_source: "whatsapp_delivery", error_code: "131026", severity: "warning", safe_message: "WhatsApp could not deliver" },
      { id: "3", event_source: "whatsapp_delivery", error_code: "131026", severity: "warning", safe_message: "WhatsApp could not deliver" },
    ],
    appointments: [
      {
        id: "a1",
        status: "confirmed",
        payment_status: "paid",
        starts_at: "2027-01-02T04:00:00.000Z",
        resource: { name: "Dr. Alam" },
        service: { price_paise: 80000 },
        payment: { payment_mode: "full_online", amount_paise: 80000, status: "paid" },
      },
      {
        id: "a2",
        status: "completed",
        payment_status: "unpaid",
        starts_at: "2027-01-02T04:30:00.000Z",
        resource: { name: "Dr. Alam" },
        service: { price_paise: 50000 },
        payment: { payment_mode: "pay_at_clinic", amount_paise: 60000, status: "pending" },
      },
      {
        id: "a3",
        status: "confirmed",
        payment_status: "unpaid",
        starts_at: "2027-01-02T05:00:00.000Z",
        resource: { name: "Dr. Alam" },
        service: { price_paise: 50000 },
        payment: null,
      },
      {
        id: "a4",
        status: "confirmed",
        payment_status: "refunded",
        starts_at: "2027-01-02T05:30:00.000Z",
        resource: { name: "Dr. Alam" },
        service: { price_paise: 70000 },
        payment: { payment_mode: "full_online", amount_paise: 70000, status: "refunded" },
      },
      {
        id: "a5",
        status: "cancelled",
        payment_status: "unpaid",
        starts_at: "2027-01-02T06:00:00.000Z",
        resource: { name: "Dr. Alam" },
        service: { price_paise: 50000 },
      },
      {
        id: "a6",
        status: "no_show",
        payment_status: "unpaid",
        starts_at: "2027-01-02T06:30:00.000Z",
        resource: { name: "Dr. Alam" },
        service: { price_paise: 90000 },
      },
    ],
  });

  assert.equal(snap.dateIst, "2027-01-02");
  assert.equal(snap.greetingPrefix, "Good morning");
  assert.equal(snap.totals.booked, 4); // cancelled & no_show excluded
  assert.equal(snap.totals.onlinePaidCount, 1);
  assert.equal(snap.totals.onlinePaidInr, 800);
  assert.equal(snap.totals.payAtClinicCount, 2);
  assert.equal(snap.totals.payAtClinicExpectedInr, 1100); // uses feeInr (600 + 500)
  assert.equal(snap.totals.collectedInClinicInr, 600);
  assert.equal(snap.totals.pendingInr, 500);
  assert.equal(snap.totals.refundedInr, 700);
  assert.equal(snap.totals.estimatedTotalInr, 1900);

  // Attention items: wallet_low + wa_not_live + 1 grouped 131026 row (count=3) + urgent_approvals
  const walletItem = snap.attentionItems.find((i) => i.kind === "wallet_low");
  assert.ok(walletItem);
  assert.equal(walletItem.href, "/app/billing?action=topup&amount=1000&source=copilot");

  const opsItem = snap.attentionItems.find((i) => i.kind === "ops_error");
  assert.ok(opsItem);
  assert.equal(opsItem.count, 3);
  assert.equal(opsItem.errorCode, "131026");
});

test("computeMorningSnapshot hides revenue, wallet, whatsappStatus, and ops alerts from member role and preserves partialErrors", () => {
  const snap = computeMorningSnapshot({
    now: new Date("2027-01-02T09:00:00.000Z"), // 14:30 IST
    isAdminOrOwner: false,
    walletBalancePaise: 0,
    walletThresholdPaise: 50000,
    whatsappStatus: "connected",
    pendingApprovalsCount: 1,
    operationalEvents: [
      { id: "1", event_source: "whatsapp_delivery", error_code: "131026", severity: "warning", safe_message: "Failed" },
    ],
    appointments: [
      {
        id: "m1",
        status: "confirmed",
        payment_status: "paid",
        starts_at: "2027-01-02T09:30:00.000Z",
        resource: { name: "Dr. Alam" },
        service: { price_paise: 80000 },
        payment: { payment_mode: "full_online", amount_paise: 80000, status: "paid" },
      },
      {
        id: "m2",
        status: "completed",
        payment_status: "unpaid",
        starts_at: "2027-01-02T10:00:00.000Z",
        resource: { name: "Dr. Alam" },
        service: { price_paise: 50000 },
        payment: null,
      },
    ],
    partialErrors: ["Could not load today's appointments."],
  });

  assert.equal(snap.greetingPrefix, "Good afternoon");
  assert.equal(snap.totals.booked, 2);
  assert.equal(snap.totals.onlinePaidCount, 1);
  assert.equal(snap.totals.payAtClinicCount, 1);
  assert.equal(snap.totals.onlinePaidInr, 0);
  assert.equal(snap.totals.payAtClinicExpectedInr, 0);
  assert.equal(snap.totals.collectedInClinicInr, 0);
  assert.equal(snap.totals.pendingInr, 0);
  assert.equal(snap.totals.refundedInr, 0);
  assert.equal(snap.totals.estimatedTotalInr, 0);
  assert.equal(snap.doctors[0]?.estimatedTotalInr, 0);
  assert.equal(snap.walletBalanceInr, null);
  assert.equal(snap.whatsappStatus, null);
  assert.equal(snap.attentionItems.some((i) => i.kind === "wallet_low"), false);
  assert.equal(snap.attentionItems.some((i) => i.kind === "ops_error"), false);
  assert.equal(snap.attentionItems.some((i) => i.kind === "whatsapp_not_live"), false);
  assert.equal(snap.partialErrors.length, 1);
});
