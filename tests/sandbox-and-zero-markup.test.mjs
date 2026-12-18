import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");

test("WhatsApp API pricing enforces 0% markup and states direct Meta billing", async () => {
  const [calc, engine, sim, pricing] = await Promise.all([
    read("components/whatsapp-cost-calculator.tsx"),
    read("lib/billing/deduction-engine.ts"),
    read("components/pricing/patient-journey-simulator.tsx"),
    read("app/pricing/page.tsx"),
  ]);

  assert.match(calc, /0% WhatsApp API Markup/i);
  assert.match(calc, /pay directly to Meta/i);
  assert.doesNotMatch(calc, /tierFor\(/);

  assert.match(engine, /Direct Meta \(0% Markup\)/);
  assert.match(engine, /markupPercentage:\s*0/);

  assert.match(sim, /0% WhatsApp API Markup/i);
  assert.match(sim, /You pay directly to Meta/i);
  assert.match(sim, /Monthly Walk-in \/ OPD Patients/);

  assert.match(pricing, /0% WhatsApp API Markup/i);
  assert.match(pricing, /You pay directly to Meta/i);
  assert.match(pricing, /PatientJourneySimulator/);
});

test("First-glance patient experience sandbox is wired into Hero and Clinics with bot protection", async () => {
  const [homeHero, clinicHero, sandboxUi, otpReq, liveDemo, patientPage] = await Promise.all([
    read("components/landing/hero-section.tsx"),
    read("components/clinics/clinics-editorial.tsx"),
    read("components/sandbox/patient-experience-sandbox.tsx"),
    read("app/api/sandbox/otp/request/route.ts"),
    read("app/api/sandbox/live-demo/route.ts"),
    read("app/patient/page.tsx"),
  ]);

  assert.match(homeHero, /PatientExperienceSandbox\s+surface="home"/);
  assert.match(homeHero, /Built for any workflow/i);
  assert.match(homeHero, /Clinic Voice Flagship Flow/i);

  assert.match(clinicHero, /PatientExperienceSandbox\s+surface="clinic"/);
  assert.match(clinicHero, /PatientJourneySimulator/);

  assert.match(sandboxUi, /Aurelia Medicity/);
  assert.match(sandboxUi, /company_website/);
  assert.match(sandboxUi, /\/api\/sandbox\/otp\/request/);
  assert.match(sandboxUi, /\/api\/sandbox\/live-demo/);

  assert.match(otpReq, /verifyBotProtection/);
  assert.match(otpReq, /sendSandboxOtpWhatsApp/);

  assert.match(liveDemo, /SANDBOX_DAILY_CALL_LIMIT/);
  assert.match(liveDemo, /campaign_type:\s*"sandbox_demo"/);
  assert.match(liveDemo, /already_used/);

  assert.match(patientPage, /DemoCarePassView/);
  assert.match(patientPage, /demo === "1" \|\| token === "demo"/);
});
