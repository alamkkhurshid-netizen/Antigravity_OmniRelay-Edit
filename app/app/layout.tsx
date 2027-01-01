import { unstable_cache } from "next/cache";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { resolveActiveBranch } from "@/lib/workspace-branch";
import { refreshSystemNotifications, shouldRunOrgSync } from "@/lib/system-notifications";
import { AppShell } from "@/components/app-shell";
import { buildTrialBanner } from "@/lib/billing/subscription";
import { resolveClinicForwardingDid } from "@/lib/voice/forwarding";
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

function getRemainingKycDays(dueAt: string): number {
  const diff = new Date(dueAt).getTime() - Date.now();
  return Math.max(0, Math.ceil(diff / 86_400_000));
}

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
    { data: subscription },
    { count: doctorCount },
    { data: paymentConn },
    { data: waConn },
    { data: voiceCfg },
    { data: branchLocs },
    { data: kycRow },
    branchContext,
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
      ? supabase.from("onboarding_profiles").select("business_category,business_name,primary_phone,clinic_mode,onboarding_state,created_at").eq("organization_id", organization.id).maybeSingle()
      : Promise.resolve({ data: null }),
    organization?.id
      ? supabase.from("entitlements").select("plan_id,status,features,trial_ends_at,current_period_end,grace_ends_at,cancel_at_period_end,voice_minutes_used,voice_minutes_quota_override,mandate_status").eq("organization_id", organization.id).maybeSingle()
      : Promise.resolve({ data: null }),
    cachedPlans !== null
      ? Promise.resolve({ data: cachedPlans })
      : supabase.from("saas_plans").select("id,name,voice_minutes_quota,overage_rate_paise,features").eq("active", true),
    organization?.id
      ? supabase.schema("billing").from("tenant_wallets").select("balance_paise,warning_threshold_paise").eq("organization_id", organization.id).maybeSingle()
      : Promise.resolve({ data: null }),
    Promise.resolve({ data: null as { plan_id?: string; status?: string } | null }),
    organization?.id
      ? supabase.from("booking_resources").select("id", { count: "exact", head: true }).eq("organization_id", organization.id).eq("active", true)
      : Promise.resolve({ count: 0 }),
    organization?.id
      ? supabase.from("payment_gateway_connections").select("provider,settlement_mode,status,account_label,upi_vpa").eq("organization_id", organization.id).in("status", ["live", "test", "connected"]).order("updated_at", { ascending: false }).limit(1).maybeSingle()
      : Promise.resolve({ data: null }),
    organization?.id
      ? supabase.from("channel_connections").select("status,display_address,external_phone_number_id,last_error").eq("organization_id", organization.id).eq("channel","whatsapp").eq("provider","meta_cloud").maybeSingle()
      : Promise.resolve({ data: null }),
    organization?.id
      ? supabase.from("voice_agent_configs").select("virtual_number,vmn_number").eq("org_id", organization.id).maybeSingle()
      : Promise.resolve({ data: null }),
    organization?.id
      ? supabase.from("business_locations").select("name,address,google_review_url,google_maps_url").eq("organization_id", organization.id).eq("active", true).order("created_at", { ascending: true })
      : Promise.resolve({ data: null }),
    organization?.id
      ? supabase.from("organization_kyc_verifications").select("status, due_at, rejection_reason").eq("organization_id", organization.id).maybeSingle()
      : Promise.resolve({ data: null }),
    organization?.id
      ? resolveActiveBranch(organization.id, supabase)
      : Promise.resolve({ activeBranchId: null, defaultBranchId: null, activeBranchName: null, branches: [], expandedLocationIds: null }),
  ]);

  if (!workspace?.organization_id && !isOperator) redirect("/onboarding");

  const onboardingState = (profile?.onboarding_state || {}) as {
    status?: "in_progress" | "deferred_integrations" | "completed";
    pending_activation?: boolean;
    skipped_steps?: string[];
    dismissed_until?: string | null;
    selected_plan?: string;
    draft_clinic?: Record<string, unknown>;
  };

  const isPostLaunchClinic =
    Boolean(profile?.created_at) &&
    new Date(String(profile?.created_at)).getTime() >= new Date("2026-12-27T07:00:00Z").getTime();
  const hasEntitlementActivated =
    entitlement?.status === "active" ||
    String((entitlement as { mandate_status?: string } | null)?.mandate_status || "") === "authorized";
  const onboardingIncomplete =
    (!hasEntitlementActivated && onboardingState?.pending_activation === true) ||
    onboardingState?.status === "in_progress" ||
    (isPostLaunchClinic &&
      !hasEntitlementActivated &&
      onboardingState?.status !== "completed" &&
      onboardingState?.status !== "deferred_integrations");

  // Enforce final payment/mandate activation before entering CRM unless Visiting Doctor or Operator
  if (!isVisitingDoctorOnly && !isOperator && onboardingIncomplete) {
    redirect("/onboarding");
  }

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
          currentPeriodEnd: (entitlement as { current_period_end?: string | null }).current_period_end ?? null,
          graceEndsAt: (entitlement as { grace_ends_at?: string | null }).grace_ends_at ?? null,
          cancelAtPeriodEnd: Boolean((entitlement as { cancel_at_period_end?: boolean }).cancel_at_period_end),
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

  const isWaConnected = ["live", "connected", "acceptance_testing", "test"].includes(String(waConn?.status || ""));
  const hasDeferredWhatsapp =
    onboardingState?.status === "deferred_integrations" &&
    !isWaConnected &&
    !isVisitingDoctorOnly &&
    !isOperator &&
    Boolean(organization?.id);

  const isAlreadyOperationalLegacy =
    !isPostLaunchClinic &&
    entitlement?.status === "trialing" &&
    planId !== "launch" &&
    isWaConnected;

  const needsSetupPopup =
    !isVisitingDoctorOnly &&
    !isOperator &&
    Boolean(organization?.id) &&
    (hasDeferredWhatsapp ||
      (!isWaConnected &&
        entitlement?.status !== "active" &&
        onboardingState?.status !== "completed" &&
        !isAlreadyOperationalLegacy));

  const resumeOnboarding = needsSetupPopup
    ? {
        organizationId: organization!.id,
        initialState: {
          ...onboardingState,
          draft_clinic: {
            clinicName: (onboardingState.draft_clinic?.clinicName as string) || profile?.business_name || workspaceName,
            businessCategory: (onboardingState.draft_clinic?.businessCategory as string) || businessCategory,
            primaryPhone: (onboardingState.draft_clinic?.primaryPhone as string) || profile?.primary_phone || "",
            clinicMode: (onboardingState.draft_clinic?.clinicMode as "solo_practitioner" | "multi_doctor_clinic" | "diagnostic_centre") || (profile?.clinic_mode as "solo_practitioner" | "multi_doctor_clinic" | "diagnostic_centre") || "multi_doctor_clinic",
            branches: Array.isArray(onboardingState.draft_clinic?.branches)
              ? (onboardingState.draft_clinic.branches as Array<Record<string, unknown>>).map((b, i) => ({
                  name: String(b.name || (i === 0 ? "Clinic 1" : `Branch ${i + 1}`)),
                  addressLine1: String(b.addressLine1 || ""),
                  city: String(b.city || ""),
                  state: String(b.state || ""),
                  postalCode: String(b.postalCode || ""),
                  googleReviewUrl: String(b.googleReviewUrl || ""),
                }))
              : (branchLocs || []).map((l) => {
                  const addr = (l.address || {}) as Record<string, unknown>;
                  return {
                    name: l.name,
                    addressLine1: String(addr.line1 || ""),
                    city: String(addr.city || ""),
                    state: String(addr.state || ""),
                    postalCode: String(addr.postal_code || ""),
                    googleReviewUrl: String(l.google_review_url || l.google_maps_url || ""),
                  };
                }),
          },
        },
        planId: planId === "launch" ? "pro_growth" : planId,
        doctorCount: doctorCount ?? 0,
        paymentSummary: paymentConn?.upi_vpa
          ? `Direct UPI (${paymentConn.upi_vpa})`
          : paymentConn?.account_label || null,
        whatsappConnected: isWaConnected,
        whatsappStatus: waConn?.status ?? undefined,
        whatsappDisplayAddress: waConn?.display_address ?? null,
        whatsappPhoneNumberId: waConn?.external_phone_number_id ?? null,
        whatsappLastError: waConn?.last_error ?? null,
        metaAppId: process.env.META_APP_ID || "",
        metaConfigId: process.env.META_EMBEDDED_SIGNUP_CONFIG_ID || "",
        assignedVirtualNumber: resolveClinicForwardingDid(voiceCfg).did,
      }
    : null;

  const kycStatus = kycRow?.status || null;
  const kycDaysLeft = kycRow?.due_at ? getRemainingKycDays(kycRow.due_at) : 7;
  const kycBanner =
    !isVisitingDoctorOnly &&
    !isOperator &&
    Boolean(organization?.id) &&
    kycStatus &&
    kycStatus !== "approved"
      ? {
          level: (kycStatus === "rejected" || kycDaysLeft <= 1 ? "critical" : "warning") as "warning" | "critical",
          title:
            kycStatus === "submitted"
              ? "Clinic KYC Under Review (Within 24 Hours)"
              : kycStatus === "rejected"
                ? "Action Needed: Update Clinic Verification Documents"
                : `Complete Clinic KYC (${kycDaysLeft} day${kycDaysLeft === 1 ? "" : "s"} left)`,
          detail:
            kycStatus === "submitted"
              ? "Your documents are uploaded. Inbound Voice & WhatsApp remain active while we verify for Bulk Campaigns."
              : kycStatus === "rejected"
                ? kycRow?.rejection_reason || "Please re-upload a clear copy of your clinic verification documents."
                : "Inbound Voice & WhatsApp bookings are active. Upload PAN, Medical Reg, License & Address Proof to unlock Bulk Campaigns.",
          href: "/app/settings/kyc",
        }
      : null;

  const entFeaturesObj = (entitlement?.features as Record<string, unknown> | null) ?? null;
  const planFeaturesObj = (matchedPlan?.features as Record<string, unknown> | undefined) ?? undefined;
  const resolveSidebarFlag = (key: string): boolean => {
    if (entFeaturesObj && typeof entFeaturesObj[key] === "boolean") {
      return Boolean(entFeaturesObj[key]);
    }
    return Boolean(planFeaturesObj?.[key]);
  };
  const geoAiAllowed = isOperator === true || resolveSidebarFlag("geo_ai_growth");
  const googleReviewsAllowed =
    isOperator === true || geoAiAllowed || resolveSidebarFlag("google_reviews_enabled");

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
      copilotAllowed={Boolean(planFeaturesObj?.clinic_copilot)}
      googleReviewsAllowed={googleReviewsAllowed}
      geoAiAllowed={geoAiAllowed}
      trialBanner={trialBanner}
      voiceAlertBanner={voiceAlertBanner}
      kycBanner={kycBanner}
      resumeOnboarding={resumeOnboarding}
      unreadNotifications={unreadNotifications ?? 0}
      criticalNotifications={criticalNotifications ?? []}
      recentNotifications={recentNotifications ?? []}
      whatsappRates={whatsappRates ?? []}
      branches={branchContext.branches}
      activeBranchId={branchContext.activeBranchId}
      defaultBranchId={branchContext.defaultBranchId}
    >
      {children}
    </AppShell>
  );
}

