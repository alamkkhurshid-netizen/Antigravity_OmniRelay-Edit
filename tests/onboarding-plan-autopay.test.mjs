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
  assert.match(cashfreeSrc, /subscription_first_charge_time:\s*(?:params\.firstChargeAt|cleanFirstChargeTime)/);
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

test("Multi-branch onboarding captures per-branch addresses and scoped Google links cleanly", async () => {
  const { normalizeBranchDrafts, sanitizeHttpsLocationUrl } = await import("../lib/onboarding/plan-steps.ts");
  assert.equal(sanitizeHttpsLocationUrl("ggggg"), null);
  assert.equal(sanitizeHttpsLocationUrl("http://maps.google.com/?q=1"), null);
  assert.equal(sanitizeHttpsLocationUrl("https://g.page/r/clinic-1"), "https://g.page/r/clinic-1");

  const normalized = normalizeBranchDrafts({
    count: 3,
    branches: [
      { name: "Salt Lake", addressLine1: "FD 12", city: "Kolkata", googleReviewUrl: "https://g.page/r/salt-lake" },
      { name: "Ranikuthi", addressLine1: "42 NSC Bose Rd", city: "Kolkata", googleReviewUrl: "https://g.page/r/ranikuthi" },
    ],
  });
  assert.equal(normalized.length, 3);
  assert.equal(normalized[0].googleReviewUrl, "https://g.page/r/salt-lake");
  assert.equal(normalized[1].googleReviewUrl, "https://g.page/r/ranikuthi");
  assert.equal(normalized[2].name, "Branch 3");

  const identitySrc = readRel("components/onboarding/steps/IdentityStep.tsx");
  assert.match(identitySrc, /Address for \{activeLabel\}/);
  assert.match(identitySrc, /Google Maps \/ Review Link for \{activeLabel\}/);
  assert.match(identitySrc, /sanitizeHttpsLocationUrl/);

  const progressSrc = readRel("app/api/onboarding/progress/route.ts");
  assert.match(progressSrc, /google_review_url/);
  assert.doesNotMatch(progressSrc, /location_type:\s*"Clinic"/);

  const rosterSrc = readRel("app/api/onboarding/roster-import/route.ts");
  assert.doesNotMatch(rosterSrc, /location_type:\s*"Clinic"/);

  const branchSql = readRel("supabase/migrations/20261231020000_fix_multi_branch_locations_rpc.sql");
  assert.match(branchSql, /'branch'/);
  assert.doesNotMatch(branchSql, /VALUES \([^)]*'Clinic'/);
});

test("E2E onboarding blockers closed: Cashfree {subscription_id} & origin, BCP-47 voice config, RPC security, payment mode constraints", () => {
  const orderRoute = readRel("app/api/billing/order/route.ts");
  assert.match(orderRoute, /replaceAll\("\{subscription_id\}"/);
  assert.match(orderRoute, /reqHost === "synthycon\.com"/);

  const verifyRoute = readRel("app/api/billing/verify/route.ts");
  assert.doesNotMatch(verifyRoute, /\["ACTIVE", "BANK_APPROVAL_PENDING", "AUTHENTICATED"\]/);
  assert.match(verifyRoute, /encodeURIComponent\(orderId\)/);

  const trialRoute = readRel("app/api/onboarding/trial-plan/route.ts");
  assert.match(trialRoute, /VOICE_LABEL_TO_BCP47/);
  assert.doesNotMatch(trialRoute, /body\.mandateSubscriptionId/);

  const paymentAcc = readRel("app/api/settings/payment-account/route.ts");
  assert.match(paymentAcc, /payment_mode:\s*allowPayAtClinic/);
  assert.match(paymentAcc, /deposit_paise:\s*null/);

  const e2eSql = readRel("supabase/migrations/20261231030000_onboarding_e2e_audit_fixes.sql");
  assert.match(e2eSql, /WHEN 'Healthcare' THEN 'clinic'/);
  assert.match(e2eSql, /SECURITY DEFINER/);
  assert.match(e2eSql, /consultation_fee_paise/);
  assert.match(e2eSql, /booking_pages/);

  const rateSql = readRel("supabase/migrations/20261231040000_fix_consume_api_rate_limit_buckets.sql");
  assert.match(rateSql, /'billing_order'/);
  assert.match(rateSql, /'conversation_start'/);

  const opsTs = readRel("lib/operations.ts");
  assert.match(opsTs, /invalid rate limit configuration/);

  const loginForm = readRel("app/login/login-form.tsx");
  assert.match(loginForm, /nextParam\.startsWith\("\/onboarding"\)/);
  assert.match(loginForm, /urlErrorParam/);

  assert.match(orderRoute, /cashfreeSubError/);
  assert.match(orderRoute, /AUTOPAY_PROFILE_INACTIVE/);
  assert.match(orderRoute, /subscription_session_id/);
  const activationStep = readRel("components/onboarding/steps/ActivationStep.tsx");
  assert.match(activationStep, /AUTOPAY_PROFILE_INACTIVE/);
  assert.match(activationStep, /Switch to Direct Plan/);
  assert.match(activationStep, /subscriptionsCheckout/);

  const webhookRoute = readRel("app/api/billing/webhook/route.ts");
  assert.match(webhookRoute, /subscription_details/);
  assert.match(webhookRoute, /SUBSCRIPTION_STATUS_CHANGED/);

  const voicePayClient = readRel("app/booking/pay/[ref]/voice-pay-client.tsx");
  assert.match(voicePayClient, /order\.gateway === "cashfree"/);
  assert.match(voicePayClient, /\/api\/payments\/verify/);
});
