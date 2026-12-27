import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export const ACTIVE_ORG_COOKIE = "synthycon_active_org_id";

const ROLE_ORDER: Record<"member" | "admin" | "owner", number> = {
  member: 1,
  admin: 2,
  owner: 3,
};

function isActiveAgentRow(row: { extra?: unknown } | null | undefined): boolean {
  if (!row) return false;
  const extra = row.extra as { status?: unknown } | null | undefined;
  return String(extra?.status ?? "active") === "active";
}

function roleRank(row: { extra?: unknown } | null | undefined): number {
  const extra = row?.extra as { role?: unknown } | null | undefined;
  const role = String(extra?.role ?? "member") as "member" | "admin" | "owner";
  return ROLE_ORDER[role] ?? 1;
}

export const getWorkspace = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return {
      supabase,
      organization: null,
      user: null,
      workspace: null,
      isVisitingDoctorOnly: false,
      doctorProfile: null,
      memberRole: null as "member" | "admin" | "owner" | null,
    };
  }

  const cookieStore = await cookies();
  const requestedOrgId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value?.trim();

  let activeOrgId: string | null = null;
  let memberRole: "member" | "admin" | "owner" | null = null;
  let embeddedOrg: { id: string; name: string | null; extra: unknown; created_at: string } | null = null;

  const [{ data: agentRows }, { data: doctorProfile }] = await Promise.all([
    supabase
      .from("agents")
      .select("id, organization_id, extra, organization:organizations(id,name,extra,created_at)")
      .eq("user_id", user.id)
      .eq("ai", false)
      .limit(20),
    supabase
      .from("network_doctors")
      .select("id, doc_code, full_name, specialty")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  const activeAgents = (agentRows ?? []).filter(isActiveAgentRow);
  const hasClinicAgentRole = activeAgents.length > 0;

  const extractOrg = (row: (typeof activeAgents)[number] | undefined) => {
    const raw = (row as { organization?: unknown } | undefined)?.organization;
    const obj = Array.isArray(raw) ? raw[0] : raw;
    return obj && typeof obj === "object"
      ? (obj as { id: string; name: string | null; extra: unknown; created_at: string })
      : null;
  };

  if (requestedOrgId) {
    const matchedAgent = activeAgents.find((a) => String(a.organization_id) === requestedOrgId);
    if (matchedAgent) {
      activeOrgId = String(matchedAgent.organization_id);
      const r = (matchedAgent.extra as { role?: string } | null)?.role;
      memberRole = r === "owner" || r === "admin" ? r : "member";
      embeddedOrg = extractOrg(matchedAgent);
    } else if (doctorProfile?.id) {
      const { data: docMatch } = await supabase
        .from("doctor_clinic_links")
        .select("organization_id")
        .eq("doctor_id", doctorProfile.id)
        .eq("organization_id", requestedOrgId)
        .eq("status", "active")
        .limit(1)
        .maybeSingle();
      activeOrgId = docMatch?.organization_id ?? null;
    }
  }

  if (!activeOrgId && activeAgents[0]?.organization_id) {
    activeOrgId = String(activeAgents[0].organization_id);
    const r = (activeAgents[0].extra as { role?: string } | null)?.role;
    memberRole = r === "owner" || r === "admin" ? r : "member";
    embeddedOrg = extractOrg(activeAgents[0]);
  }

  // Fallback for visiting-only doctors who claimed a DOC-ID without owning a clinic
  if (!activeOrgId && doctorProfile?.id) {
    const { data: activeLink } = await supabase
      .from("doctor_clinic_links")
      .select("organization_id")
      .eq("doctor_id", doctorProfile.id)
      .eq("status", "active")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    activeOrgId = activeLink?.organization_id ?? null;
  }

  const isVisitingDoctorOnly = Boolean(doctorProfile?.id) && !hasClinicAgentRole;

  if (!activeOrgId) {
    return {
      supabase,
      organization: null,
      user,
      workspace: null,
      isVisitingDoctorOnly,
      doctorProfile: doctorProfile ?? null,
      memberRole: null,
    };
  }

  const organization =
    embeddedOrg ??
    (
      await supabase
        .from("organizations")
        .select("id,name,extra,created_at")
        .eq("id", activeOrgId)
        .maybeSingle()
    ).data;

  const workspace = { organization_id: activeOrgId };
  return {
    supabase,
    organization,
    user,
    workspace,
    isVisitingDoctorOnly,
    doctorProfile: doctorProfile ?? null,
    memberRole,
  };
});

/**
 * Enforces that the authenticated caller is an active non-AI clinic member
 * (never a visiting-only DOC-ID doctor) with at least `minRole`.
 */
export async function requireClinicMember(minRole: "member" | "admin" | "owner" = "member") {
  const ctx = await getWorkspace();
  if (!ctx.user) {
    return { ok: false as const, status: 401, error: "Authentication required." };
  }
  if (!ctx.organization || ctx.isVisitingDoctorOnly || !ctx.memberRole) {
    return {
      ok: false as const,
      status: 403,
      error: "Active clinic staff access is required for this endpoint.",
    };
  }
  const rank = roleRank({ extra: { role: ctx.memberRole } });
  if (rank < ROLE_ORDER[minRole]) {
    return {
      ok: false as const,
      status: 403,
      error: `Clinic ${minRole} permission is required.`,
    };
  }
  return {
    ok: true as const,
    supabase: ctx.supabase,
    user: ctx.user,
    organization: ctx.organization,
    memberRole: ctx.memberRole,
    doctorProfile: ctx.doctorProfile,
  };
}

export function normalizeSafePhoneVariants(rawPhone: string): {
  canonical: string;
  last10: string;
  variants: string[];
} {
  const digits = String(rawPhone ?? "").replace(/\D/g, "");
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  const canonical =
    digits.length === 10
      ? `91${digits}`
      : digits.length === 11 && digits.startsWith("0")
        ? `91${digits.slice(1)}`
        : digits;
  const variants = Array.from(
    new Set(
      [canonical, canonical ? `+${canonical}` : "", last10, last10.length === 10 ? `+91${last10}` : "", last10.length === 10 ? `0${last10}` : ""]
        .filter((v) => v.length >= 10)
    )
  );
  return { canonical, last10, variants };
}
