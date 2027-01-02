import type { SupabaseClient } from "@supabase/supabase-js";

export type ActiveOrgRole = "member" | "admin" | "owner";

const ROLE_RANK: Record<ActiveOrgRole, number> = {
  member: 1,
  admin: 2,
  owner: 3,
};

export interface AgentMembershipRow {
  organization_id: string | null | undefined;
  extra?: { status?: unknown; role?: unknown } | null;
}

export interface DoctorClinicLinkRow {
  organization_id: string | null | undefined;
  resource_id: string | null | undefined;
  status: string | null | undefined;
}

export interface ActiveOrgScope {
  ok: boolean;
  reason:
    | "ok_staff"
    | "ok_dual_role"
    | "ok_visiting_doctor"
    | "denied_unauthenticated"
    | "denied_no_org"
    | "denied_invalid_requested_org"
    | "denied_revoked_or_inactive";
  activeOrgId: string | null;
  roleInActiveOrg: ActiveOrgRole | null;
  hasActiveStaffRoleInActiveOrg: boolean;
  isVisitingDoctorInActiveOrg: boolean;
  hasDoctorLinkInActiveOrg: boolean;
  activeDoctorResourceIds: string[];
}

export type EncounterAction =
  | "view_queue"
  | "mark_arrived"
  | "collect_visit_fee"
  | "view_documents"
  | "transcribe_and_mom"
  | "issue_prescription"
  | "message_patient"
  | "clinic_financials"
  | "owner_admin";

