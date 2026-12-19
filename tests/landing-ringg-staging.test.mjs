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
    "InsightsSection",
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
  const flowApi = read("app/api/custom-flow-inquiries/route.ts");
  assert.match(hero, /synthycon-roller-mask/);
  assert.match(hero, /\+91/);
  assert.match(hero, /Patient Care Pass/);
  assert.match(useCases, /\/api\/custom-flow-inquiries/);
  assert.match(flowApi, /normalizeSandboxPhone/);
});
