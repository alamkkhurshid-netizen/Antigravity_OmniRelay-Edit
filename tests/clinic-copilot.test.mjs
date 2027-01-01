import assert from "node:assert/strict";
import fs from "node:fs";
import nodePath from "node:path";
import test from "node:test";
import {
  markCopilotProposalConsumed,
  signCopilotProposal,
  verifyCopilotProposal,
} from "../lib/copilot/proposal-token.ts";
import { normalizeConsultationLanguageCode } from "../lib/encounters/mom-types.ts";

const ROOT = process.cwd();

test("HMAC Copilot proposal signing blocks tampering, cross-tenant replay, expiration, and double execution", () => {
  process.env.COPILOT_PROPOSAL_SECRET = "test-copilot-hmac-signing-secret-2026";

  const token = signCopilotProposal({
    organizationId: "org-hospital-1",
    userId: "user-admin-1",
    actionType: "emergency_leave",
    payload: { resourceId: "doc-a", date: "2026-12-27", shift: "full_day" },
    idempotencyKey: "key-doc-a-1",
  });

  // 1. Valid verification succeeds
  const valid = verifyCopilotProposal({
    token,
    expectedOrganizationId: "org-hospital-1",
    expectedUserId: "user-admin-1",
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.actionType, "emergency_leave");
    assert.equal(valid.data.payload.resourceId, "doc-a");
  }

  // 2. Signature tampering rejected
  const [bodyPart, sigPart] = token.split(".");
  const tamperedToken = `${bodyPart}.${sigPart.slice(0, -1)}${sigPart.endsWith("A") ? "B" : "A"}`;
  const tamperedRes = verifyCopilotProposal({
    token: tamperedToken,
    expectedOrganizationId: "org-hospital-1",
    expectedUserId: "user-admin-1",
  });
  assert.equal(tamperedRes.ok, false);

  // 3. Cross-tenant or cross-user replay rejected
  const crossTenant = verifyCopilotProposal({
    token,
    expectedOrganizationId: "org-hospital-2",
    expectedUserId: "user-admin-1",
  });
  assert.equal(crossTenant.ok, false);

  const crossUser = verifyCopilotProposal({
    token,
    expectedOrganizationId: "org-hospital-1",
    expectedUserId: "user-reception-9",
  });
  assert.equal(crossUser.ok, false);

  // 4. Expired token rejected
  const expiredToken = signCopilotProposal({
    organizationId: "org-hospital-1",
    userId: "user-admin-1",
    actionType: "opd_delay",
    payload: { delayMinutes: 30 },
    idempotencyKey: "key-expired",
    ttlMs: -5000,
  });
  const expiredRes = verifyCopilotProposal({
    token: expiredToken,
    expectedOrganizationId: "org-hospital-1",
    expectedUserId: "user-admin-1",
  });
  assert.equal(expiredRes.ok, false);

  // 5. Consumed single-use replay rejected
  markCopilotProposalConsumed("org-hospital-1", "key-doc-a-1");
  const replayed = verifyCopilotProposal({
    token,
    expectedOrganizationId: "org-hospital-1",
    expectedUserId: "user-admin-1",
  });
  assert.equal(replayed.ok, false);
});

test("Voice STT language normalization accepts UI code 'en' and endpoint allows Visiting Doctors", () => {
  assert.equal(normalizeConsultationLanguageCode("en"), "en");

  const sttSrc = fs.readFileSync(nodePath.join(ROOT, "app/api/encounters/transcribe-chunk/route.ts"), "utf8");
  assert.match(sttSrc, /getWorkspace/);
  assert.match(sttSrc, /isVisitingDoctorOnly/);

  const uiSrc = fs.readFileSync(nodePath.join(ROOT, "components/omni-relay-guide.tsx"), "utf8");
  assert.match(uiSrc, /form\.append\("language",\s*"en"\)/);
  assert.match(uiSrc, /proposalToken:\s*proposal\.proposalToken/);
  assert.match(uiSrc, /json\.ok === false/);
});

test("All P0 schema fixes, object fetchPeriodSummary call, fail-closed Visiting Doctor guard, and Stage 2 tools hold", () => {
  const toolsSrc = fs.readFileSync(nodePath.join(ROOT, "lib/copilot/clinic-tools.ts"), "utf8");
  const engineSrc = fs.readFileSync(nodePath.join(ROOT, "lib/quick-actions/engine.ts"), "utf8");
  const qaRouteSrc = fs.readFileSync(nodePath.join(ROOT, "app/api/quick-actions/route.ts"), "utf8");
  const growthSrc = fs.readFileSync(nodePath.join(ROOT, "lib/agents/growth-scanner.ts"), "utf8");
  const copilotRouteSrc = fs.readFileSync(nodePath.join(ROOT, "app/api/clinic-copilot/route.ts"), "utf8");

  // Fixed schema references
  assert.match(toolsSrc, /batch_lot_number,\s*expiry_date,\s*doses_remaining/);
  assert.match(toolsSrc, /\.in\("status",\s*\["due",\s*"scheduled",\s*"overdue"\]\)/);
  assert.match(toolsSrc, /\.from\("rag_knowledge_items"\)/);
  assert.match(toolsSrc, /\.eq\("status",\s*"approved"\)/);
  assert.match(toolsSrc, /google_maps_url/);
  assert.equal(toolsSrc.includes("rag_knowledge_sources"), false);
  assert.equal(toolsSrc.includes("operational_billing_enabled"), false);
  assert.equal(growthSrc.includes('.select("id, name, category")'), false);
  assert.match(engineSrc, /\.from\("clinic_departments"\)/);

  // Fixed Stage 2 schema references
  assert.match(toolsSrc, /select\("id, contact_phone, outcome/);
  assert.match(toolsSrc, /\.eq\("org_id",\s*ctx\.organizationId\)/);
  assert.match(toolsSrc, /select\("id, reviewer_name, rating, review_text/);
  assert.match(toolsSrc, /select\("id, campaign_name, status, created_at"\)/);
  assert.match(toolsSrc, /formatLocationAddress/);
  assert.match(copilotRouteSrc, /queueDoctorWhatsAppMessage/);

  // Fixed object signature on fetchPeriodSummary
  assert.match(toolsSrc, /fetchPeriodSummary\(\{\s*supabase:\s*ctx\.admin/);

  // Strict RBAC on both Quick Actions and Copilot confirm_execute
  assert.match(qaRouteSrc, /ADMIN_ONLY_ACTIONS/);
  assert.match(copilotRouteSrc, /verifyCopilotProposal/);
  assert.match(copilotRouteSrc, /ADMIN_ONLY_COPILOT_ACTIONS/);
  assert.match(copilotRouteSrc, /preferredModel:\s*"gemini-flash-latest"/);
  assert.equal(copilotRouteSrc.includes("thinkingBudget: 0"), false);

  // Fail-closed Visiting Doctor guard
  assert.match(engineSrc, /if \(isVisitingDoctorOnly && !ctx\.scopedResourceId\)/);
  assert.match(toolsSrc, /if \(ctx\.isVisitingDoctorOnly && !entities\.scopedResourceId\)/);
});
