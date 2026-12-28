import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { FloatingOnboardingModal } from "@/components/onboarding/FloatingOnboardingModal";
import { normalizePlanId } from "@/lib/billing/subscription";
import { normalizeBranchDrafts, type OnboardingStatePayload } from "@/lib/onboarding/plan-steps";
import { resolveClinicForwardingDid, resolveSharedPlivoDid } from "@/lib/voice/forwarding";
import { getCashfreeSubscription, isCashfreeConfigured } from "@/lib/billing/cashfree";

function getRecentPendingCutoffIso(hours = 48): string {
  return new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) ?? {};
  const rawDoc = typeof params.doc === "string" ? params.doc.trim().toUpperCase() : "";
  const rawPlan = typeof params.plan === "string" ? params.plan.trim() : "";
  const rawGeo = typeof params.geo === "string" ? params.geo.trim() : "";
  const rawBranches = typeof params.branches === "string" ? params.branches.trim() : "";
  const rawTrial = typeof params.trial === "string" ? params.trial.trim() : "";
  const returnSubscriptionId = typeof params.subscription_id === "string" ? params.subscription_id.trim() : "";

  const nextParams = new URLSearchParams();
  if (rawDoc) nextParams.set("doc", rawDoc);
  if (rawPlan) nextParams.set("plan", rawPlan);
  if (rawGeo) nextParams.set("geo", rawGeo);
  if (rawBranches) nextParams.set("branches", rawBranches);
  if (rawTrial) nextParams.set("trial", rawTrial);
  const onboardingNext = nextParams.toString() ? `/onboarding?${nextParams.toString()}` : "/onboarding";

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect(nextParams.toString() ? `/login?next=${encodeURIComponent(onboardingNext)}` : "/login");
  }

  const { data: existingAgent } = await supabase
    .from("agents")
    .select("organization_id")
    .eq("user_id", user.id)
    .eq("ai", false)
    .limit(1)
    .maybeSingle();

  const existingOrgId = existingAgent?.organization_id ?? null;
  let initialState: OnboardingStatePayload | null = null;
  let doctorCount = 0;
  let paymentSummary: string | null = null;
  let whatsappConnected = false;
  let whatsappStatus: string | undefined = undefined;
  let whatsappDisplayAddress: string | null = null;
  let whatsappPhoneNumberId: string | null = null;
  let whatsappLastError: string | null = null;
  let assignedVirtualNumber: string | null = resolveSharedPlivoDid();
  let recoveredSubscriptionId = "";

  if (existingOrgId && !rawDoc) {
    const admin = createAdminClient();
    const [
      { data: orgRow },
      { data: profile },
      { data: ent },
      { count: docsCount },
      { data: payConn },
      { data: waConn },
      { data: voiceCfg },
      { data: branchLocs },
    ] = await Promise.all([
      admin
        .from("organizations")
        .select("extra")
        .eq("id", existingOrgId)
        .maybeSingle(),
      admin
        .from("onboarding_profiles")
        .select("business_name, business_category, primary_phone, email, clinic_mode, onboarding_state, created_at")
        .eq("organization_id", existingOrgId)
        .maybeSingle(),
      admin
        .from("entitlements")
        .select("plan_id, status, mandate_verified:mandate_status, mandate_subscription_id")
        .eq("organization_id", existingOrgId)
        .maybeSingle(),
      admin
        .from("booking_resources")
        .select("id", { count: "exact", head: true })
        .eq("organization_id", existingOrgId)
        .eq("active", true),
      admin
        .from("payment_gateway_connections")
        .select("provider, settlement_mode, status, account_label, upi_vpa")
        .eq("organization_id", existingOrgId)
        .in("status", ["live", "test", "connected"])
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from("channel_connections")
        .select("status, display_address, external_phone_number_id, last_error")
        .eq("organization_id", existingOrgId)
        .eq("channel", "whatsapp")
        .eq("provider", "meta_cloud")
        .maybeSingle(),
      admin
        .from("voice_agent_configs")
        .select("virtual_number, vmn_number")
        .eq("org_id", existingOrgId)
        .maybeSingle(),
      admin
        .from("business_locations")
        .select("name, address, email, google_review_url, google_maps_url")
        .eq("organization_id", existingOrgId)
        .eq("active", true)
        .order("created_at", { ascending: true }),
    ]);

    const orgExtra = (orgRow?.extra || {}) as Record<string, unknown>;
    const savedState = (profile?.onboarding_state || {}) as OnboardingStatePayload;
    const isWaLive = ["live", "connected", "acceptance_testing", "test"].includes(String(waConn?.status || ""));
    const isLegacyOrg =
      Boolean(profile?.created_at) &&
      new Date(String(profile?.created_at)).getTime() < new Date("2026-12-27T07:00:00Z").getTime();
    const isLegacyCompleted =
      Object.keys(savedState).length === 0 &&
      (ent?.status === "active" || (isLegacyOrg && orgExtra.onboarding_status === "completed" && isWaLive));
    const isCompleted =
      isLegacyCompleted ||
      savedState.status === "completed" ||
      (savedState.pending_activation === false && savedState.status !== "in_progress" && savedState.status !== "deferred_integrations");

    // Only bypass onboarding if completed and subscription/trial is active
    if (isCompleted && !returnSubscriptionId && ["active", "trialing"].includes(String(ent?.status || ""))) {
      redirect("/app");
    }

    const hydratedMandateVerified =
      Boolean(savedState.mandate_verified) || String(ent?.mandate_verified || "") === "authorized";

    // Auto-recover recently authorized Cashfree AutoPay mandate if browser return was interrupted
    // (e.g., session re-login) so the owner is never asked to pay ₹1 twice.
    if (
      !returnSubscriptionId &&
      !hydratedMandateVerified &&
      !ent?.mandate_subscription_id &&
      isCashfreeConfigured()
    ) {
      const sinceIso = getRecentPendingCutoffIso(48);
      const { data: pendingSubOrder } = await admin
        .from("saas_billing_orders")
        .select("provider_order_id")
        .eq("organization_id", existingOrgId)
        .eq("provider", "cashfree")
        .eq("status", "pending")
        .like("provider_order_id", "sub_%")
        .gte("created_at", sinceIso)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (pendingSubOrder?.provider_order_id) {
        try {
          const cfSub = await getCashfreeSubscription(pendingSubOrder.provider_order_id);
          const subDetails = (cfSub.subscription_details || {}) as Record<string, unknown>;
          const cfStatus = String(
            subDetails.subscription_status || cfSub.subscription_status || cfSub.status || ""
          ).toUpperCase();
          if (["ACTIVE", "AUTHENTICATED", "BANK_APPROVAL_PENDING"].includes(cfStatus)) {
            recoveredSubscriptionId = pendingSubOrder.provider_order_id;
          }
        } catch {
          // Non-fatal: fall through to Step 7 cleanly
        }
      }
    }

    const hydratedBranches = normalizeBranchDrafts({
      count: Math.max(savedState.branch_count || 1, (branchLocs || []).length || 1),
      branches: savedState.draft_clinic?.branches?.length
        ? savedState.draft_clinic.branches
        : (branchLocs || []).map((l) => {
            const addr = (l.address || {}) as Record<string, unknown>;
            return {
              name: l.name,
              addressLine1: String(addr.line1 || ""),
              city: String(addr.city || ""),
              state: String(addr.state || ""),
              postalCode: String(addr.postal_code || ""),
              deskEmail: String((l as { email?: string | null }).email || ""),
              googleReviewUrl: String(l.google_review_url || l.google_maps_url || ""),
            };
          }),
      branchNames: savedState.draft_clinic?.branchNames,
      fallbackGoogleReviewUrl: savedState.draft_clinic?.googleReviewUrl,
    });

    initialState = {
      ...savedState,
      mandate_verified: hydratedMandateVerified,
      mandate_subscription_id: savedState.mandate_subscription_id || ent?.mandate_subscription_id || null,
      draft_clinic: {
        clinicName: savedState.draft_clinic?.clinicName || profile?.business_name || "",
        businessCategory: savedState.draft_clinic?.businessCategory || profile?.business_category || "Healthcare",
        primaryPhone: savedState.draft_clinic?.primaryPhone || profile?.primary_phone || "",
        clinicEmail: savedState.draft_clinic?.clinicEmail || profile?.email || user?.email || "",
        clinicMode: savedState.draft_clinic?.clinicMode || (profile?.clinic_mode as "solo_practitioner" | "multi_doctor_clinic" | "diagnostic_centre") || "multi_doctor_clinic",
        branchNames: hydratedBranches.map((b) => b.name),
        branches: hydratedBranches,
        googleReviewUrl: hydratedBranches[0]?.googleReviewUrl || savedState.draft_clinic?.googleReviewUrl || "",
      },
    };
    doctorCount = docsCount ?? 0;
    if (payConn && ["live", "test", "connected"].includes(String(payConn.status || ""))) {
      paymentSummary = payConn.upi_vpa
        ? `Direct UPI (${payConn.upi_vpa})`
        : payConn.account_label || payConn.provider?.toUpperCase() || "Connected";
    }
    whatsappStatus = waConn?.status ?? undefined;
    whatsappConnected = ["live", "connected", "acceptance_testing", "test"].includes(String(waConn?.status || ""));
    whatsappDisplayAddress = waConn?.display_address ?? null;
    whatsappPhoneNumberId = waConn?.external_phone_number_id ?? null;
    whatsappLastError = waConn?.last_error ?? null;
    const cfgDid = resolveClinicForwardingDid(voiceCfg).did;
    if (cfgDid) assignedVirtualNumber = cfgDid;
  }

  const normalizedInitialPlan = rawPlan
    ? normalizePlanId(rawPlan)
    : initialState?.selected_plan || "pro_growth";

  return (
    <FloatingOnboardingModal
      mode="standalone"
      organizationId={existingOrgId}
      initialState={initialState}
      initialPlan={normalizedInitialPlan}
      initialBillingChoice={rawTrial === "0" || rawTrial === "direct" ? "direct_paid" : "trial_7d"}
      initialGeo={rawGeo === "1" || rawGeo === "true"}
      initialBranches={rawBranches ? Math.max(1, Number(rawBranches) || 1) : 1}
      planPreselected={Boolean(rawPlan) || Boolean(initialState?.plan_preselected)}
      initialDoctorCount={doctorCount}
      initialPaymentSummary={paymentSummary}
      initialWhatsappConnected={whatsappConnected}
      initialWhatsappStatus={whatsappStatus}
      initialWhatsappDisplayAddress={whatsappDisplayAddress}
      initialWhatsappPhoneNumberId={whatsappPhoneNumberId}
      initialWhatsappLastError={whatsappLastError}
      metaAppId={process.env.META_APP_ID || ""}
      metaConfigId={process.env.META_EMBEDDED_SIGNUP_CONFIG_ID || ""}
      assignedVirtualNumber={assignedVirtualNumber}
      docCode={rawDoc}
      returnSubscriptionId={returnSubscriptionId || recoveredSubscriptionId}
    />
  );
}
