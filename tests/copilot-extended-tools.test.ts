import assert from "node:assert/strict";
import test from "node:test";
import {
  EXTENDED_COPILOT_TOOL_DECLARATIONS,
  executeExtendedCopilotProposalTool,
  type ScopedEntities,
} from "@/lib/copilot/extended-tools";

process.env.COPILOT_PROPOSAL_SECRET ||= "test-only-copilot-proposal-secret-value-123456";
import {
  ADMIN_ONLY_EXTENDED_ACTIONS,
  EXTENDED_EXECUTABLE_ACTIONS,
  FAIL_CLOSED_REPLAY_ACTIONS,
  OWNER_ONLY_EXTENDED_ACTIONS,
  executeConfirmedExtendedAction,
  looksLikePhi,
} from "@/lib/copilot/extended-executors";

const mockEntities: ScopedEntities = {
  allDoctors: [{ id: "doc-1", name: "Dr. Soumya Bhattacharya" }],
  doctors: [{ id: "doc-1", name: "Dr. Soumya Bhattacharya" }],
  locations: [{ id: "loc-1", name: "Main Clinic" }],
  scopedResourceId: null,
  clinicMode: "single_owner",
};

function makeEmptyMockAdmin(options?: {
  onUpdate?: (table: string, payload: Record<string, unknown>) => void;
}) {
  const buildChain = (table: string) => {
    const chain: Record<string, unknown> = {};
    const returnSelf = () => chain;
    chain.select = returnSelf;
    chain.eq = returnSelf;
    chain.neq = returnSelf;
    chain.in = returnSelf;
    chain.is = returnSelf;
    chain.not = returnSelf;
    chain.lt = returnSelf;
    chain.gt = returnSelf;
    chain.gte = returnSelf;
    chain.lte = returnSelf;
    chain.or = returnSelf;
    chain.order = returnSelf;
    chain.limit = async () => ({ data: [], error: null });
    chain.maybeSingle = async () => ({ data: null, error: null });
    chain.single = async () => ({ data: null, error: null });
    chain.update = (payload: Record<string, unknown>) => {
      options?.onUpdate?.(table, payload);
      return {
        eq: () => ({
          eq: () => ({
            select: () => ({
              maybeSingle: async () => ({ data: { id: "row-1" }, error: null }),
            }),
          }),
        }),
      };
    };
    chain.insert = async () => ({ data: { id: "row-1" }, error: null });
    return chain;
  };
  return {
    from: (table: string) => buildChain(table),
    schema: () => ({ from: (table: string) => buildChain(table) }),
    rpc: async () => ({ data: null, error: null }),
  } as never;
}

const dummyAdmin = makeEmptyMockAdmin();

test("All 17 extended Copilot tool declarations have valid non-empty schemas", () => {
  assert.equal(EXTENDED_COPILOT_TOOL_DECLARATIONS.length, 17);
  assert.equal(EXTENDED_EXECUTABLE_ACTIONS.size, 17);
  for (const decl of EXTENDED_COPILOT_TOOL_DECLARATIONS) {
    assert.ok(decl.name.startsWith("propose_"), `Tool ${decl.name} must start with propose_`);
    assert.equal(decl.parameters.type, "OBJECT");
    const keys = Object.keys(decl.parameters.properties);
    assert.ok(keys.length >= 1, `Tool ${decl.name} must not have empty OBJECT properties (Gemini 400 guard)`);
  }
});

test("All 17 extended actions require fail-closed durable replay protection", () => {
  assert.equal(FAIL_CLOSED_REPLAY_ACTIONS.size, 17);
  for (const action of EXTENDED_EXECUTABLE_ACTIONS) {
    assert.ok(FAIL_CLOSED_REPLAY_ACTIONS.has(action), `${action} must be in FAIL_CLOSED_REPLAY_ACTIONS`);
  }
});

