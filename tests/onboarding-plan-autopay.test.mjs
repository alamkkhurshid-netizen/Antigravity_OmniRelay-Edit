import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();

function readRel(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), "utf8");
}

test("Plan-first dynamic onboarding keeps payment/mandate activation strictly LAST and filters per tier", () => {
  const planStepsSrc = readRel("lib/onboarding/plan-steps.ts");
  assert.match(planStepsSrc, /if \(!params\.hasPreselectedPlan\)\s*\{\s*steps\.push\("plan"\)/);
  assert.match(planStepsSrc, /if \(planId !== "free"\)\s*\{\s*steps\.push\("activation"\)/);

  // Verify order inside getOnboardingStepsForPlan: identity -> doctors -> payments -> voice -> whatsapp -> activation
  const fnBody = planStepsSrc.slice(planStepsSrc.indexOf("export function getOnboardingStepsForPlan"));
  const idxPlan = fnBody.indexOf('steps.push("plan")');
  const idxIdentity = fnBody.indexOf('steps.push("identity")');
  const idxDoctors = fnBody.indexOf('steps.push("doctors")');
  const idxPayments = fnBody.indexOf('steps.push("payments")');
  const idxVoice = fnBody.indexOf('steps.push("voice")');
  const idxWhatsapp = fnBody.indexOf('steps.push("whatsapp")');
  const idxActivation = fnBody.indexOf('steps.push("activation")');

  assert.ok(idxPlan < idxIdentity && idxIdentity < idxDoctors && idxDoctors < idxPayments);
  assert.ok(idxPayments < idxVoice && idxVoice < idxWhatsapp && idxWhatsapp < idxActivation);

  // Geo standalone skips doctors, payments, voice, whatsapp
  assert.match(planStepsSrc, /export function planNeedsDoctorsRoster[\s\S]*return planId !== "geo_standalone"/);
  assert.match(planStepsSrc, /export function planIncludesPayments[\s\S]*return planId !== "free" && planId !== "geo_standalone"/);
  assert.match(planStepsSrc, /export function planIncludesWhatsapp[\s\S]*return planId !== "free" && planId !== "geo_standalone"/);
});

test("7-Day Trial mandates defer first charge by 7 days and forbid silent full-price fallback", () => {
  const cashfreeSrc = readRel("lib/billing/cashfree.ts");
  assert.match(cashfreeSrc, /firstChargeAt\?: string \| null/);
  assert.match(cashfreeSrc, /subscription_first_charge_time:\s*params\.firstChargeAt/);
  assert.match(cashfreeSrc, /export async function cancelCashfreeSubscription/);

  const razorpaySrc = readRel("lib/billing/razorpay.ts");
  assert.match(razorpaySrc, /export async function createRazorpaySubscription/);
  assert.match(razorpaySrc, /start_at:\s*params\.startAtUnix/);
  assert.match(razorpaySrc, /export async function cancelRazorpaySubscription/);

  const orderRoute = readRel("app/api/billing/order/route.ts");
  assert.match(orderRoute, /const firstChargeDate = isTrialMandate \? new Date\(Date\.now\(\) \+ 7 \* 24 \* 60 \* 60 \* 1000\) : null/);
  assert.match(orderRoute, /if \(isTrialMandate\) \{[\s\S]{0,300}NEVER silently fall back/);
  assert.match(orderRoute, /createRazorpaySubscription/);

  const verifyRoute = readRel("app/api/billing/verify/route.ts");
  assert.match(verifyRoute, /set_initial_trial_plan/);
  assert.match(verifyRoute, /razorpay_subscription_id/);
  assert.match(verifyRoute, /getCashfreeSubscription/);

  const cancelRoute = readRel("app/api/billing/subscription/cancel/route.ts");
  assert.match(cancelRoute, /cancelCashfreeSubscription/);
  assert.match(cancelRoute, /cancelRazorpaySubscription/);
  assert.match(cancelRoute, /cancel_trial_or_subscription/);
});

test("Dual pricing-signup handoff, draft progress persistence, and /app auto-resume overlay are wired", () => {
  const loginForm = readRel("app/login/login-form.tsx");
  assert.match(loginForm, /const fallbackTarget = planParam \? onboardingUrl : "\/app"/);

  const appLayout = readRel("app/app/layout.tsx");
  assert.match(appLayout, /onboardingState\?\.pending_activation === true[\s\S]{0,650}redirect\("\/onboarding"\)/);
  assert.match(appLayout, /hasDeferredWhatsapp[\s\S]{0,200}status === "deferred_integrations"/);
  assert.match(appLayout, /resumeOnboarding=\{resumeOnboarding\}/);

  const appShell = readRel("components/app-shell.tsx");
  assert.match(appShell, /FloatingOnboardingModal[\s\S]{0,200}mode="resume_overlay"/);

  const doctorsStep = readRel("components/onboarding/steps/DoctorsStep.tsx");
  assert.match(doctorsStep, /downloadSampleCsv/);
  assert.match(doctorsStep, /downloadSampleXlsx/);
  assert.match(doctorsStep, /parseRosterBuffer/);
  assert.match(doctorsStep, /\/api\/onboarding\/roster-import/);
});
