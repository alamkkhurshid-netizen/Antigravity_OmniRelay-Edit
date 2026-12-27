import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const repoRoot = process.cwd();

function readRel(relPath) {
  return fs.readFileSync(path.join(repoRoot, relPath), "utf8");
}

test("Copilot and public concierge STT have OpenAI Whisper + Gemini Audio fallback beyond Groq", () => {
  const chunkRoute = readRel("app/api/encounters/transcribe-chunk/route.ts");
  assert.match(chunkRoute, /callOpenAiWhisper/);
  assert.match(chunkRoute, /callGeminiAudio/);
  assert.match(chunkRoute, /openai-whisper-1/);
  assert.match(chunkRoute, /GEMINI_API_KEY/);

  const conciergeRoute = readRel("app/api/public-voice-concierge/route.ts");
  assert.match(conciergeRoute, /OPENAI_API_KEY/);
  assert.match(conciergeRoute, /GEMINI_API_KEY/);
});

test("WhatsApp onboarding & template sync submit standard templates to Meta and avoid blind approved", () => {
  const metaSync = readRel("lib/whatsapp/meta-template-sync.ts");
  assert.match(metaSync, /get_whatsapp_access_token/);
  assert.match(metaSync, /message_templates/);
  assert.match(metaSync, /mapMetaTemplateStatus/);
  assert.match(metaSync, /"submitted"/);

  const edgeStd = readRel("supabase/functions/whatsapp-management/standard_templates.ts");
  assert.match(edgeStd, /get_whatsapp_access_token/);
  assert.match(edgeStd, /message_templates/);
  assert.match(edgeStd, /seedDefaultBookingConcierge/);
  assert.match(edgeStd, /syncStandardTemplatesForWaba/);

  const edgeIndex = readRel("supabase/functions/whatsapp-management/index.ts");
  assert.match(edgeIndex, /syncStandardTemplatesForWaba/);
  assert.match(edgeIndex, /seedDefaultBookingConcierge/);

  const embeddedSignupRoute = readRel("app/api/whatsapp/embedded-signup/route.ts");
  assert.match(embeddedSignupRoute, /syncClinicStandardTemplates/);
  assert.doesNotMatch(embeddedSignupRoute, /status:\s*"approved"/);

  const integrationsPage = readRel("app/app/integrations/page.tsx");
  assert.match(integrationsPage, /syncClinicStandardTemplates/);
  assert.doesNotMatch(integrationsPage, /seedRows\s*=\s*STANDARD_TEMPLATES\.map/);

  const readinessUi = readRel("app/app/integrations/template-readiness.tsx");
  assert.match(readinessUi, /"omnirelay_emergency_notice"/);
  assert.doesNotMatch(readinessUi, /"omnirelay_emergency_notic"/);
  assert.match(readinessUi, /consultation_fee/);
});

test("Edge Functions and draft helpers resolve Vault WhatsApp tokens", () => {
  for (const rel of [
    "supabase/functions/whatsapp-management/templates.ts",
    "supabase/functions/whatsapp-management/embedded_signup.ts",
    "supabase/functions/whatsapp-template-audit/index.ts",
    "supabase/functions/whatsapp-onboarding-reconciler/index.ts",
    "lib/agents/draft-helpers.ts",
    "lib/patient/send-care-pass-invite.ts",
  ]) {
    const src = readRel(rel);
    assert.match(src, /get_whatsapp_access_token|resolveClinicWhatsAppCredentials/, `${rel} must use Vault credentials`);
  }

  const draftHelpers = readRel("lib/agents/draft-helpers.ts");
  assert.match(draftHelpers, /\["live",\s*"connected",\s*"test"\]/);
});

