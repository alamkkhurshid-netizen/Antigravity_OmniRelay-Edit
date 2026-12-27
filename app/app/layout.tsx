import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { refreshSystemNotifications, shouldRunOrgSync } from "@/lib/system-notifications";
import { AppShell } from "@/components/app-shell";
import { buildTrialBanner } from "@/lib/billing/subscription";
import "../calendar.css";
import "../clinical-completion.css";
import "../action-centre-actions.css";
import "../readiness.css";
import "../billing-controls.css";
import "../appointments-refresh.css";
import "../clinic-operations-refresh.css";
import "../conversations-refresh.css";
import "../conversations-jampack-refresh.css";
import "../conversations-layout-refactor.css";
import "../typography-polish.css";
import "../workspace-ux-system.css";

const getCachedWhatsappRates = unstable_cache(
  async () => {
    try {
      const admin = createAdminClient();
      const { data } = await admin
        .from("whatsapp_rate_cards")
        .select("message_category,base_rate_paise,platform_fee_paise,source_version,verification_status")
        .eq("channel", "whatsapp")
        .eq("country_code", "IN")
        .in("verification_status", ["draft", "verified"]);
      return data ?? [];
    } catch {
      return null;
    }
  },
  ["whatsapp-rate-cards-in"],
  { revalidate: 3600 }
);

