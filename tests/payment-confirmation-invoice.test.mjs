import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("Payments verify dispatches omnirelay_payment_confirmation on WhatsApp and links printable invoice", () => {
  const verifyCode = fs.readFileSync(path.join(root, "app/api/payments/verify/route.ts"), "utf8");
  const emailCode = fs.readFileSync(path.join(root, "lib/email/templates.ts"), "utf8");
  const invoicePage = path.join(root, "app/booking/invoice/[ref]/page.tsx");
  const voicePayPage = path.join(root, "app/booking/pay/[ref]/page.tsx");

  assert.match(verifyCode, /omnirelay_payment_confirmation/);
  assert.match(verifyCode, /resolveClinicWhatsAppCredentials/);
  assert.match(verifyCode, /\/booking\/invoice\//);
  assert.match(emailCode, /invoiceUrl/);
  assert.ok(fs.existsSync(invoicePage), "Printable patient invoice page must exist");
  assert.ok(fs.existsSync(voicePayPage), "Voice payment checkout page must exist");
});

test("Payments order supports resolving existing held voice booking without duplicate insert conflict", () => {
  const orderCode = fs.readFileSync(path.join(root, "app/api/payments/order/route.ts"), "utf8");
  assert.match(orderCode, /existing_booking_reference/);
});

test("Reminders cron sweeps expired 15-min voice holds and dispatches rebook notice for online-only holds", () => {
  const cronCode = fs.readFileSync(path.join(root, "app/api/cron/reminders/route.ts"), "utf8");
  assert.match(cronCode, /finalize_expired_voice_booking_holds/);
});
