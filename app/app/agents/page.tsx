import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { AgentsClientView } from "./agents-client-view";

export const dynamic = "force-dynamic";

export default async function AgentsPage() {
  const { supabase, organization } = await getWorkspace();
  if (!organization) redirect("/onboarding");

  const [
    { data: documents },
    { data: agents },
    { data: orgInfo },
    { data: voiceLogs },
    { data: voiceConfig },
    adminEnt,
    growthEnt,
  ] = await Promise.all([
    supabase.from("rag_knowledge_items").select("*").eq("organization_id", organization.id).order("updated_at", { ascending: false }),
    supabase.from("ai_agent_profiles").select("*").eq("organization_id", organization.id).order("created_at"),
    supabase.from("organizations").select("premium_support_agent_active, premium_cto_agent_active, premium_growth_agent_active, premium_admin_agent_active").eq("id", organization.id).single(),
    supabase.from("voice_call_logs").select("*").eq("org_id", organization.id).order("created_at", { ascending: false }).limit(50),
    supabase.from("voice_agent_configs").select("*").eq("org_id", organization.id).maybeSingle(),
    checkFeatureEntitlement(organization.id, "admin_watchdog_agent").catch(() => null),
    checkFeatureEntitlement(organization.id, "growth_officer_agent").catch(() => null),
  ]);

  const effectiveOrgInfo = orgInfo
    ? {
        ...orgInfo,
        premium_admin_agent_active: Boolean(adminEnt?.allowed),
        premium_growth_agent_active: Boolean(growthEnt?.allowed),
      }
    : null;

  const sanitizedConfig = voiceConfig
    ? {
        ...voiceConfig,
        virtual_number:
          voiceConfig.virtual_number === "08047283676"
            ? ""
            : voiceConfig.virtual_number || "",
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