const getCachedSaasPlans = unstable_cache(
  async () => {
    try {
      const admin = createAdminClient();
      const { data } = await admin
        .from("saas_plans")
        .select("id,name,voice_minutes_quota,overage_rate_paise,features")
        .eq("active", true);
      return data ?? [];
    } catch {
      return null;
    }
  },
  ["active-saas-plans"],
  { revalidate: 3600 }
);

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { supabase, organization, user, workspace, isVisitingDoctorOnly, doctorProfile } = await getWorkspace();
  if (!user) redirect("/login");

  const runHeavySync = organization?.id ? shouldRunOrgSync(`layout:${organization.id}`, 90_000) : false;
  const runInviteSync = shouldRunOrgSync(`invites:${user.id}`, 900_000);
  const [cachedRates, cachedPlans] = await Promise.all([
    getCachedWhatsappRates(),
    getCachedSaasPlans(),
  ]);

  if (runHeavySync && organization?.id) {
    const orgId = organization.id;
    after(async () => {
      try {
        const admin = createAdminClient();
        await Promise.allSettled([
          admin.rpc("refresh_priority_action_alerts", { p_organization_id: orgId }),
          refreshSystemNotifications(orgId),
        ]);
      } catch {
        // Non-blocking background sync
      }
    });
  }

  // Parallelize fast light reads only; heavy alert reconciliations run non-blocking in after()
  const [
    { data: isOperator },
    ,
    { count: unreadNotifications },
    { data: criticalNotifications },
    { data: recentNotifications },
    { data: whatsappRates },
    { data: profile },
    { data: entitlement },
    { data: saasPlans },
    { data: walletRow },
    { data: subscription }
  ] = await Promise.all([
    supabase.rpc("is_oem_operator"),
    runInviteSync ? supabase.rpc("accept_workspace_invitations") : Promise.resolve({ data: null }),
    supabase.from("app_notifications").select("id", { count: "exact", head: true }).eq("recipient_user_id", user.id).is("read_at", null),
    supabase.from("app_notifications").select("id,title,body,href,priority,escalation_level,created_at").eq("recipient_user_id", user.id).eq("notification_type", "serious_action").is("read_at", null).order("escalation_level",{ascending:false}).order("created_at", { ascending: false }).limit(5),
    supabase.from("app_notifications").select("id,title,body,href,priority,escalation_level,created_at").eq("recipient_user_id", user.id).order("created_at", { ascending: false }).limit(8),
    cachedRates !== null
      ? Promise.resolve({ data: cachedRates })
      : supabase.from("whatsapp_rate_cards").select("message_category,base_rate_paise,platform_fee_paise,source_version,verification_status").eq("channel","whatsapp").eq("country_code","IN").in("verification_status",["draft","verified"]),
    organization?.id
      ? supabase.from("onboarding_profiles").select("business_category").eq("organization_id", organization.id).maybeSingle()
      : Promise.resolve({ data: null }),
    organization?.id
      ? supabase.from("entitlements").select("plan_id,status,trial_ends_at,voice_minutes_used,voice_minutes_quota_override").eq("organization_id", organization.id).maybeSingle()
      : Promise.resolve({ data: null }),
    cachedPlans !== null
      ? Promise.resolve({ data: cachedPlans })
      : supabase.from("saas_plans").select("id,name,voice_minutes_quota,overage_rate_paise,features").eq("active", true),
    organization?.id
      ? supabase.schema("billing").from("tenant_wallets").select("balance_paise,warning_threshold_paise").eq("organization_id", organization.id).maybeSingle()
      : Promise.resolve({ data: null }),
    organization?.id
      ? supabase.from("saas_subscriptions").select("plan_id,status").eq("organization_id", organization.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  if (!workspace?.organization_id && !isOperator) redirect("/onboarding");

  const businessCategory =
    (profile?.business_category as string) ||
    (organization?.extra as { business_category?: string } | null)?.business_category ||
    "Healthcare";

  const workspaceName = organization?.name || "Synthycon Workspace";
  const workspaceLogoUrl = ((organization?.extra as { logo_url?: string } | null)?.logo_url) || null;
  const planId =
    (entitlement?.plan_id as string | undefined) ||
    (subscription?.plan_id as string | undefined) ||
    "free";
  const matchedPlan = (saasPlans as Array<{
    id: string;
    name: string;
    voice_minutes_quota?: number | null;
    overage_rate_paise?: number | null;
    features?: Record<string, unknown> | null;
  }> | null)?.find((p) => p.id === planId);
  const matchedPlanName = matchedPlan?.name;
  const planLabels: Record<string, string> = {
    free: "Visiting Doctor / Free",
    starter: "Clinic Core",
    payg: "Voice Flex (PAYG)",
    voice_starter: "Voice Starter",
    pro_growth: "Pro Growth Suite",
    hospital: "Hospital & Multi-Branch",
    specialty_flagship: "Specialty Flagship",
    network_chain: "Diagnostic & Hospital Network",
    geo_standalone: "AI Search (GEO/AEO)",
    launch: "Launch",
  };
  const workspacePlanLabel = matchedPlanName || planLabels[planId] || "Free Plan";

  const trialBanner =
    !isVisitingDoctorOnly && organization?.id && entitlement
      ? buildTrialBanner({
          status: entitlement.status,
          trialEndsAt: entitlement.trial_ends_at,
          planId,
          planLabel: workspacePlanLabel,
        })
      : null;

  let voiceAlertBanner: { level: "warning" | "critical"; title: string; detail: string; href: string } | null = null;
  if (!isVisitingDoctorOnly && organization?.id && entitlement) {
    const planFeat = (matchedPlan?.features || {}) as Record<string, unknown>;
    const quota = entitlement.voice_minutes_quota_override ?? matchedPlan?.voice_minutes_quota ?? 0;
    const used = entitlement.voice_minutes_used ?? 0;
    const remaining = Math.max(0, quota - used);
    const overageRate = matchedPlan?.overage_rate_paise ?? (planId === "payg" ? 650 : 0);
    const voiceEnabled =
      Boolean(planFeat.voice_ai_agent) || Boolean(planFeat.ai_voice_enabled) || quota > 0 || planId === "payg";
    const walletBal = Number(walletRow?.balance_paise ?? 0);

    if (voiceEnabled && remaining <= 0 && (overageRate <= 0 || walletBal < overageRate)) {
      voiceAlertBanner = {
        level: "critical",
        title: "Voice AI Paused — Plan Minutes & Wallet Exhausted",
        detail:
          quota > 0
            ? `All ${quota} included minutes used (${used}/${quota} mins) and wallet balance (₹${(walletBal / 100).toFixed(0)}) is below the overage rate. Top up in Billing to resume calls.`
            : `Prepaid voice wallet balance (₹${(walletBal / 100).toFixed(0)}) is below ₹${(overageRate / 100).toFixed(2)}/min. Recharge in Billing to activate Voice AI calls.`,
        href: "/app/billing",
      };
    } else if (voiceEnabled && quota > 0 && used >= Math.ceil(quota * 0.8) && walletBal < (overageRate || 600)) {
      voiceAlertBanner = {
        level: "warning",
        title: `${remaining} Voice Minute${remaining === 1 ? "" : "s"} Remaining in Plan`,
        detail: `${used}/${quota} monthly Voice AI minutes used (${Math.round((used / quota) * 100)}%) and prepaid wallet is ₹${(walletBal / 100).toFixed(0)}. Recharge to avoid cutoff.`,
        href: "/app/billing",
      };
    }
  }

  return (
    <AppShell
      email={user.email ?? "member"}
      isOperator={isOperator === true}
      isVisitingDoctorOnly={isVisitingDoctorOnly}
      doctorLabel={doctorProfile?.full_name ? `Dr. ${doctorProfile.full_name}` : undefined}
      doctorCode={doctorProfile?.doc_code ?? undefined}
      businessCategory={businessCategory}
      workspaceName={workspaceName}
      workspaceLogoUrl={workspaceLogoUrl}
      workspacePlanLabel={workspacePlanLabel}
      copilotAllowed={
        Boolean((matchedPlan?.features as Record<string, unknown> | undefined)?.clinic_copilot)
      }
      trialBanner={trialBanner}
      voiceAlertBanner={voiceAlertBanner}
      unreadNotifications={unreadNotifications ?? 0}
      criticalNotifications={criticalNotifications ?? []}
      recentNotifications={recentNotifications ?? []}
      whatsappRates={whatsappRates ?? []}
    >
      {children}
    </AppShell>
  );
}