test("Follow-up voice cron, reminders cron, and care reminder dispatcher match schemas and templates", () => {
  const voiceCron = readRel("app/api/cron/followup-voice-scheduler/route.ts");
  assert.match(voiceCron, /\.from\("voice_agent_configs"\)[\s\S]{0,160}\.eq\("org_id",\s*orgId\)/);
  assert.doesNotMatch(voiceCron, /\.from\("voice_agent_configs"\)[\s\S]{0,160}\.eq\("organization_id"/);
  assert.match(voiceCron, /reason,priority,due_at/);

  const remCron = readRel("app/api/cron/reminders/route.ts");
  assert.match(remCron, /resolveClinicWhatsAppCredentials/);
  const reminderBlock = remCron.match(/item\.event_type === "reminder_24h"[\s\S]*?else if|item\.event_type === "reminder_24h"[\s\S]*?if \(!templatePayload\)/)?.[0] || "";
  const paramCount = (reminderBlock.match(/type:\s*"text"/g) || []).length;
  assert.equal(paramCount, 6, "omnirelay_appointment_reminder must send exactly 6 body parameters");

  const careDispatch = readRel("supabase/functions/care-reminder-dispatch/index.ts");
  assert.match(careDispatch, /run\.reminder\.reminder_type === "follow_up"/);
  assert.match(careDispatch, /created_at/);
});

test("Voice config & security do not assign Neoclinic DID 08047291019 as default to new clinics", () => {
  const voiceConfigApi = readRel("app/api/voice/config/route.ts");
  assert.doesNotMatch(voiceConfigApi, /08047291019/);

  const agentsPage = readRel("app/app/agents/page.tsx");
  assert.doesNotMatch(agentsPage, /08047291019/);

  const dashboard = readRel("app/app/agents/voice-dashboard.tsx");
  assert.doesNotMatch(dashboard, /08047291019/);

  const wizard = readRel("app/app/agents/voice-setup-wizard.tsx");
  assert.doesNotMatch(wizard, /virtual_number:[\s\S]*?"08047291019"/);
  assert.doesNotMatch(wizard, /targetNumber[\s\S]*?"08047291019"/);
  assert.doesNotMatch(wizard, /\+919845024001/);

  const voiceSec = readRel("lib/voice/security.ts");
  assert.doesNotMatch(voiceSec, /08047291019/);
});

test("Expired trial and plan entitlements gate consistently across CRM and AI agents", () => {
  const sub = readRel("lib/billing/subscription.ts");
  assert.match(sub, /status === "expired"/);

  const adminScan = readRel("app/api/agents/admin/scan/route.ts");
  assert.match(adminScan, /checkFeatureEntitlement/);

  const growthScan = readRel("app/api/agents/growth/scan/route.ts");
  assert.match(growthScan, /checkFeatureEntitlement/);

  const migration = readRel("supabase/migrations/20261226220000_zero_touch_onboarding_fixes.sql");
  assert.match(migration, /premium_admin_agent_active SET DEFAULT true/);
  assert.match(migration, /premium_growth_agent_active SET DEFAULT true/);
  assert.match(migration, /morning_brief_enabled SET DEFAULT true/);
  assert.match(migration, /is_organization_member\(organization_id, 'member'::text\)/);
});

test("Pricing simulator models 4x core + MoM + Growth lifecycle & PAYG plan resolves with voice entitlement", async () => {
  const sim = readRel("components/pricing/patient-journey-simulator.tsx");
  assert.match(sim, /monthlyWalkins \* 4/);
  assert.match(sim, /MoM Follow-Up AI Calls/);
  assert.match(sim, /Admin\/Growth Agents/);
  assert.doesNotMatch(sim, /24h & 2h Outbound Reminder Calls/);

  const { normalizePlanId, SAAS_PLANS } = await import("../lib/billing/subscription.ts");
  assert.equal(normalizePlanId("payg"), "payg");
  assert.equal(SAAS_PLANS.starter.monthlyPriceInr, 999);
  assert.equal(SAAS_PLANS.payg.monthlyPriceInr, 1499);
  assert.equal(SAAS_PLANS.voice_starter.monthlyPriceInr, 2999);
  assert.equal(SAAS_PLANS.pro_growth.monthlyPriceInr, 4999);
  assert.equal(SAAS_PLANS.hospital.monthlyPriceInr, 14999);
  assert.ok(SAAS_PLANS.payg.features.includes("voice_ai_agent"));
  assert.ok(SAAS_PLANS.starter.features.includes("quick_actions"));
  assert.ok(SAAS_PLANS.voice_starter.features.includes("clinic_copilot"));
  assert.ok(SAAS_PLANS.voice_starter.features.includes("visit_notes_scribe_capped"));
  assert.ok(SAAS_PLANS.pro_growth.features.includes("visit_notes_scribe"));
  assert.ok(SAAS_PLANS.pro_growth.features.includes("admin_watchdog_agent"));
  assert.ok(SAAS_PLANS.pro_growth.features.includes("growth_officer_agent"));
  assert.equal(normalizePlanId("launch"), "starter");

  const matrixSrc = readRel("components/pricing/PricingPlansMatrix.tsx");
  assert.match(matrixSrc, /PLAN_DELIVERABLES_MATRIX/);
  assert.match(matrixSrc, /0% Markup Direct Meta WABA/);

  const pricingSql = readRel("supabase/migrations/20261226230000_phase1_revised_pricing.sql");
  assert.match(pricingSql, /'starter'[\s\S]*99900/);
  assert.match(pricingSql, /'pro_growth'[\s\S]*499900/);

  const { calculateGeoBundleQuote } = await import("../lib/billing/subscription.ts");
  const starterTamper = calculateGeoBundleQuote({ planId: "starter", includeGeoAddon: false, branchCount: 50 });
  assert.equal(starterTamper.branchCount, 1);
  assert.equal(starterTamper.totalBasePaise, 99900);

  const hardeningSql = readRel("supabase/migrations/20261227000000_entitlement_quota_hardening.sql");
  assert.match(hardeningSql, /consume_monthly_feature_quota/);
  assert.match(hardeningSql, /activate_free_saas_plan/);
  assert.match(hardeningSql, /premium_admin_agent_active SET DEFAULT false/);
  assert.match(hardeningSql, /voice_minutes_used = 0/);

  const voiceWebhook = readRel("app/api/webhooks/voice/route.ts");
  assert.match(voiceWebhook, /consumeVoiceMinutes/);
  assert.doesNotMatch(voiceWebhook, /recordAndDeduct/);

  for (const [rel, pattern] of [
    ["app/api/clinic-copilot/route.ts", /clinic_copilot/],
    ["app/api/encounters/summarize-mom/route.ts", /consumeMonthlyFeatureQuota/],
    ["app/api/ocr/analyze-document/route.ts", /consumeMonthlyFeatureQuota/],
    ["app/api/patients/scan-prescription/route.ts", /consumeMonthlyFeatureQuota/],
    ["app/api/quick-actions/route.ts", /quick_actions/],
    ["app/api/voice/test-call/route.ts", /getVoiceQuotaStatus/],
    ["app/api/agents/admin/scan/route.ts", /admin_watchdog_agent/],
    ["app/api/agents/growth/scan/route.ts", /growth_officer_agent/],
    ["app/api/settings/payment-account/route.ts", /upsert_clinic_payment_account/],
    ["app/api/payments/order/route.ts", /get_clinic_payment_runtime_config/],
    ["app/api/payments/verify/route.ts", /confirm_public_upi_payment/],
    ["app/api/cron/trial-lifecycle/route.ts", /run_trial_and_billing_lifecycle/],
    ["app/api/onboarding/trial-plan/route.ts", /set_initial_trial_plan/],
  ]) {
    assert.match(readRel(rel), pattern, `${rel} must enforce plan gate`);
  }

  const trialPaySql = readRel("supabase/migrations/20261227010000_trial_and_direct_payments.sql");
  assert.match(trialPaySql, /set_initial_trial_plan/);
  assert.match(trialPaySql, /run_trial_and_billing_lifecycle/);
  assert.match(trialPaySql, /upsert_clinic_payment_account/);
  assert.match(trialPaySql, /get_clinic_payment_runtime_config/);
  assert.match(trialPaySql, /upi_direct/);
  assert.match(trialPaySql, /direct_byo/);
  assert.match(trialPaySql, /platform_split/);
});

test("Shared Plivo forwarding DID 08031008500 surfaces cleanly across onboarding and voice wizard without Neoclinic DID leak", async () => {
  const forwarding = await import("../lib/voice/forwarding.ts");
  assert.equal(forwarding.DEFAULT_SHARED_PLIVO_DID, "08031008500");
  assert.equal(forwarding.normalizeIndianLandlineDid("+918031008500"), "08031008500");
  assert.equal(forwarding.normalizeIndianLandlineDid("8031008500"), "08031008500");
  assert.deepEqual(forwarding.resolveClinicForwardingDid({ virtual_number: "08047283676", vmn_number: null }), {
    did: "08031008500",
    isDedicated: false,
  });
  assert.deepEqual(forwarding.resolveClinicForwardingDid({ virtual_number: "", vmn_number: "+919800011223" }), {
    did: "+919800011223",
    isDedicated: true,
  });

  const voiceStepSrc = readRel("components/onboarding/steps/VoiceStep.tsx");
  assert.match(voiceStepSrc, /DEFAULT_SHARED_PLIVO_DID/);
  assert.match(voiceStepSrc, /SynthyCon Plivo Line/);
  const onboardingPageSrc = readRel("app/onboarding/page.tsx");
  assert.match(onboardingPageSrc, /resolveClinicForwardingDid/);
});