function cleanId(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function normId(raw: unknown): string | null {
  const cleaned = cleanId(raw);
  return cleaned ? cleaned.toLowerCase() : null;
}

function normalizeAgentStatus(row: AgentMembershipRow): string {
  const status = row.extra?.status;
  if (status === undefined || status === null) return "active";
  if (typeof status !== "string") return "";
  return status.trim().toLowerCase();
}

function parseRecognizedAgentRole(row: AgentMembershipRow): ActiveOrgRole | null {
  const rawRole = row.extra?.role;
  if (rawRole === undefined || rawRole === null) return "member";
  if (typeof rawRole !== "string") return null;
  const role = rawRole.trim().toLowerCase();
  if (role === "owner" || role === "admin" || role === "member") return role;
  return null;
}

/**
 * Pure, deterministic active-organization resolver (additive helper — does NOT alter
 * existing lib/workspace.ts behavior for Classic CRM routes).
 *
 * Security invariants enforced:
 * 1. Blank/whitespace userId is rejected immediately.
 * 2. Missing/null/blank organization_id rows are ignored (never String(null)).
 * 3. Explicit requestedOrgId NEVER falls back to another org if missing/inactive/revoked.
 * 4. Multiple active agent rows in the same org resolve to the highest recognized role.
 * 5. Unrecognized explicit role strings are denied (never fail open to "member").
 * 6. Doctor-only status is evaluated strictly inside the ACTIVE organization (never globally).
 */
export function resolveActiveOrgScope(params: {
  userId: string | null | undefined;
  requestedOrgId?: string | null;
  agentRows: AgentMembershipRow[];
  doctorLinks: DoctorClinicLinkRow[];
}): ActiveOrgScope {
  const deny = (reason: ActiveOrgScope["reason"]): ActiveOrgScope => ({
    ok: false,
    reason,
    activeOrgId: null,
    roleInActiveOrg: null,
    hasActiveStaffRoleInActiveOrg: false,
    isVisitingDoctorInActiveOrg: false,
    hasDoctorLinkInActiveOrg: false,
    activeDoctorResourceIds: [],
  });

  if (!cleanId(params.userId)) return deny("denied_unauthenticated");

  const validAgents = params.agentRows
    .map((row) => ({
      row,
      orgId: cleanId(row.organization_id),
      orgKey: normId(row.organization_id),
      status: normalizeAgentStatus(row),
      role: parseRecognizedAgentRole(row),
    }))
    .filter((entry): entry is typeof entry & { orgId: string; orgKey: string } =>
      Boolean(entry.orgId && entry.orgKey)
    );

  const validLinks = params.doctorLinks
    .map((row) => ({
      row,
      orgId: cleanId(row.organization_id),
      orgKey: normId(row.organization_id),
      resourceId: cleanId(row.resource_id),
      status: String(row.status ?? "").trim().toLowerCase(),
    }))
    .filter((entry): entry is typeof entry & { orgId: string; orgKey: string } =>
      Boolean(entry.orgId && entry.orgKey)
    );

  const activeAgents = validAgents.filter((a) => a.status === "active" && a.role !== null);
  const activeLinks = validLinks.filter((l) => l.status === "active");

  const requestedKey = normId(params.requestedOrgId);
  let targetOrgKey: string | null = null;
  let canonicalOrgId: string | null = null;

  if (requestedKey) {
    const matchedAgent = activeAgents.find((a) => a.orgKey === requestedKey);
    const matchedLink = activeLinks.find((l) => l.orgKey === requestedKey);
    if (!matchedAgent && !matchedLink) {
      const hadInactiveAgent = validAgents.some((a) => a.orgKey === requestedKey);
      const hadInactiveLink = validLinks.some((l) => l.orgKey === requestedKey);
      return deny(
        hadInactiveAgent || hadInactiveLink
          ? "denied_revoked_or_inactive"
          : "denied_invalid_requested_org"
      );
    }
    targetOrgKey = requestedKey;
    canonicalOrgId = matchedAgent?.orgId ?? matchedLink?.orgId ?? null;
  } else {
    const fallbackAgent = activeAgents[0];
    const fallbackLink = activeLinks[0];
    targetOrgKey = fallbackAgent?.orgKey ?? fallbackLink?.orgKey ?? null;
    canonicalOrgId = fallbackAgent?.orgId ?? fallbackLink?.orgId ?? null;
  }

  if (!targetOrgKey || !canonicalOrgId) {
    return deny(
      validAgents.length > 0 || validLinks.length > 0
        ? "denied_revoked_or_inactive"
        : "denied_no_org"
    );
  }

  const matchedAgents = activeAgents.filter((a) => a.orgKey === targetOrgKey);
  const highestRole = matchedAgents.reduce<ActiveOrgRole | null>((best, current) => {
    if (!current.role) return best;
    if (!best || ROLE_RANK[current.role] > ROLE_RANK[best]) return current.role;
    return best;
  }, null);

  const matchedLinks = activeLinks.filter((l) => l.orgKey === targetOrgKey);
  const matchedResourceIds = Array.from(
    new Set(
      matchedLinks
        .map((l) => l.resourceId)
        .filter((id): id is string => Boolean(id))
    )
  );
  const hasDoctorLinkInActiveOrg = matchedLinks.length > 0;

  if (highestRole) {
    return {
      ok: true,
      reason: hasDoctorLinkInActiveOrg ? "ok_dual_role" : "ok_staff",
      activeOrgId: canonicalOrgId,
      roleInActiveOrg: highestRole,
      hasActiveStaffRoleInActiveOrg: true,
      isVisitingDoctorInActiveOrg: false,
      hasDoctorLinkInActiveOrg,
      activeDoctorResourceIds: matchedResourceIds,
    };
  }

  return {
    ok: true,
    reason: "ok_visiting_doctor",
    activeOrgId: canonicalOrgId,
    roleInActiveOrg: null,
    hasActiveStaffRoleInActiveOrg: false,
    isVisitingDoctorInActiveOrg: true,
    hasDoctorLinkInActiveOrg: true,
    activeDoctorResourceIds: matchedResourceIds,
  };
}

/**
 * Default-deny authorization predicate for encounter-scoped and clinic actions.
 * Never grants a visiting doctor admin/financial access or lets reception impersonate a doctor.
 */
export function canPerformEncounterAction(params: {
  scope: ActiveOrgScope;
  action: EncounterAction;
  targetResourceId?: string | null;
  soloDoctorCollectionEnabled?: boolean;
}): { allowed: boolean; reason: string } {
  const { scope, action, targetResourceId, soloDoctorCollectionEnabled = false } = params;
  if (!scope.ok || !scope.activeOrgId) {
    return { allowed: false, reason: scope.reason };
  }

  const cleanTarget = normId(targetResourceId);
  const isAssignedDoctor = Boolean(
    cleanTarget && scope.activeDoctorResourceIds.some((id) => normId(id) === cleanTarget)
  );
  const isAdminOrOwner =
    scope.roleInActiveOrg === "owner" || scope.roleInActiveOrg === "admin";
  const isOwner = scope.roleInActiveOrg === "owner";

  switch (action) {
    case "view_queue":
    case "mark_arrived":
      if (scope.hasActiveStaffRoleInActiveOrg) return { allowed: true, reason: "staff_queue" };
      if (isAssignedDoctor) return { allowed: true, reason: "assigned_doctor_queue" };
      return { allowed: false, reason: "not_assigned_to_resource" };

    case "collect_visit_fee":
      if (scope.hasActiveStaffRoleInActiveOrg) return { allowed: true, reason: "reception_or_admin_collection" };
      if (isAssignedDoctor && soloDoctorCollectionEnabled) {
        return { allowed: true, reason: "solo_doctor_opt_in_collection" };
      }
      return { allowed: false, reason: "collection_not_permitted" };

    case "view_documents":
    case "transcribe_and_mom":
    case "message_patient":
      if (isAssignedDoctor) return { allowed: true, reason: "assigned_clinician" };
      if (isAdminOrOwner) return { allowed: true, reason: "clinic_admin_access" };
      return { allowed: false, reason: "clinician_or_admin_required" };

    case "issue_prescription":
      if (isAssignedDoctor) return { allowed: true, reason: "assigned_prescribing_doctor" };
      return { allowed: false, reason: "assigned_clinician_identity_required" };

    case "clinic_financials":
      return isAdminOrOwner
        ? { allowed: true, reason: "clinic_admin_financials" }
        : { allowed: false, reason: "admin_or_owner_required" };

    case "owner_admin":
      return isOwner
        ? { allowed: true, reason: "owner_only" }
        : { allowed: false, reason: "owner_required" };

    default:
      return { allowed: false, reason: "unknown_action" };
  }
}

/**
 * Queries the exact requested organization directly (no `.limit(20)` truncation)
 * when requestedOrgId is provided. Additive helper alongside lib/workspace.ts.
 */
export async function fetchActiveOrgScope(params: {
  supabase: SupabaseClient;
  userId: string;
  doctorProfileId: string | null;
  requestedOrgId?: string | null;
}): Promise<ActiveOrgScope> {
  const cleanUser = cleanId(params.userId);
  if (!cleanUser) {
    return resolveActiveOrgScope({
      userId: null,
      requestedOrgId: null,
      agentRows: [],
      doctorLinks: [],
    });
  }

  const cleanOrg = cleanId(params.requestedOrgId);
  const cleanDocProfileId = cleanId(params.doctorProfileId);
  const { supabase } = params;

  const agentQuery = supabase
    .from("agents")
    .select("organization_id, extra")
    .eq("user_id", cleanUser)
    .eq("ai", false);
  const scopedAgentQuery = cleanOrg ? agentQuery.eq("organization_id", cleanOrg) : agentQuery;

  const linkPromise = cleanDocProfileId
    ? (() => {
        const q = supabase
          .from("doctor_clinic_links")
          .select("organization_id, resource_id, status")
          .eq("doctor_id", cleanDocProfileId);
        return cleanOrg ? q.eq("organization_id", cleanOrg) : q;
      })()
    : Promise.resolve({ data: [] as DoctorClinicLinkRow[], error: null as { message: string } | null });

  const [{ data: agentRows, error: agentError }, { data: doctorLinks, error: linkError }] =
    await Promise.all([scopedAgentQuery, linkPromise]);

  if (agentError || linkError) {
    console.error(
      "[workspace-scope] Failed to resolve active organization scope:",
      agentError?.message || linkError?.message || "unknown error"
    );
    throw new Error("Unable to verify workspace permissions right now.");
  }

  return resolveActiveOrgScope({
    userId: cleanUser,
    requestedOrgId: cleanOrg,
    agentRows: (agentRows ?? []) as AgentMembershipRow[],
    doctorLinks: (doctorLinks ?? []) as DoctorClinicLinkRow[],
  });
}
