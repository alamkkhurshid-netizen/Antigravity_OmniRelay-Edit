import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Admin Agent & Growth Officer migration, scanners, atomic executors, and RAG updates hold", async () => {
  const migration = readFileSync(
    new URL("../supabase/migrations/20261225150000_admin_growth_agent_ecosystem.sql", import.meta.url),
    "utf8"
  );
  assert.match(migration, /CREATE TABLE IF NOT EXISTS public\.patient_touchbase_logs/);
  assert.match(migration, /idx_ai_agent_drafts_active_dedupe/);
  assert.match(migration, /'processing'/);
  assert.match(migration, /morning_brief_enabled/);

  const adminScanner = readFileSync(new URL("../lib/agents/admin-scanner.ts", import.meta.url), "utf8");
  for (const action of [
    "admin_collision_reschedule",
    "admin_same_day_nudge",
    "admin_unbooked_inquiry_recovery",
    "admin_waitlist_fill",
    "admin_clinical_backlog",
    "admin_channel_wallet_guard",
  ]) {
    assert.match(adminScanner, new RegExp(action));
  }
  assert.match(adminScanner, /sendApprovedWhatsAppTemplate/);
  assert.match(adminScanner, /from\("operational_events"\)/);
  assert.doesNotMatch(adminScanner, /from\("team_audit_events"\)/);
  assert.match(adminScanner, /\[missed_pre_connect\]/);

  const growthScanner = readFileSync(new URL("../lib/agents/growth-scanner.ts", import.meta.url), "utf8");
  for (const action of [
    "growth_post_visit_ladder",
    "growth_missed_visit_winback",
    "growth_gbp_review_replies",
    "growth_geo_visibility_post",
    "growth_repeat_lab_recall",
    "growth_vitals_inactivity",
  ]) {
    assert.match(growthScanner, new RegExp(action));
  }
  assert.match(growthScanner, /validateZeroPhiReviewReply/);
  assert.match(growthScanner, /upcomingPatientIds/);
  assert.match(growthScanner, /\.from\("communication_opt_outs"\)\s*\.select\("address"\)/);
  assert.doesNotMatch(growthScanner, /phone_e164[\s\S]{0,80}communication_opt_outs|communication_opt_outs[\s\S]{0,80}phone_e164/);
  assert.match(growthScanner, /\.from\("patient_care_plans"\)\s*\.select\("id, patient_id, title, goal/);
  assert.doesNotMatch(growthScanner, /from\("patient_care_plans"\)[\s\S]{0,120}goal_title/);

  const actionsTs = readFileSync(new URL("../app/app/action-centre/actions.ts", import.meta.url), "utf8");
  assert.match(actionsTs, /status:\s*"processing"/);
  assert.match(actionsTs, /eq\("status",\s*"pending_approval"\)/);
  assert.match(actionsTs, /sendApprovedWhatsAppTemplate/);
  assert.match(actionsTs, /patient_touchbase_logs/);
  assert.match(actionsTs, /gbp_connections/);
  assert.match(actionsTs, /validateZeroPhiReviewReply/);

  const upsell = readFileSync(new URL("../app/app/agents/premium-upsell.tsx", import.meta.url), "utf8");
  assert.match(upsell, /\/api\/agents\/admin\/scan/);
  assert.match(upsell, /\/api\/agents\/growth\/scan/);
  assert.match(upsell, /\/api\/agents\/cto-bot/);

  const router = readFileSync(new URL("../app/api/agents/router/route.ts", import.meta.url), "utf8");
  assert.match(router, /match_rag_knowledge_chunks/);
  assert.doesNotMatch(router, /match_documents/);

  const ctoBot = readFileSync(new URL("../app/api/agents/cto-bot/route.ts", import.meta.url), "utf8");
  assert.match(ctoBot, /fetchWithGeminiFallback/);
  assert.doesNotMatch(ctoBot, /gemini-1\.5-/);

  const growthCron = readFileSync(new URL("../app/api/cron/growth-officer/route.ts", import.meta.url), "utf8");
  assert.match(growthCron, /fetchWithGeminiFallback/);
  assert.doesNotMatch(growthCron, /gemini-1\.5-/);

  const nixtioHome = readFileSync(new URL("../components/patient-v3/NixtioHome.tsx", import.meta.url), "utf8");
  assert.match(nixtioHome, /Report Watchlist/);
  assert.match(nixtioHome, /flaggedMarkers/);
  assert.doesNotMatch(nixtioHome, /status === "borderline"/);

  const remindersCron = readFileSync(new URL("../app/api/cron/reminders/route.ts", import.meta.url), "utf8");
  assert.match(remindersCron, /runAdminScanForOrg/);
  assert.match(remindersCron, /runGrowthScanForOrg/);
  assert.match(remindersCron, /premium_admin_agent_active/);
  assert.match(remindersCron, /checkFeatureEntitlement/);

  const { OMNIRELAY_MASTER_KNOWLEDGE, searchMasterKnowledge } = await import(
    "../lib/omni-relay-knowledge-corpus.ts"
  );
  assert.ok(OMNIRELAY_MASTER_KNOWLEDGE.some((c) => c.id === "admin-agent-watchdog"));
  assert.ok(OMNIRELAY_MASTER_KNOWLEDGE.some((c) => c.id === "growth-officer-lifecycle"));
  assert.ok(OMNIRELAY_MASTER_KNOWLEDGE.some((c) => c.id === "care-pass-vitals-lab-loop"));
  assert.ok(searchMasterKnowledge("uric acid hba1c vitals day 30").length > 0);

  const voiceWebhook = readFileSync(new URL("../app/api/webhooks/voice/route.ts", import.meta.url), "utf8");
  assert.match(voiceWebhook, /case "call\.missed"/);
  assert.match(voiceWebhook, /queueVoiceCallbackFollowup/);
  assert.match(voiceWebhook, /data\?\.caller_phone \|\| data\?\.contact_phone/);
  assert.doesNotMatch(voiceWebhook, /from\("patient_care_tasks"\)[\s\S]{0,250}notes:/);
  assert.doesNotMatch(voiceWebhook, /from\("patient_care_tasks"\)[\s\S]{0,250}status:\s*"pending"/);
});
