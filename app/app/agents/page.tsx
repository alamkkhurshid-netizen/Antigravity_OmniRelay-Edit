import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { canRunAgentForOrg } from "@/lib/agents/entitlement";
import { resolveSharedPlivoDid, sanitizeClinicVirtualDid } from "@/lib/voice/forwarding";
import { AgentsClientView } from "./agents-client-view";

export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  const { supabase, organization } = await getWorkspace();
  if (!organization) redirect("/onboarding");

  const admin = createAdminClient();
  const [
    { data: documents },
    { data: agents },
    { data: orgInfo },
    { data: voiceLogs },
    { data: voiceConfig },
    adminEnt,
    growthEnt,
    supportEnt,
  ] = await Promise.all([
    supabase.from("rag_knowledge_items").select("*").eq("organization_id", organization.id).order("updated_at", { ascending: false }),
    supabase.from("ai_agent_profiles").select("*").eq("organization_id", organization.id).order("created_at"),
    supabase.from("organizations").select("premium_support_agent_active, premium_cto_agent_active, premium_growth_agent_active, premium_admin_agent_active").eq("id", organization.id).single(),
    supabase.from("voice_call_logs").select("*").eq("org_id", organization.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("voice_agent_configs").select("*").eq("org_id", organization.id).maybeSingle(),
    canRunAgentForOrg(admin, organization.id, "admin_watchdog_agent"),
    canRunAgentForOrg(admin, organization.id, "growth_officer_agent"),
    canRunAgentForOrg(admin, organization.id, "support_agent"),
  ]);

  const effectiveOrgInfo = orgInfo
    ? {
        ...orgInfo,
        premium_admin_agent_active: Boolean(adminEnt?.allowed),
        premium_growth_agent_active: Boolean(growthEnt?.allowed),
        premium_support_agent_active: Boolean(supportEnt?.allowed),
      }
    : null;

  const persona =
    voiceConfig?.operating_hours &&
    typeof voiceConfig.operating_hours === "object" &&
    (voiceConfig.operating_hours as Record<string, unknown>)._persona_settings &&
    typeof (voiceConfig.operating_hours as Record<string, unknown>)._persona_settings === "object"
      ? ((voiceConfig.operating_hours as Record<string, unknown>)._persona_settings as Record<string, unknown>)
      : {};

  const resolvedDid =
    sanitizeClinicVirtualDid(voiceConfig?.vmn_number) ||
    sanitizeClinicVirtualDid(voiceConfig?.virtual_number) ||
    resolveSharedPlivoDid();

  const sanitizedConfig = voiceConfig
    ? {
        ...persona,
        ...voiceConfig,
        virtual_number: resolvedDid,
        receptionist_phone:
          voiceConfig.receptionist_phone ||
          (typeof persona.receptionist_phone === "string" ? persona.receptionist_phone : "") ||
          voiceConfig.emergency_fallback_number ||
          "",
        onboarding_completed:
          Boolean(persona.onboarding_completed) ||
          Boolean(voiceConfig.is_active && (voiceConfig.forwarding_phone_number?.trim() || resolvedDid)),
      }
    : null;

  return (
    <AgentsClientView
      organizationId={organization.id}
      documents={documents ?? []}
      agents={agents ?? []}
      orgInfo={effectiveOrgInfo}
      voiceLogs={voiceLogs ?? []}
      voiceConfig={sanitizedConfig}
    />
  );
}