test("Owner-only actions block admin & member at both preview and execute layers", async () => {
  assert.ok(OWNER_ONLY_EXTENDED_ACTIONS.has("payment_or_refund_action"));
  assert.ok(OWNER_ONLY_EXTENDED_ACTIONS.has("toggle_service_control"));

  const adminCtx = {
    admin: dummyAdmin,
    organizationId: "org-1",
    organizationName: "Apex Clinic",
    userId: "user-admin",
    memberRole: "admin",
    isVisitingDoctorOnly: false,
  };

  const p1 = await executeExtendedCopilotProposalTool(adminCtx, mockEntities, "propose_payment_or_refund", {
    mode: "booking_refund",
    appointmentId: "appt-1",
  });
  assert.equal((p1.output as { denied?: boolean }).denied, true);

  const p2 = await executeExtendedCopilotProposalTool(adminCtx, mockEntities, "propose_toggle_service_control", {
    controlKey: "outbound_voice_enabled",
    enabled: false,
  });
  assert.equal((p2.output as { denied?: boolean }).denied, true);

  const e1 = await executeConfirmedExtendedAction(
    {
      admin: dummyAdmin,
      userSupabase: dummyAdmin,
      organizationId: "org-1",
      organizationName: "Apex Clinic",
      userId: "user-admin",
      isOwnerOrAdmin: true,
      isOwner: false,
      isVisitingDoctorOnly: false,
      doctorScopedId: null,
    },
    "payment_or_refund_action",
    { mode: "booking_refund", appointmentId: "appt-1" }
  );
  assert.equal(e1.status, 403);
});

test("Admin-only actions and bulk reschedule block regular members at execute time", async () => {
  assert.ok(ADMIN_ONLY_EXTENDED_ACTIONS.has("trigger_voice_call"));
  assert.ok(ADMIN_ONLY_EXTENDED_ACTIONS.has("manage_voice_reminder"));
  const memberRes = await executeConfirmedExtendedAction(
    {
      admin: dummyAdmin,
      userSupabase: dummyAdmin,
      organizationId: "org-1",
      organizationName: "Apex Clinic",
      userId: "user-mem",
      isOwnerOrAdmin: false,
      isOwner: false,
      isVisitingDoctorOnly: false,
      doctorScopedId: null,
    },
    "manage_voice_reminder",
    { reminderId: "rem-1", operation: "pause" }
  );
  assert.equal(memberRes.status, 403);

  const bulkMemberRes = await executeConfirmedExtendedAction(
    {
      admin: dummyAdmin,
      userSupabase: dummyAdmin,
      organizationId: "org-1",
      organizationName: "Apex Clinic",
      userId: "user-mem",
      isOwnerOrAdmin: false,
      isOwner: false,
      isVisitingDoctorOnly: false,
      doctorScopedId: null,
    },
    "bulk_reschedule_doctor_date",
    { resourceId: "doc-1", targetDate: "2027-01-05", appointmentIds: ["a-1"] }
  );
  assert.equal(bulkMemberRes.status, 403);
});

test("toggle_service_control uses whatsapp_enabled (rejects old automated_whatsapp_enabled)", async () => {
  const ownerCtx = {
    admin: dummyAdmin,
    organizationId: "org-1",
    organizationName: "Apex Clinic",
    userId: "user-owner",
    memberRole: "owner",
    isVisitingDoctorOnly: false,
  };
  const rejected = await executeExtendedCopilotProposalTool(ownerCtx, mockEntities, "propose_toggle_service_control", {
    controlKey: "automated_whatsapp_enabled",
    enabled: false,
  });
  assert.match((rejected.output as { error: string }).error, /whatsapp_enabled/);

  const accepted = await executeExtendedCopilotProposalTool(ownerCtx, mockEntities, "propose_toggle_service_control", {
    controlKey: "whatsapp_enabled",
    enabled: false,
  });
  assert.equal((accepted.output as { previewReady?: boolean }).previewReady, true);
  assert.equal(accepted.pendingProposal?.payload.controlKey, "whatsapp_enabled");
});

test("payment_or_refund_action rejects cross-tenant appointmentId cleanly at execute time", async () => {
  const res = await executeConfirmedExtendedAction(
    {
      admin: dummyAdmin,
      userSupabase: dummyAdmin,
      organizationId: "org-A",
      organizationName: "Clinic A",
      userId: "owner-A",
      isOwnerOrAdmin: true,
      isOwner: true,
      isVisitingDoctorOnly: false,
      doctorScopedId: null,
    },
    "payment_or_refund_action",
    { mode: "booking_refund", appointmentId: "appt-from-org-B" }
  );
  assert.equal(res.status, 404);
});

test("manage_care_task complete sets completed_at and completed_by", async () => {
  let captured: Record<string, unknown> | null = null;
  const mockAdmin = makeEmptyMockAdmin({
    onUpdate: (table, payload) => {
      if (table === "patient_care_tasks") captured = payload;
    },
  });
  const res = await executeConfirmedExtendedAction(
    {
      admin: mockAdmin,
      userSupabase: mockAdmin,
      organizationId: "org-1",
      organizationName: "Apex Clinic",
      userId: "user-admin-1",
      isOwnerOrAdmin: true,
      isOwner: false,
      isVisitingDoctorOnly: false,
      doctorScopedId: null,
    },
    "manage_care_task",
    { operation: "complete", taskId: "task-1" }
  );
  assert.equal(res.status, 200);
  assert.equal(captured?.["status"], "completed");
  assert.equal(captured?.["completed_by"], "user-admin-1");
  assert.ok(typeof captured?.["completed_at"] === "string");
});

