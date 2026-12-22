import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export const ACTIVE_ORG_COOKIE = "synthycon_active_org_id";

export const getWorkspace = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { supabase, organization: null, user: null, workspace: null, isVisitingDoctorOnly: false, doctorProfile: null };
  }

  const cookieStore = await cookies();
  const requestedOrgId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value?.trim();

  let activeOrgId: string | null = null;
  let hasClinicAgentRole = false;

  const [{ data: anyAgent }, { data: doctorProfile }] = await Promise.all([
    supabase
      .from("agents")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("ai", false)
      .limit(1)
      .maybeSingle(),
    supabase
      .from("network_doctors")
      .select("id, doc_code, full_name, specialty")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  hasClinicAgentRole = Boolean(anyAgent?.organization_id);

  if (requestedOrgId) {
    const [{ data: agentMatch }, { data: docMatch }] = await Promise.all([
      supabase
        .from("agents")
        .select("organization_id")
        .eq("user_id", user.id)
        .eq("organization_id", requestedOrgId)
        .eq("ai", false)
        .limit(1)
        .maybeSingle(),
      doctorProfile?.id
        ? supabase
            .from("doctor_clinic_links")
            .select("organization_id")
            .eq("doctor_id", doctorProfile.id)
            .eq("organization_id", requestedOrgId)
            .eq("status", "active")
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    activeOrgId = agentMatch?.organization_id ?? docMatch?.organization_id ?? null;
  }

  if (!activeOrgId) {
    activeOrgId = anyAgent?.organization_id ?? null;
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
    return { supabase, organization: null, user, workspace: null, isVisitingDoctorOnly, doctorProfile: doctorProfile ?? null };
  }

  const { data: organization } = await supabase
    .from("organizations")
    .select("id,name,extra,created_at")
    .eq("id", activeOrgId)
    .maybeSingle();

  const workspace = { organization_id: activeOrgId };
  return { supabase, organization, user, workspace, isVisitingDoctorOnly, doctorProfile: doctorProfile ?? null };
});
