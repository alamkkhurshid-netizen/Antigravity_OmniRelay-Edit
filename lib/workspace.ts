import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export const ACTIVE_ORG_COOKIE = "synthycon_active_org_id";

export const getWorkspace = cache(async () => {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return { supabase, organization: null, user: null };
  }

  const cookieStore = await cookies();
  const requestedOrgId = cookieStore.get(ACTIVE_ORG_COOKIE)?.value?.trim();

  let activeOrgId: string | null = null;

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
      supabase
        .from("network_doctors")
        .select("id")
        .eq("user_id", user.id)
        .maybeSingle()
        .then(async ({ data: doc }) => {
          if (!doc?.id) return { data: null };
          return supabase
            .from("doctor_clinic_links")
            .select("organization_id")
            .eq("doctor_id", doc.id)
            .eq("organization_id", requestedOrgId)
            .eq("status", "active")
            .limit(1)
            .maybeSingle();
        }),
    ]);
    activeOrgId = agentMatch?.organization_id ?? docMatch?.organization_id ?? null;
  }

  if (!activeOrgId) {
    const { data: agent } = await supabase
      .from("agents")
      .select("organization_id")
      .eq("user_id", user.id)
      .eq("ai", false)
      .limit(1)
      .maybeSingle();
    activeOrgId = agent?.organization_id ?? null;
  }

  // Fallback for visiting-only doctors who claimed a DOC-ID without owning a clinic
  if (!activeOrgId) {
    const { data: doc } = await supabase
      .from("network_doctors")
      .select("id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (doc?.id) {
      const { data: activeLink } = await supabase
        .from("doctor_clinic_links")
        .select("organization_id")
        .eq("doctor_id", doc.id)
        .eq("status", "active")
        .order("created_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      activeOrgId = activeLink?.organization_id ?? null;
    }
  }

  if (!activeOrgId) {
    return { supabase, organization: null, user, workspace: null };
  }

  const { data: organization } = await supabase
    .from("organizations")
    .select("id,name,extra,created_at")
    .eq("id", activeOrgId)
    .maybeSingle();

  const workspace = { organization_id: activeOrgId };
  return { supabase, organization, user, workspace };
});