test("Zero-PHI guard blocks phones, emails, ABHA IDs, clinical terms, Hindi terms, and patient names", async () => {
  assert.equal(looksLikePhi("Call 98765 43210"), true);
  assert.equal(looksLikePhi("Email patient@example.com"), true);
  assert.equal(looksLikePhi("ABHA: 12-3456-7890-1234"), true);
  assert.equal(looksLikePhi("Take dawai twice daily"), true);
  assert.equal(looksLikePhi("Thank you Rahul Verma for visiting!", ["Rahul Verma"]), true);
  assert.equal(looksLikePhi("Thank you for your kind feedback! We look forward to welcoming you again."), false);

  const ownerCtx = {
    admin: dummyAdmin,
    organizationId: "org-1",
    organizationName: "Apex Clinic",
    userId: "user-owner",
    memberRole: "owner",
    isVisitingDoctorOnly: false,
  };
  const phoneBlocked = await executeExtendedCopilotProposalTool(ownerCtx, mockEntities, "propose_gbp_review_reply", {
    reviewId: "rev-1",
    replyText: "Please call us at 9876543210 regarding your visit.",
  });
  assert.match((phoneBlocked.output as { error: string }).error, /Zero-PHI/i);

  const kbBlocked = await executeExtendedCopilotProposalTool(ownerCtx, mockEntities, "propose_knowledge_or_fee_update", {
    mode: "knowledge_item",
    title: "Patient Note",
    content: "Patient diagnosed with hypertension call 9876543210.",
  });
  assert.match((kbBlocked.output as { error: string }).error, /Zero-PHI/i);
});

test("Bulk reschedule rejects identical source/target dates", async () => {
  const ownerCtx = {
    admin: dummyAdmin,
    organizationId: "org-1",
    organizationName: "Apex Clinic",
    userId: "user-owner",
    memberRole: "owner",
    isVisitingDoctorOnly: false,
  };
  const res = await executeExtendedCopilotProposalTool(ownerCtx, mockEntities, "propose_bulk_reschedule_doctor_date", {
    sourceDate: "2027-01-01",
    targetDate: "2027-01-01",
    doctorNameOrId: "Soumya",
  });
  assert.match((res.output as { error: string }).error, /distinct valid/i);
});

test("Personal Care Pass voice reminders cannot be mutated by clinic staff", async () => {
  const ownerCtx = {
    admin: dummyAdmin,
    organizationId: "org-1",
    organizationName: "Apex Clinic",
    userId: "user-owner",
    memberRole: "owner",
    isVisitingDoctorOnly: false,
  };
  const prev = await executeExtendedCopilotProposalTool(ownerCtx, mockEntities, "propose_manage_voice_reminder", {
    reminderId: "rem-b2c-1",
    operation: "pause",
  });
  assert.equal((prev.output as { denied?: boolean }).denied, true);

  const exec = await executeConfirmedExtendedAction(
    {
      admin: dummyAdmin,
      userSupabase: dummyAdmin,
      organizationId: "org-1",
      organizationName: "Apex Clinic",
      userId: "user-owner",
      isOwnerOrAdmin: true,
      isOwner: true,
      isVisitingDoctorOnly: false,
      doctorScopedId: null,
    },
    "manage_voice_reminder",
    { reminderId: "rem-b2c-1", operation: "pause" }
  );
  assert.equal(exec.status, 403);
});

test("create_appointment rejects PostgREST filter-injection characters cleanly", async () => {
  const res = await executeConfirmedExtendedAction(
    {
      admin: dummyAdmin,
      userSupabase: dummyAdmin,
      organizationId: "org-1",
      organizationName: "Apex Clinic",
      userId: "user-admin",
      isOwnerOrAdmin: true,
      isOwner: false,
      isVisitingDoctorOnly: false,
      doctorScopedId: null,
    },
    "create_appointment",
    {
      resourceId: "doc-1",
      locationId: "loc-1",
      patientName: "Test Patient",
      startsAtIso: new Date(Date.now() + 86_400_000).toISOString(),
      serviceQuery: ",().*%'\"\\",
    }
  );
  assert.equal(res.status, 404);
});
