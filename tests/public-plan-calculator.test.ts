import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  buildSalesConsultContext,
  calculateBestSynthyconPlan,
  extractClinicSizingFromConversation,
  isPlanConsultativeQuestion,
} from "@/lib/ai/public-plan-calculator";
import { PUBLIC_SYNTHYCON_CORPUS } from "@/lib/ai/synthycon-public-rag";

test("calculateBestSynthyconPlan handles solo, mid, 0-calls+GEO, and >25 branches accurately", () => {
  const low = calculateBestSynthyconPlan({ doctors: 1, patientsPerDay: 20, missedCallsPerDay: 1 });
  assert.equal(low.estimatedVoiceMins, 52);
  assert.equal(low.recommendedPlanId, "voice_flex");
  assert.equal(low.estimatedWaUtilityInr, Math.round(20 * 26 * 3 * 0.12));

  const zeroWithGeo = calculateBestSynthyconPlan({ doctors: 1, patientsPerDay: 20, missedCallsPerDay: 0, needsGeo: true });
  assert.equal(zeroWithGeo.recommendedPlanId, "starter");
  assert.equal(zeroWithGeo.geoAddonInr, 3999);
  assert.equal(zeroWithGeo.recommendedAllInInr, 999 + 3999 + zeroWithGeo.estimatedWaUtilityInr);

  const mid = calculateBestSynthyconPlan({ doctors: 1, patientsPerDay: 30, missedCallsPerDay: 3 });
  assert.equal(mid.estimatedVoiceMins, 156);
  assert.equal(mid.recommendedPlanId, "voice_starter");
  assert.equal(mid.voiceStarterTotalInr, 2999 + 6 * 6);

  const hosp1Geo = calculateBestSynthyconPlan({ doctors: 10, patientsPerDay: 100, missedCallsPerDay: 10, branches: 1, needsGeo: true });
  assert.equal(hosp1Geo.recommendedPlanId, "hospital");
  assert.equal(hosp1Geo.geoAddonInr, 3999);

  const ent = calculateBestSynthyconPlan({ doctors: 30, patientsPerDay: 500, missedCallsPerDay: 30, branches: 30 });
  assert.equal(ent.recommendedPlanId, "enterprise_chain");
});

test("buildSalesConsultContext clarifies 299 typo (not 1,299) and supports real Turn-2 sizing replies", () => {
  const ctx = buildSalesConsultContext("Should I go for the 299 plan?", []);
  assert.equal(ctx.isConsultative, true);
  assert.equal(ctx.hasSizing, false);
  assert.match(ctx.fallbackReply ?? "", /2,999/);

  const notTypo = extractClinicSizingFromConversation("Is 1,299 available?", []);
  assert.equal(notTypo.mentioned299Typo, undefined);

  // Real Turn-2 reply: Turn 1 asked which plan, Turn 2 replies only with numbers!
  assert.equal(
    isPlanConsultativeQuestion("2 doctors, 45 patients per day, 6 missed calls per day", ["Which plan is best for me?"]),
    true
  );
  const turn2 = buildSalesConsultContext("2 doctors, 45 patients per day, 6 missed calls per day", [
    "Which plan is best for me?",
  ]);
  assert.equal(turn2.hasSizing, true);
  assert.equal(turn2.breakdown?.recommendedPlanId, "pro_growth");
  assert.ok((turn2.fallbackReply ?? "").length < 400);
});

test("extractClinicSizingFromConversation uses LATEST value, commas, and per-month conversion", () => {
  const corrected = extractClinicSizingFromConversation("Actually make it 5 doctors and 1,000 patients per day", [
    "We have 2 doctors and 40 patients per day",
  ]);
  assert.equal(corrected.doctors, 5);
  assert.equal(corrected.patientsPerDay, 1000);

  const monthly = extractClinicSizingFromConversation("We see 520 patients per month and 26 missed calls per month", []);
  assert.equal(monthly.patientsPerDay, 20);
  assert.equal(monthly.missedCallsPerDay, 1);

  const monthlyShort = extractClinicSizingFromConversation("We see 520 patients monthly and 26 missed calls monthly", []);
  assert.equal(monthlyShort.patientsPerDay, 20);
  assert.equal(monthlyShort.missedCallsPerDay, 1);

  assert.equal(isPlanConsultativeQuestion("Is 1,299 available?", []), false);

  const geoFallback = buildSalesConsultContext("1 doctor, 20 patients per day, 0 calls per day, need google ranking", []);
  assert.match(geoFallback.fallbackReply ?? "", /3,999 GEO/);
});

test("Every actionHref in PUBLIC_SYNTHYCON_CORPUS maps to a real live Next.js page route", () => {
  const root = process.cwd();
  const dynamicAllowed = new Set(["/alternatives/wati", "/alternatives/bolna"]);
  for (const chunk of PUBLIC_SYNTHYCON_CORPUS) {
    const href = chunk.actionHref;
    if (!href || href.startsWith("/#") || dynamicAllowed.has(href)) continue;
    const cleanPath = href.split(/[?#]/, 1)[0].replace(/^\/+/, "");
    const pagePath = path.join(root, "app", cleanPath, "page.tsx");
    assert.ok(fs.existsSync(pagePath), `Dead actionHref in chunk '${chunk.id}': ${href} (missing ${pagePath})`);
  }
});
