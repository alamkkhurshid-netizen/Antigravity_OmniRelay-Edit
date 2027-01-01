import assert from "node:assert/strict";
import test from "node:test";
import {
  formatClinicDateTimeIST,
  formatIndianPhoneDisplay,
  formatStatusLabel,
} from "@/lib/ui/format";

test("formatStatusLabel maps raw DB enums cleanly without snake_case leaks", () => {
  assert.equal(formatStatusLabel("not_required"), "No Payment Required");
  assert.equal(formatStatusLabel("pay_at_clinic"), "Pay at Clinic");
  assert.equal(formatStatusLabel("in_consultation"), "In Consultation");
  assert.equal(formatStatusLabel("no_show"), "No-Show");
  assert.equal(formatStatusLabel("rescheduling_required"), "Reschedule Required");
  assert.equal(formatStatusLabel("payment_pending"), "Payment Pending");
  assert.equal(formatStatusLabel("whatsapp_concierge"), "WhatsApp Concierge");
  assert.equal(formatStatusLabel("custom_new_state"), "Custom New State");
  assert.equal(formatStatusLabel(null), "—");
  assert.equal(formatStatusLabel("null"), "—");
  assert.equal(formatStatusLabel("undefined"), "—");
  assert.equal(formatStatusLabel(""), "—");
});

test("formatIndianPhoneDisplay formats Indian numbers with +91 grouping", () => {
  assert.equal(formatIndianPhoneDisplay("9681582626"), "+91 96815 82626");
  assert.equal(formatIndianPhoneDisplay("+919681582626"), "+91 96815 82626");
  assert.equal(formatIndianPhoneDisplay("919681582626"), "+91 96815 82626");
  assert.equal(formatIndianPhoneDisplay("+91 96815-82626"), "+91 96815 82626");
  assert.equal(formatIndianPhoneDisplay(null), "—");
  assert.equal(formatIndianPhoneDisplay(""), "—");
});

test("formatClinicDateTimeIST renders consistent Asia/Kolkata date & time", () => {
  const formatted = formatClinicDateTimeIST("2027-01-01T10:49:00Z");
  assert.match(formatted, /01 Jan 2027/i);
  assert.match(formatted, /04:19/i);
  assert.equal(formatClinicDateTimeIST(null), "—");
  assert.equal(formatClinicDateTimeIST("invalid-date"), "—");
});
