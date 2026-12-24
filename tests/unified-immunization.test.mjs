import test from "node:test";
import assert from "node:assert/strict";
import {
  computeEddFromLmp,
  generateMaternalSchedule,
  generatePediatricSchedule,
  shiftIsoDateByDays,
} from "../lib/immunization/schedules.ts";
import {
  generateCertificateCode,
  maskRecipientName,
  signVaccineCertificate,
  verifyVaccineCertificateSignature,
} from "../lib/immunization/certificate.ts";

test("generatePediatricSchedule calculates accurate IAP & UIP milestones from DOB", () => {
  const ref = new Date("2026-06-15T12:00:00Z");
  const iap = generatePediatricSchedule("2026-05-01", "iap", ref);
  const uip = generatePediatricSchedule("2026-05-01", "uip", ref);

  assert.ok(iap.length > uip.length, "IAP includes additional vaccines like Influenza, TCV, Varicella, HepA");
  const birthBcg = iap.find((m) => m.vaccine_name === "BCG");
  assert.equal(birthBcg?.due_date, "2026-05-01");
  assert.equal(birthBcg?.status, "overdue");

  const wk6Penta = iap.find((m) => m.age_label === "6 Weeks" && m.vaccine_name.includes("DTwP"));
  assert.equal(wk6Penta?.due_date, "2026-06-12");
  assert.equal(wk6Penta?.status, "overdue");

  const wk10 = iap.find((m) => m.age_label === "10 Weeks");
  assert.equal(wk10?.due_date, "2026-07-10");
  assert.equal(wk10?.status, "due");
});

test("signed QR vaccine certificates verify intact data and reject tampering", () => {
  const code = generateCertificateCode();
  assert.match(code, /^SYN-VAC-[A-F0-9]{10}$/);

  const sig = signVaccineCertificate({
    certificateCode: code,
    organizationId: "org-1",
    patientId: "pat-1",
    vaccineName: "MMR-1",
    administeredDateIso: "2026-12-24",
  });

  assert.equal(
    verifyVaccineCertificateSignature({
      certificateCode: code,
      signature: sig,
      organizationId: "org-1",
      patientId: "pat-1",
      vaccineName: "MMR-1",
      administeredDateIso: "2026-12-24",
    }),
    true
  );

  assert.equal(
    verifyVaccineCertificateSignature({
      certificateCode: code,
      signature: sig,
      organizationId: "org-1",
      patientId: "pat-1",
      vaccineName: "Yellow Fever",
      administeredDateIso: "2026-12-24",
    }),
    false
  );

  assert.equal(maskRecipientName("Aarav Sharma"), "Aarav S.");
});

import * as XLSX from "xlsx";
import { evaluateColdChainLot, parseCampRosterSpreadsheet } from "../lib/immunization/camps.ts";

test("evaluateColdChainLot flags expired, empty, <=30d expiring, and low-stock lots", () => {
  const ref = new Date("2026-12-24T00:00:00Z");
  assert.equal(evaluateColdChainLot({ expiry_date: "2026-12-20", doses_remaining: 5 }, ref).alertLevel, "expired");
  assert.equal(evaluateColdChainLot({ expiry_date: "2027-06-01", doses_remaining: 0 }, ref).alertLevel, "empty");
  assert.equal(evaluateColdChainLot({ expiry_date: "2027-01-10", doses_remaining: 20 }, ref).alertLevel, "expiring_soon");
  assert.equal(evaluateColdChainLot({ expiry_date: "2027-06-01", doses_remaining: 4 }, ref).alertLevel, "low_stock");
  assert.equal(evaluateColdChainLot({ expiry_date: "2027-06-01", doses_remaining: 25 }, ref).alertLevel, "ok");
});

test("parseCampRosterSpreadsheet deduplicates 10-digit phones cleanly", () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet([
    { Name: "Rohan Das", Phone: "9876543210", Age: 28 },
    { Name: "Rohan Duplicate", Phone: "+91 9876543210", Age: 28 },
    { Name: "Ananya Sen", Mobile: "9123456789", Age: 34 },
    { Name: "Invalid Row", Phone: "123" },
  ]);
  XLSX.utils.book_append_sheet(wb, ws, "Roster");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });

  const parsed = parseCampRosterSpreadsheet(buf);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].phone, "+919876543210");
  assert.equal(parsed[1].fullName, "Ananya Sen");
});

test("generateMaternalSchedule computes EDD and Td/Tdap milestones cleanly", () => {
  assert.equal(computeEddFromLmp("2026-01-01"), "2026-10-08");
  const ref = new Date("2026-02-01T12:00:00Z");

  const firstPregnancy = generateMaternalSchedule("2026-01-01", 0, ref);
  assert.equal(firstPregnancy.some((m) => m.milestone_key === "maternal_td1"), true);
  assert.equal(firstPregnancy.some((m) => m.milestone_key === "maternal_td2"), true);
  assert.equal(firstPregnancy.some((m) => m.milestone_key === "maternal_tdap"), true);

  const boosterOnly = generateMaternalSchedule("2026-01-01", 2, ref);
  assert.equal(boosterOnly.some((m) => m.milestone_key === "maternal_td_booster"), true);
  assert.equal(boosterOnly.some((m) => m.milestone_key === "maternal_td2"), false);
});

test("shiftIsoDateByDays shifts pending due dates accurately", () => {
  assert.equal(shiftIsoDateByDays("2026-05-01", 14), "2026-05-15");
  assert.equal(shiftIsoDateByDays("bad-date", 14), null);
});
