import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

test("Ringg-style Synthycon staging homepage renders all sections using Synthycon assets", () => {
  const home = read("app/page.tsx");
  for (const comp of [
    "Navbar",
    "HeroSection",
    "UseCasesSection",
    "GlobalHealthcareReadySection",
    "CareContinuumSection",
    "TechStackSection",
    "IntegrationsGridSection",
    "WorkflowAndChannelsSection",
    "SecuritySection",
    "CtaFaqFooterSection",
  ]) {
    assert.match(home, new RegExp(`<${comp}\\s*/>`), `app/page.tsx must render <${comp} />`);
  }

  const nav = read("components/ringg-home/Navbar.tsx");
  const footer = read("components/ringg-home/CtaFaqFooterSection.tsx");
  assert.match(nav, /\/brand\/logos\/synthycon-logo\.svg/);
  assert.match(footer, /\/brand\/logos\/synthycon-logo-reverse\.svg/);
  assert.doesNotMatch(nav + footer + home, /Ringg AI|Ringg\.AI|Stoic AI|admin@ringg\.ai/i);

  const hero = read("components/ringg-home/HeroSection.tsx");
  const useCases = read("components/ringg-home/UseCasesSection.tsx");
  const healthcare = read("components/ringg-home/GlobalHealthcareReadySection.tsx");
  const continuum = read("components/ringg-home/CareContinuumSection.tsx");
  const integrations = read("components/ringg-home/IntegrationsGridSection.tsx");
  const workflow = read("components/ringg-home/WorkflowAndChannelsSection.tsx");
  const techStack = read("components/ringg-home/TechStackSection.tsx");
  const flowApi = read("app/api/custom-flow-inquiries/route.ts");
  const layout = read("app/layout.tsx");
  assert.match(nav, /synthycon-border-beam-wrap/);
  assert.match(layout, /\/favicon\.svg\?v=3/);
  assert.match(hero, /synthycon-roller-mask/);
  assert.match(hero, /\+91/);
  assert.match(hero, /Global Voice & WhatsApp Ready/);
  assert.match(hero, /Patient Care Pass/);
  assert.match(hero, /aspect-\[9\/19\]/);
  assert.match(hero, /CountryFlagSvg/);
  assert.match(healthcare, /clinics, hospitals &amp; diagnostics worldwide/i);
  assert.match(healthcare, /30–500 Bed Hospitals/);
  assert.match(healthcare, /Dental, IVF/);
  assert.match(healthcare, /APAC · MEA · Europe · USA/);
  assert.match(continuum, /Synthycon Trust Fabric/);
  assert.match(continuum, /SynthyCare Patient Companion/);
  assert.match(continuum, /DoctorConnect/);
  assert.match(continuum, /Synthycon Clinic Cloud/);
  assert.match(integrations, /INBOUND_TRIGGERS/);
  assert.match(techStack, /Unified Cross-Channel Context/);
  assert.match(techStack, /15\+ languages/);
  assert.doesNotMatch(techStack, /Zero Missed Peak/);
  assert.doesNotMatch(
    hero + integrations + workflow + healthcare + continuum + techStack,
    /\bPWA\b/,
    "Public landing components must not contain PWA jargon"
  );
  assert.match(useCases, /\/api\/custom-flow-inquiries/);
  assert.match(flowApi, /normalizeSandboxPhone/);
});
