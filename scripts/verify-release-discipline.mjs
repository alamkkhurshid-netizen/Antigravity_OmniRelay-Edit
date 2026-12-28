#!/usr/bin/env node
/**
 * OmniRelay / SynthyCon Release Discipline Guard
 * Prevents recurring architectural regressions across SQL migrations, Next.js APIs, and Edge Functions.
 */

import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const errors = [];

function read(rel) {
  return fs.readFileSync(path.join(root, rel), "utf8");
}

function check(condition, msg) {
  if (!condition) errors.push(msg);
}

// 1. Check latest SQL definitions in supabase/migrations/
const migrationsDir = path.join(root, "supabase/migrations");
const migFiles = fs
  .readdirSync(migrationsDir)
  .filter((f) => f.endsWith(".sql"))
  .sort();

function findLatestMigrationDefining(regex) {
  for (let i = migFiles.length - 1; i >= 0; i--) {
    const content = fs.readFileSync(path.join(migrationsDir, migFiles[i]), "utf8");
    if (regex.test(content)) {
      return { file: migFiles[i], content };
    }
  }
  return null;
}

function extractFunctionBody(sql, fnQualifiedName) {
  const escaped = fnQualifiedName.replace(".", "\\.");
  const re = new RegExp(`CREATE\\s+OR\\s+REPLACE\\s+FUNCTION\\s+${escaped}\\b[\\s\\S]*?(?:\\$fn\\$|\\$\\$);`, "i");
  const m = sql.match(re);
  return m ? m[0] : sql;
}

const latestTrialPlan = findLatestMigrationDefining(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.set_initial_trial_plan\b/i);
check(Boolean(latestTrialPlan), "Missing public.set_initial_trial_plan definition in migrations.");
if (latestTrialPlan) {
  const fnBody = extractFunctionBody(latestTrialPlan.content, "public.set_initial_trial_plan");
  check(
    /private\.sync_onboarding_foundation/i.test(fnBody),
    `Latest set_initial_trial_plan (${latestTrialPlan.file}) MUST invoke private.sync_onboarding_foundation.`
  );
  check(
    !/INSERT\s+INTO\s+public\.voice_agent_configs/i.test(fnBody) || /'08031008500'/.test(fnBody),
    `Latest set_initial_trial_plan (${latestTrialPlan.file}) must delegate voice_agent_configs to sync_onboarding_foundation or use '08031008500'.`
  );
}

const latestActivateSub = findLatestMigrationDefining(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.activate_saas_subscription\b/i);
check(Boolean(latestActivateSub), "Missing public.activate_saas_subscription definition in migrations.");
if (latestActivateSub) {
  const fnBody = extractFunctionBody(latestActivateSub.content, "public.activate_saas_subscription");
  check(
    /private\.sync_onboarding_foundation/i.test(fnBody),
    `Latest activate_saas_subscription (${latestActivateSub.file}) MUST invoke private.sync_onboarding_foundation.`
  );
}

const latestSyncFoundation = findLatestMigrationDefining(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+private\.sync_onboarding_foundation\b/i);
check(Boolean(latestSyncFoundation), "Missing private.sync_onboarding_foundation definition in migrations.");
if (latestSyncFoundation) {
  const fnBody = extractFunctionBody(latestSyncFoundation.content, "private.sync_onboarding_foundation");
  check(
    /'08031008500'/.test(fnBody),
    `Latest sync_onboarding_foundation (${latestSyncFoundation.file}) must preserve shared Plivo DID '08031008500'.`
  );
  check(
    /ai_agent_profiles/i.test(fnBody) && /rag_knowledge_items/i.test(fnBody),
    `Latest sync_onboarding_foundation (${latestSyncFoundation.file}) must auto-activate AI Appointment Concierge and starter FAQs.`
  );
}

// Guard against writing non-existent top-level voice_agent_configs columns in new migrations (>= 2026123108)
for (const file of migFiles.filter((f) => f >= "2026123108")) {
  const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
  const voiceWrites = sql.match(/(?:INSERT\s+INTO|UPDATE)\s+public\.voice_agent_configs[\s\S]{0,600}(?:ON\s+CONFLICT|WHERE)/gi) || [];
  for (const w of voiceWrites) {
    check(
      !/\breceptionist_phone\s*=|\(\s*[^)]*\breceptionist_phone\b/i.test(w),
      `${file} writes non-existent top-level column receptionist_phone on voice_agent_configs (use emergency_fallback_number + _persona_settings).`
    );
  }
}

