import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  COPILOT_ACTIONS_CATALOG,
  behaviorBadgeLabel,
  filterCatalogActionsForRole,
} from "../lib/copilot/actions-catalog";

test("COPILOT_ACTIONS_CATALOG matches all 28 live propose_* tools with zero duplicates", () => {
  const clinicSrc = readFileSync(path.join(process.cwd(), "lib/copilot/clinic-tools.ts"), "utf8");
  const extendedSrc = readFileSync(path.join(process.cwd(), "lib/copilot/extended-tools.ts"), "utf8");
  const livePropose = new Set(
    [...`${clinicSrc}\n${extendedSrc}`.matchAll(/name:\s*"(propose_[a-z0-9_]+)"/g)].map((m) => m[1])
  );
  const catalogNames = COPILOT_ACTIONS_CATALOG.map((a) => a.toolName);
  const catalogSet = new Set(catalogNames);

  assert.equal(catalogNames.length, 28);
  assert.equal(catalogSet.size, 28);
  assert.equal(livePropose.size, 28);
  for (const live of livePropose) {
    assert.ok(catalogSet.has(live), `Missing live propose tool in catalog: ${live}`);
  }
});

test("filterCatalogActionsForRole strictly enforces owner, admin, member, and visiting doctor scopes", () => {
  const owner = filterCatalogActionsForRole({ role: "owner" });
  const admin = filterCatalogActionsForRole({ role: "admin" });
  const member = filterCatalogActionsForRole({ role: "member" });
  const visiting = filterCatalogActionsForRole({ role: "owner", isVisitingDoctorOnly: true });

  assert.equal(owner.length, 28);
  assert.equal(admin.some((a) => a.toolName === "propose_payment_or_refund"), false);
  assert.equal(admin.some((a) => a.toolName === "propose_toggle_service_control"), false);
  assert.equal(member.some((a) => a.minRole === "admin" || a.minRole === "owner"), false);
  assert.ok(member.some((a) => a.toolName === "propose_walk_in_token"));
  assert.equal(visiting.some((a) => !a.doctorAllowed), false);
  assert.ok(visiting.some((a) => a.toolName === "propose_opd_delay"));
  assert.equal(visiting.some((a) => a.toolName === "propose_payment_or_refund"), false);
});

test("catalog labels match real server execution behavior honestly", () => {
  const byName = new Map(COPILOT_ACTIONS_CATALOG.map((a) => [a.toolName, a]));
  assert.equal(byName.get("propose_gbp_review_reply")?.behavior, "draft_only");
  assert.equal(byName.get("propose_recall_or_review_campaign")?.behavior, "draft_only");
  assert.equal(byName.get("propose_send_patient_message")?.behavior, "handoff_only");
  assert.equal(byName.get("propose_geo_or_report_action")?.behavior, "link_only");
  assert.equal(byName.get("propose_manage_voice_reminder")?.behavior, "unavailable");
  assert.match(byName.get("propose_knowledge_or_fee_update")?.summary ?? "", /Owner or Admin/i);

  assert.equal(behaviorBadgeLabel("confirm_execute"), "Preview first");
  assert.equal(behaviorBadgeLabel("draft_only"), "Draft only");
  assert.equal(behaviorBadgeLabel("handoff_only"), "Handoff note");
  assert.equal(behaviorBadgeLabel("link_only"), "Link only");
  assert.equal(behaviorBadgeLabel("unavailable"), "Unavailable");
});

test("Wave 3 shell source hygiene: zero Sparkles/Bot/em-dash, focus trap, copilotAllowed guard, empty review strip", () => {
  const files = [
    "lib/copilot/actions-catalog.ts",
    "components/copilot/actions-catalog-modal.tsx",
    "components/dashboard/ai-command-home.tsx",
  ];
  for (const rel of files) {
    const src = readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.doesNotMatch(src, /\bSparkles\b|\bBot\b/, `Forbidden icon in ${rel}`);
    assert.doesNotMatch(src, /\u2014/, `Em-dash found in ${rel}`);
  }

  const modalSrc = readFileSync(path.join(process.cwd(), "components/copilot/actions-catalog-modal.tsx"), "utf8");
  assert.match(modalSrc, /canOpenInlineGoals/);
  assert.match(modalSrc, /action\.behavior !== "unavailable"/);
  assert.match(modalSrc, /openerRef\.current\?\.focus\(\)/);
  assert.match(modalSrc, /ev\.key === "Tab"/);

  const aiHomeSrc = readFileSync(path.join(process.cwd(), "components/dashboard/ai-command-home.tsx"), "utf8");
  assert.match(aiHomeSrc, /if \(!copilotAllowed\) return;/);
  assert.match(aiHomeSrc, /All clear: 0 items need review right now\./);
});
