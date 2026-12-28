import { redirect } from "next/navigation";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { WorkspaceForm } from "./workspace-form";
import { ServiceKillSwitchCard } from "@/components/settings/service-kill-switch-card";
import { ConnectedNetworkCard } from "@/components/settings/connected-network-card";
import { PaymentAccountCard } from "@/components/settings/payment-account-card";
import { parseServiceControls } from "@/lib/service-controls";
import { sanitizeHttpsLocationUrl, type OnboardingBranchDraft } from "@/lib/onboarding/plan-steps";

export default async function BusinessSetupPage({
  searchParams,
}: {
  searchParams?: Promise<{ tab?: string }>;
}) {
  const { supabase, organization, isVisitingDoctorOnly } = await getWorkspace();
  if (isVisitingDoctorOnly) redirect("/app/my-chambers");
  if (!organization) redirect("/onboarding");

  const resolvedParams = (await searchParams) ?? {};
  const rawTab = resolvedParams.tab;
  const initialTab =
    rawTab === "doctors" || rawTab === "locations" || rawTab === "channels" || rawTab === "dispatch"
      ? rawTab
      : "profile";

  const [{ data: profile }, { data: initialLocations }, { data: services }, { data: resources }, { data: providerProfiles }, { data: assignments }, { data: assignmentServices }, { data: chamberRules }, { data: paymentGateway }, {data:departments}, {data:providerDepartments}, {data:calendarConnections}] = await Promise.all([
    supabase.from("onboarding_profiles").select("*").eq("organization_id", organization.id).maybeSingle(),
    supabase.from("business_locations").select("*").eq("organization_id", organization.id).order("created_at"),
    supabase.from("organization_services").select("*").eq("organization_id", organization.id).order("created_at"),
    supabase.from("booking_resources").select("*").eq("organization_id", organization.id).eq("active", true).order("created_at"),
    supabase.from("provider_profiles").select("*").eq("organization_id", organization.id),
    supabase.from("provider_location_assignments").select("*").eq("organization_id", organization.id).order("created_at"),
    supabase.from("provider_location_services").select("*").eq("organization_id", organization.id),
    supabase.from("availability_rules").select("*").eq("organization_id", organization.id).not("location_id", "is", null).order("weekday").order("start_time"),
    supabase.from("payment_gateway_connections").select("provider,status,account_label,last_verified_at").eq("organization_id", organization.id).in("status", ["test", "live"]).order("updated_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("clinic_departments").select("id,name,code,description,active,sort_order").eq("organization_id",organization.id).order("sort_order").order("name"),
    supabase.from("provider_departments").select("department_id,resource_id,primary_department").eq("organization_id",organization.id),
    supabase.from("google_calendar_connections").select("resource_id,expires_at").eq("organization_id",organization.id)
  ]);

  let locations = initialLocations ?? [];
  const draftBranches = Array.isArray(
    (profile?.onboarding_state as { draft_clinic?: { branches?: OnboardingBranchDraft[] } } | null)?.draft_clinic?.branches
  )
    ? ((profile?.onboarding_state as { draft_clinic?: { branches?: OnboardingBranchDraft[] } }).draft_clinic!.branches ?? [])
    : [];

  // Reconcile any onboarding branches/addresses that failed pre-activation sync
  if (draftBranches.length > 0) {
    const needsFirstHeal =
      locations.length === 1 &&
      (/^clinic\s+1$/i.test(String(locations[0].name || "").trim()) ||
        !locations[0].address ||
        Object.keys(locations[0].address as Record<string, unknown>).length === 0) &&
      Boolean(draftBranches[0]?.addressLine1 || draftBranches[0]?.name);

    const hasMissingBranches = draftBranches.some(
      (b) => b.name && !locations.some((l) => String(l.name || "").trim().toLowerCase() === b.name.trim().toLowerCase())
    );

    if (needsFirstHeal || hasMissingBranches) {
      try {
        const admin = createAdminClient();
        for (let idx = 0; idx < draftBranches.length; idx++) {
          const b = draftBranches[idx];
          const bName = String(b?.name || "").trim();
          if (bName.length < 2) continue;
          const safeUrl = sanitizeHttpsLocationUrl(b?.googleReviewUrl);
          const addrJson: Record<string, string> = {};
          if (b?.addressLine1?.trim()) addrJson.line1 = b.addressLine1.trim();
          if (b?.city?.trim()) addrJson.city = b.city.trim();
          if (b?.state?.trim()) addrJson.state = b.state.trim();
          if (b?.postalCode?.trim()) addrJson.postal_code = b.postalCode.trim();

          const existingMatch = locations.find(
            (l) => String(l.name || "").trim().toLowerCase() === bName.toLowerCase()
          ) ?? (idx === 0 && needsFirstHeal ? locations[0] : undefined);

          if (existingMatch) {
            const hasEmptyAddr = !existingMatch.address || Object.keys(existingMatch.address as Record<string, unknown>).length === 0;
            if (hasEmptyAddr || needsFirstHeal || (!existingMatch.google_review_url && safeUrl)) {
              await admin
                .from("business_locations")
                .update({
                  name: bName,
                  phone: existingMatch.phone || (profile?.primary_phone as string | null) || null,
                  ...(Object.keys(addrJson).length > 0 && hasEmptyAddr ? { address: addrJson } : {}),
                  ...(safeUrl && !existingMatch.google_review_url ? { google_review_url: safeUrl, google_maps_url: safeUrl } : {}),
                  updated_at: new Date().toISOString(),
                })
                .eq("id", existingMatch.id)
                .eq("organization_id", organization.id);
            }
          } else {
            await admin
              .from("business_locations")
              .insert({
                organization_id: organization.id,
                name: bName,
                location_type: idx === 0 ? "clinic" : "branch",
                timezone: "Asia/Kolkata",
                phone: (profile?.primary_phone as string | null) || null,
                address: addrJson,
                google_review_url: safeUrl,
                google_maps_url: safeUrl,
                active: true,
              })
              .then(() => null, () => null);
          }
        }
        const { data: refreshedLocations } = await admin
          .from("business_locations")
          .select("*")
          .eq("organization_id", organization.id)
          .order("created_at");
        if (refreshedLocations) locations = refreshedLocations;
      } catch {
        // Non-fatal fallback to initialLocations
      }
    }
  }

  return (
    <WorkspaceForm
      organization={organization}
      profile={profile}
      initialTab={initialTab}
      locations={locations}
      services={services ?? []}
      resources={resources ?? []}
      providerProfiles={providerProfiles ?? []}
      assignments={assignments ?? []}
      assignmentServices={assignmentServices ?? []}
      chamberRules={chamberRules ?? []}
      paymentGateway={paymentGateway}
      departments={departments??[]}
      providerDepartments={providerDepartments??[]}
      calendarConnections={calendarConnections??[]}
      channelsSlot={
        <div className="space-y-5">
          <PaymentAccountCard />
          <ServiceKillSwitchCard initialControls={parseServiceControls(organization.extra)} />
          <ConnectedNetworkCard />
        </div>
      }
    />
  );
}