const latestLocationLimit = findLatestMigrationDefining(/CREATE\s+OR\s+REPLACE\s+FUNCTION\s+public\.enforce_location_plan_limit\b/i);
check(Boolean(latestLocationLimit), "Missing public.enforce_location_plan_limit definition in migrations.");
if (latestLocationLimit) {
  check(
    /location_type.*'chamber'/i.test(latestLocationLimit.content),
    `Latest enforce_location_plan_limit (${latestLocationLimit.file}) must distinguish OPD 'chamber' rooms from physical branches.`
  );
}

// 2. Shared single-source guards across Next.js & Edge Functions
const trialPlanRoute = read("app/api/onboarding/trial-plan/route.ts");
check(
  /resolveSharedPlivoDid/.test(trialPlanRoute) && /virtual_number:\s*assignedDid/.test(trialPlanRoute),
  "app/api/onboarding/trial-plan/route.ts must persist resolveSharedPlivoDid() into voice_agent_configs.virtual_number."
);
check(
  /whatsapp_booking_settings/.test(trialPlanRoute),
  "app/api/onboarding/trial-plan/route.ts must ensure whatsapp_booking_settings is activated for WhatsApp plans."
);

const agentsPage = read("app/app/agents/page.tsx");
check(
  /resolveSharedPlivoDid/.test(agentsPage) && /_persona_settings/.test(agentsPage),
  "app/app/agents/page.tsx must unpack _persona_settings and resolve Plivo DID so active clinics do not get trapped in setup wizard."
);

const guardLib = read("lib/whatsapp-staging-guard.ts");
check(
  /auth\.synthycon\.com/.test(guardLib) && /targetEnv\s*===\s*"production"/.test(guardLib),
  "lib/whatsapp-staging-guard.ts must route custom domain / TARGET_ENV=production callbacks to PROD_CALLBACK_URL."
);
check(
  /isWhatsAppStagingAllowed[\s\S]{0,1200}auth\.synthycon\.com/.test(guardLib),
  "isWhatsAppStagingAllowed() must allow auth.synthycon.com alongside dwkwxrcuycsqiviozgtl.supabase.co in production."
);

const progressRoute = read("app/api/onboarding/progress/route.ts");
check(
  !progressRoute.includes('select("bot_name, primary_language'),
  "app/api/onboarding/progress/route.ts must not query dropped top-level voice_agent_configs columns."
);

for (const waRoute of ["app/api/whatsapp/embedded-signup/route.ts", "app/api/whatsapp/register/route.ts"]) {
  const src = read(waRoute);
  check(
    /safePortalBase/.test(src) || /\^https:\\\/\\\//.test(src),
    `${waRoute} must sanitize patient_portal_base_url to https:// before upserting whatsapp_booking_settings.`
  );
}

const conciergeFn = read("supabase/functions/whatsapp-booking-concierge/index.ts");
check(
  !/booking_pages"\)\.upsert\(\{[\s\S]{0,160}\btitle:/.test(conciergeFn),
  "whatsapp-booking-concierge must use booking_pages.headline (not non-existent column title)."
);

const stdTemplates = read("supabase/functions/whatsapp-management/standard_templates.ts");
check(
  !/whatsapp_booking_settings"[\s\S]{0,350}ignoreDuplicates:\s*true/.test(stdTemplates),
  "standard_templates.ts seedDefaultBookingConcierge must not skip enabling existing whatsapp_booking_settings rows via ignoreDuplicates."
);
check(
  /campaigns_broadcast/.test(stdTemplates) && /payment_options_voice/.test(stdTemplates),
  "standard_templates.ts must gate marketing & voice templates by clinic plan/features."
);

const waWebhook = read("supabase/functions/whatsapp-webhook/index.ts");
check(
  /whatsapp-booking-concierge/.test(waWebhook) && /message_template_status_update/.test(waWebhook),
  "whatsapp-webhook/index.ts must invoke whatsapp-booking-concierge directly and handle message_template_status_update."
);

const registerRoute = read("app/api/whatsapp/register/route.ts");
check(
  /syncClinicStandardTemplates/.test(registerRoute),
  "app/api/whatsapp/register/route.ts must call syncClinicStandardTemplates after Meta number registration."
);

const liveCard = read("components/onboarding/LiveClinicSuiteCard.tsx");
check(
  !/whatsappConnected[\s\S]{0,120}>\s*Live\s*</.test(liveCard),
  "LiveClinicSuiteCard must not label unverified connected state as Live."
);

if (errors.length > 0) {
  console.error("\n❌ RELEASE DISCIPLINE CHECK FAILED:");
  for (const e of errors) console.error(" -", e);
  process.exit(1);
}

console.log("✅ [Release Discipline] All SQL RPC contracts, single-source syncs, and schema invariants passed.");
