import test from "node:test";
import assert from "node:assert/strict";
import { generatePediatricSchedule } from "../lib/immunization/schedules.ts";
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
