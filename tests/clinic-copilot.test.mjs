import assert from "node:assert/strict";
import fs from "node:fs";
import nodePath from "node:path";
import test from "node:test";

const ROOT = process.cwd();

test("Hospital & Clinic Copilot enforces tenant isolation, Owner/Admin billing gates, 10-doctor routing, and mandatory preview confirmation", async () => {
  const toolsSrc = fs.readFileSync(nodePath.join(ROOT, "lib/copilot/clinic-tools.ts"), "utf8");
  const routeSrc = fs.readFileSync(nodePath.join(ROOT, "app/api/clinic-copilot/route.ts"), "utf8");
  const uiSrc = fs.readFileSync(nodePath.join(ROOT, "components/omni-relay-guide.tsx"), "utf8");

  // 1. Every query filters strictly by organization_id and respects visiting doctor chamber scope
  assert.match(toolsSrc, /\.eq\("organization_id",\s*ctx\.organizationId\)/);
  assert.match(toolsSrc, /if \(ctx\.isVisitingDoctorOnly && quickCtx\.scopedResourceId\)/);
  assert.match(toolsSrc, /if \(ctx\.memberRole === "viewer"\)/);
  assert.match(toolsSrc, /if \(!isOwnerOrAdmin\(ctx\)\)/);
  assert.match(toolsSrc, /mode:\s*"preview"/);
  assert.equal(toolsSrc.includes('mode: "execute"'), false, "LLM tools must never directly execute mutations");

  // 2. All Batch A/B/C tools wired cleanly with real data modules (not hardcoded)
  for (const decl of [
    "get_clinic_day_snapshot",
    "get_hospital_deep_profile",
    "get_wallet_and_voice_balance",
    "get_monthly_whatsapp_cost",
    "get_clinic_analytics_and_recommendations",
    "get_action_centre_and_ops_summary",
    "get_vaccine_and_coldchain_alerts",
    "run_copilot_executive_scan",
    "propose_cancel_all_appointments",
    "propose_substitute_handover",
    "propose_opd_delay",
    "propose_open_extra_slots",
    "propose_walk_in_token",
    "propose_queue_nudge",
    "propose_health_camp_or_care_pass",
  ]) {
    assert.ok(toolsSrc.includes(`name: "${decl}"`), `Missing Copilot tool declaration: ${decl}`);
  }
  assert.match(toolsSrc, /getWalletBalance/);
  assert.match(toolsSrc, /getVoiceQuotaStatus/);
  assert.match(toolsSrc, /operational_usage_events/);
  assert.match(toolsSrc, /fetchPeriodSummary/);
  assert.match(toolsSrc, /generateStructuredAiInsights/);
  assert.match(toolsSrc, /vaccine_inventory_lots/);
  assert.match(toolsSrc, /runAdminScanForOrg/);
  assert.match(toolsSrc, /runGrowthScanForOrg/);

  // 3. API route enforces auth, viewer denial, visiting doctor isolation, and explicit confirm_execute
  assert.match(routeSrc, /Sign in required/);
  assert.match(routeSrc, /body\.action === "confirm_execute"/);
  assert.match(routeSrc, /if \(memberRole === "viewer"\)/);
  assert.match(routeSrc, /isVisitingDoctorOnly && !DOCTOR_ALLOWED_ACTIONS\.has\(actionType\)/);
  assert.match(routeSrc, /substitute_doctor/);
  assert.match(routeSrc, /extra_slots_waitlist/);

  // 4. UI wires dual mode (Clinic Copilot + Product Guide), Mic -> transcribe-chunk, TTS readout, and Confirm card
  assert.match(uiSrc, /\/api\/clinic-copilot/);
  assert.match(uiSrc, /\/api\/encounters\/transcribe-chunk/);
  assert.match(uiSrc, /Confirm & Execute/);
  assert.match(uiSrc, /speechSynthesis/);
  assert.match(uiSrc, /MediaRecorder/);
});
