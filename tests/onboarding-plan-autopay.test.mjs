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

test("Security & real-time hardening: 0% Meta markup, billing schema RPCs, Patient CarePass OTP, Voice Pay handoff & webhook idempotency", () => {
  const secSql = readRel("supabase/migrations/20261231050000_security_wallet_realtime_hardening.sql");
  assert.match(secSql, /DROP FUNCTION IF EXISTS billing\.credit_wallet\(uuid, bigint, text\)/);
  assert.match(secSql, /DROP FUNCTION IF EXISTS billing\.can_send_message\(uuid, text, text\)/);
  assert.match(secSql, /chk_tenant_wallets_min_balance/);
  assert.match(secSql, /v_estimated_cost := v_base_rate;/);
  assert.match(secSql, /v_unit_rate_paise := v_base_rate;/);
  assert.match(secSql, /pg_advisory_xact_lock\(hashtext\('billing_deduct:'/);
  assert.match(secSql, /create_voice_payment_handoff/);
  assert.match(secSql, /resolve_voice_payment_handoff/);
  assert.match(secSql, /confirm_public_payment_by_webhook/);
  assert.match(secSql, /expire-stale-payment-holds-1m/);
  assert.match(secSql, /idx_patient_voice_tx_provider_payment_unique/);

  const deductionSrc = readRel("lib/billing/deduction-engine.ts");
  assert.match(deductionSrc, /\.schema\("billing"\)\s*\.rpc\("can_send_message"/);
  assert.match(deductionSrc, /\.schema\("billing"\)\s*\.rpc\("record_and_deduct"/);

  const remDispatch = readRel("supabase/functions/appointment-reminder-dispatch/index.ts");
  assert.match(remDispatch, /\.schema\("billing"\)\s*\.rpc\("can_send_message"/);
  assert.match(remDispatch, /!canSendObj\?\.allowed/);

  const waWebhook = readRel("supabase/functions/whatsapp-webhook/index.ts");
  assert.match(waWebhook, /\.schema\("billing"\)\s*\.rpc\("record_and_deduct"/);
  assert.match(waWebhook, /META_131042_PAYMENT_ISSUE/);

  const voiceMetering = readRel("app/api/billing/voice-metering/route.ts");
  assert.match(voiceMetering, /consume_voice_request_nonce/);
  assert.match(voiceMetering, /dnd_blocked/);

  const alertsSrc = readRel("lib/billing/alerts.ts");
  assert.match(alertsSrc, /escapeHtml/);
  assert.match(alertsSrc, /VOICE_QUOTA_80/);

  const billingCheck = readRel("app/api/whatsapp/billing-check/route.ts");
  assert.match(billingCheck, /META_131042_PAYMENT_ISSUE/);
  assert.match(billingCheck, /billingHubUrl/);
  assert.match(billingCheck, /meta_billing_confirmed/);

  const waStep = readRel("components/onboarding/steps/WhatsappStep.tsx");
  assert.match(waStep, /MetaBillingStatusCard/);

  const intPage = readRel("app/app/integrations/page.tsx");
  assert.match(intPage, /MetaBillingStatusCard/);

  const otpRoute = readRel("app/api/patient/portal/device-verify/route.ts");
  assert.match(otpRoute, /omnirelay_booking_otp/);
  assert.doesNotMatch(otpRoute, /devOtp/);

  const workspaceRoute = readRel("app/api/patient/workspace/route.ts");
  assert.match(workspaceRoute, /\.eq\("log_date",\s*todayDate\)/);
  assert.doesNotMatch(workspaceRoute, /\.eq\("action_date",\s*todayDate\)/);
});

test("Synthycon +91 93304 83304 synthycon_auth_otp gates signup, forgot-password Step 1, CarePass re-entry, and 141006 health check", () => {
  const otpSql = readRel("supabase/migrations/20261231060000_whatsapp_auth_otp_gates.sql");
  assert.match(otpSql, /platform_whatsapp_otp_challenges/);
  assert.match(otpSql, /resolve_account_recovery_phone/);
  assert.match(otpSql, /find_patient_direct_care_pass/);

  const platformOtp = readRel("lib/whatsapp/platform-otp.ts");
  assert.match(platformOtp, /"1526178897240949"/);
  assert.match(platformOtp, /"synthycon_auth_otp"/);
  assert.match(platformOtp, /141006/);

  const authOtpRoute = readRel("app/api/auth/whatsapp-otp/route.ts");
  assert.match(authOtpRoute, /request_signup_otp/);
  assert.match(authOtpRoute, /complete_signup/);
  assert.match(authOtpRoute, /request_forgot_otp/);
  assert.match(authOtpRoute, /verify_forgot_otp/);
  assert.match(authOtpRoute, /whatsapp_otp_verified:\s*true/);

  const directOtpRoute = readRel("app/api/patient/portal/direct-otp/route.ts");
  assert.match(directOtpRoute, /find_patient_direct_care_pass/);
  assert.match(directOtpRoute, /sameSite:\s*"strict"/);

  const billingCheck = readRel("app/api/whatsapp/billing-check/route.ts");
  assert.match(billingCheck, /health_status/);
  assert.match(billingCheck, /141006/);

  const loginForm = readRel("app/login/login-form.tsx");
  assert.match(loginForm, /\/api\/auth\/whatsapp-otp/);
  assert.match(loginForm, /Step 1: Send WhatsApp OTP/);

  const patientPortal = readRel("app/patient/patient-portal.tsx");
  assert.match(patientPortal, /\/api\/patient\/portal\/direct-otp/);
  assert.match(patientPortal, /Unlock Care Pass via WhatsApp OTP/);

  const tplSql = readRel("supabase/migrations/20261231070000_fix_template_mapping_constraints.sql");
  assert.match(tplSql, /'confirmation_v2'/);
  assert.match(tplSql, /'opd_delay_notice'/);
  assert.match(tplSql, /'queue_turn_alert'/);

  const metaSync = readRel("lib/whatsapp/meta-template-sync.ts");
  assert.doesNotMatch(metaSync, /spec\.event_type !== "confirmation_v2"/);
  assert.match(metaSync, /category === "AUTHENTICATION"/);

  const stdEdge = readRel("supabase/functions/whatsapp-management/standard_templates.ts");
  assert.doesNotMatch(stdEdge, /spec\.event_type !== "confirmation_v2"/);
  assert.match(stdEdge, /"booking_otp"/);

  const otpReq = readRel("app/api/public-booking/otp/request/route.ts");
  assert.match(otpReq, /"connected"/);

  const cfBridge = readRel("app/api/billing/cashfree-return/route.ts");
  assert.match(cfBridge, /export async function POST/);
  assert.match(cfBridge, /status:\s*303/);

  const cfLib = readRel("lib/billing/cashfree.ts");
  assert.match(cfLib, /buildCashfreeReturnBridgeUrl/);

  const onbPage = readRel("app/onboarding/page.tsx");
  assert.match(onbPage, /recoveredSubscriptionId/);
  assert.match(onbPage, /getCashfreeSubscription/);
  assert.doesNotMatch(onbPage, /!\["active",\s*"trialing"\]\.includes\(String\(ent\?\.status[\s\S]{0,40}isCashfreeConfigured/);

  const trialSql = readRel("supabase/migrations/20261231080000_fix_trial_mandate_attach_and_order_sync.sql");
  assert.match(trialSql, /v_ent\.mandate_status = 'authorized'/);
  assert.match(trialSql, /UPDATE public\.saas_billing_orders/);
  assert.match(trialSql, /emergency_fallback_number/);
  assert.doesNotMatch(trialSql, /VALUES[^;]*receptionist_phone/);

  const trialRoute = readRel("app/api/onboarding/trial-plan/route.ts");
  assert.match(trialRoute, /emergency_fallback_number/);
  assert.match(trialRoute, /auto_detect_language/);
  assert.match(trialRoute, /supported_languages/);
});

test("360 subscription hardening: no false trial GST invoices, mandate-switch revocation after activation, period-end cancel grace, GST profile & webhook dedup", () => {
  const sql360 = readRel("supabase/migrations/20261231090000_saas_subscription_360_hardening.sql");
  assert.match(sql360, /AFTER INSERT OR UPDATE OF status, provider_payment_id ON public\.saas_billing_orders/);
  assert.match(sql360, /v_is_trial_unpaid/);
  assert.match(sql360, /SYN-/);
  assert.match(sql360, /update_organization_billing_profile/);
  assert.match(sql360, /v_is_trial_first_charge/);

  const cleanupLib = readRel("lib/billing/mandate-cleanup.ts");
  assert.match(cleanupLib, /revokeReplacedMandateIfNeeded/);
  assert.match(cleanupLib, /notifyPaidSubscriptionInvoiceIfNeeded/);
  assert.match(cleanupLib, /replaces_subscription_id/);

  const webhookRoute = readRel("app/api/billing/webhook/route.ts");
  assert.match(webhookRoute, /billing_webhook_events/);
  assert.match(webhookRoute, /preserveUntilPeriodEnd:\s*transition === "cancelled"/);
  assert.match(webhookRoute, /revokeReplacedMandateIfNeeded/);
  assert.match(webhookRoute, /notifyPaidSubscriptionInvoiceIfNeeded/);

  const verifyRoute = readRel("app/api/billing/verify/route.ts");
  assert.match(verifyRoute, /revokeReplacedMandateIfNeeded/);
  assert.match(verifyRoute, /notifyPaidSubscriptionInvoiceIfNeeded/);

  const subLib = readRel("lib/billing/subscription.ts");
  assert.match(subLib, /grace_ends_at:\s*gracePeriodEnd/);
  assert.match(subLib, /preserveUntilPeriodEnd/);
  assert.match(subLib, /level:\s*"past_due"/);
  assert.match(subLib, /level:\s*"cancelling"/);

  const cronRoute = readRel("app/api/cron/trial-lifecycle/route.ts");
  assert.match(cronRoute, /\.eq\("status",\s*"queued"\)/);
  assert.match(cronRoute, /"payment_failed"/);
  assert.match(cronRoute, /https:\/\/synthycon\.com/);

  const invoiceLib = readRel("lib/billing/invoice.ts");
  assert.match(invoiceLib, /Synthy<span>con<\/span>/);
  assert.doesNotMatch(invoiceLib, /Omni<span>Relay<\/span>/);

  const gstCard = readRel("app/app/billing/gst-profile-card.tsx");
  assert.match(gstCard, /\/api\/billing\/profile/);
  assert.match(gstCard, /Place of Supply/);

  const billingPage = readRel("app/app/billing/page.tsx");
  assert.match(billingPage, /\/api\/billing\/invoices\//);
  assert.match(billingPage, /GstProfileCard/);

  const oemBilling = readRel("app/oem/billing/page.tsx");
  assert.match(oemBilling, /Active SaaS MRR/);
  assert.match(oemBilling, /Dunning Queue/);
});

test("Production release 360 fixes: self-reactivation lock, 0% WhatsApp guard, SAC 998314 invoices, webhook statuses, broken telemetry & RBAC gates", () => {
  const sqlProd = readRel("supabase/migrations/20261231100000_production_release_360_fixes.sql");
  assert.match(sqlProd, /coalesce\(extra->>'status', 'active'\) = coalesce\(p_extra->>'status', 'active'\)/);
  assert.match(sqlProd, /lower\(coalesce\(p_channel, 'whatsapp'\)\) <> 'whatsapp'/);
  assert.match(sqlProd, /interval '7 days' > now\(\)/);
  assert.match(sqlProd, /mandate_subscription_id = NULL/);

  const invoiceLib = readRel("lib/billing/invoice.ts");
  assert.match(invoiceLib, /19AAWFT8498B1Z8/);
  assert.match(invoiceLib, /sacCode\?: string/);

  const alertsLib = readRel("lib/billing/alerts.ts");
  assert.match(alertsLib, /sacCode: params\.sacCode/);
  assert.match(alertsLib, /escapeHtml\(org\?\.name \|\| "Customer"\)/);

  const invRoute = readRel("app/api/billing/invoices/[id]/route.ts");
  assert.match(invRoute, /sac_code: "998314"/);
  assert.match(invRoute, /sacCode: txMeta\.sac_code/);

  const cronRoute = readRel("app/api/cron/trial-lifecycle/route.ts");
  assert.match(cronRoute, /notice\.notice_type === "renewal_due"/);

  const activityPage = readRel("app/app/activity/page.tsx");
  assert.match(activityPage, /from\("operational_events"\)/);
  assert.doesNotMatch(activityPage, /from\("operational_errors"\)/);

  const oemAlerts = readRel("app/oem/alerts/page.tsx");
  assert.match(oemAlerts, /safe_summary/);
  assert.match(oemAlerts, /job_kind, action, reason/);
  assert.doesNotMatch(oemAlerts, /incident_type/);

  const oemAudit = readRel("app/oem/audit/page.tsx");
  assert.doesNotMatch(oemAudit, /evt-001/);

  const oemRollout = readRel("app/oem/rollout/page.tsx");
  assert.doesNotMatch(oemRollout, /canaryPercentage/);

  const oemActions = readRel("app/oem/tenants/actions.ts");
  assert.match(oemActions, /google_calendar_sync_toggled/);
  assert.match(oemActions, /premium_agent_toggled/);
  assert.doesNotMatch(oemActions, /cookieStore\.set\("omnirelay_impersonate_org"/);

  const serviceCtrl = readRel("app/api/settings/service-controls/route.ts");
  assert.match(serviceCtrl, /requireClinicMember\("admin"\)/);

  const doctorRoute = readRel("app/api/clinic-operations/doctor/route.ts");
  assert.match(doctorRoute, /requireClinicMember\("admin"\)/);

  const rosterDispatch = readRel("app/api/clinic-operations/roster/dispatch/route.ts");
  assert.match(rosterDispatch, /requireClinicMember\("member"\)/);

  const teamMembers = readRel("app/api/team/members/route.ts");
  assert.match(teamMembers, /checkOrganizationQuota\(organization\.id, "seats"\)/);

  const oemExport = readRel("app/api/oem/export/route.ts");
  assert.doesNotMatch(oemExport, /oem-test-secret-2026/);
});

test("Onboarding foundation sync activates Plivo 08031008500, WhatsApp booking concierge, and chambers in Business setup", () => {
  const syncSql = readRel("supabase/migrations/20261231110000_fix_onboarding_voice_whatsapp_locations_sync.sql");
  assert.match(syncSql, /private\.sync_onboarding_foundation/);
  assert.match(syncSql, /'08031008500'/);
  assert.match(syncSql, /whatsapp_booking_settings/);
  assert.match(syncSql, /coalesce\(NEW\.location_type, 'clinic'\) = 'chamber'/);

  const trialPlan = readRel("app/api/onboarding/trial-plan/route.ts");
  assert.match(trialPlan, /resolveSharedPlivoDid/);
  assert.match(trialPlan, /virtual_number: assignedDid/);
  assert.match(trialPlan, /whatsapp_booking_settings/);

  const agentsPage = readRel("app/app/agents/page.tsx");
  assert.match(agentsPage, /resolveSharedPlivoDid/);
  assert.match(agentsPage, /_persona_settings/);

  const settingsPage = readRel("app/app/settings/page.tsx");
  assert.match(settingsPage, /draftBranches/);
  assert.match(settingsPage, /initialTab/);

  const settingsForm = readRel("app/app/settings/workspace-form.tsx");
  assert.match(settingsForm, /Manage Chambers &amp; Addresses/);

  const guard = readRel("lib/whatsapp-staging-guard.ts");
  assert.match(guard, /auth\.synthycon\.com/);

  const concierge = readRel("supabase/functions/whatsapp-booking-concierge/index.ts");
  assert.match(concierge, /headline:/);
  assert.doesNotMatch(concierge, /booking_pages"\)\.upsert\(\{\s*organization_id:[^}]*title:/);
});
