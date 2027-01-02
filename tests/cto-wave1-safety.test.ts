import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  resolveActiveOrgScope,
  canPerformEncounterAction,
  fetchActiveOrgScope,
  type AgentMembershipRow,
  type DoctorClinicLinkRow,
} from "../lib/workspace-scope";
import {
  lookupKnownOperationalError,
  tryInstantAlertExplanation,
} from "../lib/copilot/error-explainer";

test("resolveActiveOrgScope: rejects invalid, revoked, blank userId, and null org IDs without fallback", () => {
  const agentRows: AgentMembershipRow[] = [
    { organization_id: "org-a", extra: { role: "owner", status: "active" } },
    { organization_id: "org-revoked", extra: { role: "admin", status: "suspended" } },
    { organization_id: null, extra: { role: "owner", status: "active" } },
  ];

  const blankUser = resolveActiveOrgScope({
    userId: "   ",
    requestedOrgId: "org-a",
    agentRows,
    doctorLinks: [],
  });
  assert.equal(blankUser.ok, false);
  assert.equal(blankUser.reason, "denied_unauthenticated");

  const nullOrg = resolveActiveOrgScope({
    userId: "user-1",
    requestedOrgId: "null",
    agentRows,
    doctorLinks: [],
  });
  assert.equal(nullOrg.ok, false);
  assert.equal(nullOrg.reason, "denied_invalid_requested_org");

  const invalid = resolveActiveOrgScope({
    userId: "user-1",
    requestedOrgId: "org-other",
    agentRows,
    doctorLinks: [],
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.reason, "denied_invalid_requested_org");
  assert.equal(invalid.activeOrgId, null);

  const revoked = resolveActiveOrgScope({
    userId: "user-1",
    requestedOrgId: "org-revoked",
    agentRows,
    doctorLinks: [],
  });
  assert.equal(revoked.ok, false);
  assert.equal(revoked.reason, "denied_revoked_or_inactive");
});

test("resolveActiveOrgScope: picks highest recognized role in same org, handles casing, denies unknown role", () => {
  const r1 = resolveActiveOrgScope({
    userId: "u1",
    requestedOrgId: "ORG-A",
    agentRows: [
      { organization_id: "org-a", extra: { role: "member", status: "active" } },
      { organization_id: "org-a", extra: { role: "owner", status: "active" } },
    ],
    doctorLinks: [],
  });
  const r2 = resolveActiveOrgScope({
    userId: "u1",
    requestedOrgId: "org-a",
    agentRows: [
      { organization_id: "org-a", extra: { role: "owner", status: "active" } },
      { organization_id: "org-a", extra: { role: "member", status: "active" } },
    ],
    doctorLinks: [],
  });
  assert.equal(r1.ok, true);
  assert.equal(r1.roleInActiveOrg, "owner");
  assert.equal(r2.roleInActiveOrg, "owner");

  const unknownRole = resolveActiveOrgScope({
    userId: "u1",
    requestedOrgId: "org-a",
    agentRows: [{ organization_id: "org-a", extra: { role: "readonly_auditor", status: "active" } }],
    doctorLinks: [],
  });
  assert.equal(unknownRole.ok, false);
  assert.equal(unknownRole.reason, "denied_revoked_or_inactive");
});

test("resolveActiveOrgScope: dual-role user switching Org A (admin) -> Org B (visiting doctor) stays strictly scoped", () => {
  const agentRows: AgentMembershipRow[] = [
    { organization_id: "org-a", extra: { role: "admin", status: "active" } },
  ];
  const doctorLinks: DoctorClinicLinkRow[] = [
    { organization_id: "org-a", resource_id: "res-a", status: "active" },
    { organization_id: "org-b", resource_id: "res-b", status: "active" },
  ];

  const orgA = resolveActiveOrgScope({
    userId: "user-1",
    requestedOrgId: "org-a",
    agentRows,
    doctorLinks,
  });
  assert.equal(orgA.ok, true);
  assert.equal(orgA.reason, "ok_dual_role");
  assert.equal(orgA.roleInActiveOrg, "admin");
  assert.equal(orgA.isVisitingDoctorInActiveOrg, false);
  assert.deepEqual(orgA.activeDoctorResourceIds, ["res-a"]);

  const orgB = resolveActiveOrgScope({
    userId: "user-1",
    requestedOrgId: "org-b",
    agentRows,
    doctorLinks,
  });
  assert.equal(orgB.ok, true);
  assert.equal(orgB.reason, "ok_visiting_doctor");
  assert.equal(orgB.roleInActiveOrg, null);
  assert.equal(orgB.isVisitingDoctorInActiveOrg, true);
  assert.deepEqual(orgB.activeDoctorResourceIds, ["res-b"]);
  assert.equal(canPerformEncounterAction({ scope: orgB, action: "clinic_financials" }).allowed, false);
  assert.equal(canPerformEncounterAction({ scope: orgB, action: "view_queue", targetResourceId: "res-a" }).allowed, false);
  assert.equal(canPerformEncounterAction({ scope: orgB, action: "issue_prescription", targetResourceId: "res-b" }).allowed, true);
});

test("resolveActiveOrgScope: handles >20 memberships without truncating requested org", () => {
  const agentRows: AgentMembershipRow[] = Array.from({ length: 25 }, (_, i) => ({
    organization_id: `org-${i + 1}`,
    extra: { role: "member", status: "active" },
  }));
  const scope = resolveActiveOrgScope({
    userId: "user-25",
    requestedOrgId: "org-25",
    agentRows,
    doctorLinks: [],
  });
  assert.equal(scope.ok, true);
  assert.equal(scope.activeOrgId, "org-25");
  assert.equal(scope.roleInActiveOrg, "member");
});

test("fetchActiveOrgScope: short-circuits blank userId and sanitizes DB error messages", async () => {
  let called = false;
  const mockSupa = {
    from: () => {
      called = true;
      return {
        select: () => ({
          eq: function () {
            return this;
          },
          then: (res: (v: unknown) => unknown) =>
            res({ data: null, error: { message: "secret_pg_constraint_name" } }),
        }),
      };
    },
  } as unknown as Parameters<typeof fetchActiveOrgScope>[0]["supabase"];

  const blank = await fetchActiveOrgScope({
    supabase: mockSupa,
    userId: "   ",
    doctorProfileId: null,
  });
  assert.equal(blank.ok, false);
  assert.equal(blank.reason, "denied_unauthenticated");
  assert.equal(called, false);

  await assert.rejects(
    () =>
      fetchActiveOrgScope({
        supabase: mockSupa,
        userId: "u1",
        doctorProfileId: null,
      }),
    (err: unknown) => {
      const msg = (err as Error).message;
      assert.equal(msg, "Unable to verify workspace permissions right now.");
      assert.doesNotMatch(msg, /secret_pg_constraint_name/);
      return true;
    }
  );
});

test("canPerformEncounterAction: separates reception, owner, visiting doctor, and solo-doctor opt-in", () => {
  const reception = resolveActiveOrgScope({
    userId: "rec-1",
    requestedOrgId: "org-1",
    agentRows: [{ organization_id: "org-1", extra: { role: "member", status: "active" } }],
    doctorLinks: [],
  });
  assert.equal(canPerformEncounterAction({ scope: reception, action: "collect_visit_fee" }).allowed, true);
  assert.equal(canPerformEncounterAction({ scope: reception, action: "view_documents", targetResourceId: "res-1" }).allowed, false);
  assert.equal(canPerformEncounterAction({ scope: reception, action: "issue_prescription", targetResourceId: "res-1" }).allowed, false);
  assert.equal(canPerformEncounterAction({ scope: reception, action: "clinic_financials" }).allowed, false);

  const doctor = resolveActiveOrgScope({
    userId: "doc-1",
    requestedOrgId: "org-1",
    agentRows: [],
    doctorLinks: [{ organization_id: "org-1", resource_id: "res-1", status: "active" }],
  });
  assert.equal(canPerformEncounterAction({ scope: doctor, action: "collect_visit_fee", targetResourceId: "res-1" }).allowed, false);
  assert.equal(
    canPerformEncounterAction({
      scope: doctor,
      action: "collect_visit_fee",
      targetResourceId: "res-1",
      soloDoctorCollectionEnabled: true,
    }).allowed,
    true
  );
  assert.equal(
    canPerformEncounterAction({
      scope: doctor,
      action: "collect_visit_fee",
      targetResourceId: "res-other",
      soloDoctorCollectionEnabled: true,
    }).allowed,
    false
  );
  assert.equal(canPerformEncounterAction({ scope: doctor, action: "clinic_financials" }).allowed, false);

  const ownerNoDoc = resolveActiveOrgScope({
    userId: "own-1",
    requestedOrgId: "org-1",
    agentRows: [{ organization_id: "org-1", extra: { role: "owner", status: "active" } }],
    doctorLinks: [],
  });
  assert.equal(canPerformEncounterAction({ scope: ownerNoDoc, action: "clinic_financials" }).allowed, true);
  assert.equal(canPerformEncounterAction({ scope: ownerNoDoc, action: "issue_prescription", targetResourceId: "res-1" }).allowed, false);
});

test("error-explainer: CARRIER_EXHAUSTION returns ₹0 instant explanation and rejects prototype keys", () => {
  assert.equal(lookupKnownOperationalError("whatsapp_delivery", "constructor"), null);
  assert.equal(lookupKnownOperationalError("whatsapp_delivery", "__proto__"), null);
  assert.equal(lookupKnownOperationalError("whatsapp_delivery", "toString"), null);

  const direct = lookupKnownOperationalError("voice_carrier_recovery", "CARRIER_EXHAUSTION");
  assert.ok(direct);
  assert.equal(direct.suggestedPath, "/app/operations");

  const instant = tryInstantAlertExplanation({
    question: "Outbound call cascade exhausted across Exotel and Plivo.",
    isExplainAlert: false,
  });
  assert.ok(instant);
  assert.equal(instant.code, "CARRIER_EXHAUSTION");
  assert.match(instant.replyText, /Exotel and Plivo/i);
});

test("quick-actions engine fails closed before mutating appointments/reminders and guards partial retry", () => {
  const engineSrc = readFileSync(path.join(process.cwd(), "lib/quick-actions/engine.ts"), "utf8");
  const copilotRouteSrc = readFileSync(path.join(process.cwd(), "app/api/clinic-copilot/route.ts"), "utf8");

  const haltIdx = engineSrc.indexOf("if (!calendarUpdated) {");
  const apptUpdIdx = engineSrc.indexOf('from("appointments")\n        .update({ status: "rescheduling_required"') !== -1
    ? engineSrc.indexOf('from("appointments")\n        .update({ status: "rescheduling_required"')
    : engineSrc.indexOf('.update({ status: "rescheduling_required"');
  const remUpdIdx = engineSrc.indexOf('from("reminder_events")');
  assert.ok(haltIdx > 0 && apptUpdIdx > haltIdx, "calendarUpdated fail-closed guard must run before appointment updates");
  assert.ok(remUpdIdx > apptUpdIdx, "reminder_events cancel must run strictly after appointments update");
  assert.match(engineSrc, /const priorPartialAfterCalendar =/);
  assert.match(engineSrc, /if \(priorSummary\?\.ok !== false \|\| priorSummary\?\.calendarUpdated === true\)/);
  assert.match(engineSrc, /const isDryRun = process\.env\.COPILOT_QUICK_ACTION_DRY_RUN === "true"/);
  assert.match(engineSrc, /ok: !reminderCancelFailed/);
  assert.match(engineSrc, /\{ error: remErr \}/);
  assert.match(copilotRouteSrc, /Confirmation tokens are intentionally single-use/);
});

test("floating guide pill mirrors dataset.aiHomeActive to avoid next/dynamic race on /app", () => {
  const guide = readFileSync(path.join(process.cwd(), "components/omni-relay-guide.tsx"), "utf8");
  const aiHome = readFileSync(path.join(process.cwd(), "components/dashboard/ai-command-home.tsx"), "utf8");
  assert.match(aiHome, /document\.documentElement\.dataset\.aiHomeActive = active \? "true" : "false"/);
  assert.match(guide, /setAiHomeActive\(document\.documentElement\.dataset\.aiHomeActive === "true"\)/);
  assert.match(guide, /const hideFloatingPill = aiHomeActive && pathname === "\/app"/);
});
