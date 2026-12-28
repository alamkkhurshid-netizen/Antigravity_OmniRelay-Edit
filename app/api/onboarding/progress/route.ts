import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";

export async function GET() {
  const { user, organization, supabase } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!organization?.id) {
    return NextResponse.json({
      hasWorkspace: false,
      onboardingState: null,
    });
  }

  const admin = createAdminClient();
  const [
    { data: profile },
    { data: ent },
    { data: locations },
    { count: doctorCount },
    { data: paymentConn },
    { data: waChannel },
    { data: voiceCfg },
  ] = await Promise.all([
    admin
      .from("onboarding_profiles")
      .select("business_name, business_category, primary_phone, clinic_mode, onboarding_state")
      .eq("organization_id", organization.id)
      .maybeSingle(),
    admin
      .from("entitlements")
      .select("plan_id, status, trial_ends_at, mandate_status, mandate_gateway, mandate_subscription_id, cancel_at_period_end, extra")
      .eq("organization_id", organization.id)
      .maybeSingle(),
    supabase
      .from("business_locations")
      .select("id, name, address, phone, google_review_url, google_maps_url, active")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("created_at", { ascending: true }),
    supabase
      .from("booking_resources")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organization.id)
      .eq("active", true),
    admin
      .from("payment_gateway_connections")
      .select("provider, settlement_mode, status, account_label, upi_vpa")
      .eq("organization_id", organization.id)
      .in("status", ["live", "test", "connected"])
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    admin
      .from("channel_connections")
      .select("id, status, display_address, external_phone_number_id, external_account_id, last_error, capabilities")
      .eq("organization_id", organization.id)
      .eq("channel", "whatsapp")
      .eq("provider", "meta_cloud")
      .maybeSingle(),
    admin
      .from("voice_agent_configs")
      .select("org_id, clinic_name, virtual_number, vmn_number, emergency_fallback_number, forwarding_phone_number, forwarding_carrier, operating_hours, is_active")
      .eq("org_id", organization.id)
      .maybeSingle(),
  ]);

  const rawHours = (voiceCfg?.operating_hours as Record<string, unknown> | null) ?? {};
  const persona = (rawHours._persona_settings as Record<string, unknown> | null) ?? {};
  const normalizedVoiceConfig = voiceCfg
    ? {
        ...voiceCfg,
        bot_name: (persona.bot_name as string) || "Maya",
        voice_id: (persona.voice_id as string) || "47f3bbb1-2085-4f86-9955-261529f51946",
        primary_language: (persona.primary_language as string) || "en-IN",
        enabled_languages: Array.isArray(persona.enabled_languages) ? persona.enabled_languages : ["en-IN", "hi-IN"],
        greeting_message: (persona.greeting_message as string) || "",
        receptionist_phone: (persona.receptionist_phone as string) || voiceCfg.emergency_fallback_number || "",
        onboarding_completed: Boolean(persona.onboarding_completed),
      }
    : null;

  return NextResponse.json({
    hasWorkspace: true,
    organizationId: organization.id,
    organizationName: organization.name,
    organizationExtra: organization.extra ?? {},
    profile: profile ?? null,
    onboardingState: (profile?.onboarding_state as Record<string, unknown> | null) ?? {},
    entitlement: ent ?? null,
    locations: locations ?? [],
    doctorCount: doctorCount ?? 0,
    paymentConnected: Boolean(paymentConn && ["live", "test", "connected"].includes(String(paymentConn.status || ""))),
    paymentConnection: paymentConn ?? null,
    whatsappConnected: Boolean(
      waChannel && ["live", "connected", "acceptance_testing", "test"].includes(String(waChannel.status || ""))
    ),
    whatsappChannel: waChannel ?? null,
    voiceConfig: normalizedVoiceConfig,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: Request) {
  const { user, organization: initialOrg, supabase, memberRole: initialRole } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Your session expired. Please sign in again.", code: "SESSION_EXPIRED" }, { status: 401 });
  }

  let orgId = initialOrg?.id ?? null;
  let role = initialRole;
  if (!orgId) {
    const admin = createAdminClient();
    const { data: fallbackAgent } = await admin
      .from("agents")
      .select("organization_id, extra")
      .eq("user_id", user.id)
      .eq("ai", false)
      .limit(1)
      .maybeSingle();
    if (fallbackAgent?.organization_id) {
      orgId = fallbackAgent.organization_id;
      role = ((fallbackAgent.extra as Record<string, unknown> | null)?.role as "owner" | "admin" | "member") || "owner";
    }
  }

  if (!orgId) {
    return NextResponse.json({ error: "Complete Clinic Identity first." }, { status: 409 });
  }
  if (!["owner", "admin"].includes(String(role ?? "").toLowerCase())) {
    return NextResponse.json({ error: "Owner/Admin required." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    state?: Record<string, unknown>;
    clinicName?: string;
    businessCategory?: string;
    primaryPhone?: string;
    clinicEmail?: string;
    clinicMode?: string;
    branchNames?: string[];
    branches?: Array<{
      name?: string;
      addressLine1?: string;
      city?: string;
      state?: string;
      postalCode?: string;
      phone?: string;
      deskEmail?: string;
      googleReviewUrl?: string;
    }>;
  };

  const nextState = body.state && typeof body.state === "object" ? body.state : {};
  const incomingBranches = Array.isArray(body.branches)
    ? body.branches
    : Array.isArray((nextState.draft_clinic as Record<string, unknown> | undefined)?.branches)
      ? ((nextState.draft_clinic as Record<string, unknown>).branches as Array<{
          name?: string;
          addressLine1?: string;
          city?: string;
          state?: string;
          postalCode?: string;
          phone?: string;
          deskEmail?: string;
          googleReviewUrl?: string;
        }>)
      : [];

  // Pass p_branch_names = null when structured branches are present so legacy RPCs don't
  // insert invalid capitalized 'Clinic' location_type before syncing below via admin.
  const { data, error } = await supabase.rpc("upsert_onboarding_state", {
    p_organization_id: orgId,
    p_state: nextState,
    p_clinic_name: body.clinicName ?? null,
    p_business_category: body.businessCategory ?? null,
    p_primary_phone: body.primaryPhone ?? null,
    p_clinic_mode: body.clinicMode ?? null,
    p_branch_names: incomingBranches.length > 0 ? null : Array.isArray(body.branchNames) ? body.branchNames : null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  // Sync explicit clinic notification email (or fallback to owner login email) into onboarding_profiles.email
  const draftClinicEmail = String(
    body.clinicEmail ||
      (nextState.draft_clinic as Record<string, unknown> | undefined)?.clinicEmail ||
      ""
  ).trim();
  if (draftClinicEmail && draftClinicEmail.includes("@")) {
    const adminEmailSync = createAdminClient();
    await adminEmailSync
      .from("onboarding_profiles")
      .update({ email: draftClinicEmail, updated_at: new Date().toISOString() })
      .eq("organization_id", orgId);
  } else if (user.email) {
    const adminEmailSync = createAdminClient();
    await adminEmailSync
      .from("onboarding_profiles")
      .update({ email: user.email, updated_at: new Date().toISOString() })
      .eq("organization_id", orgId)
      .is("email", null);
  }

  if (incomingBranches.length > 0) {
    const admin = createAdminClient();
    const { sanitizeHttpsLocationUrl } = await import("@/lib/onboarding/plan-steps");
    const { data: existingLocs } = await admin
      .from("business_locations")
      .select("id, name, address, google_review_url, google_maps_url")
      .eq("organization_id", orgId)
      .eq("active", true)
      .order("created_at", { ascending: true });

    const existingList = existingLocs ?? [];
    const claimedIds = new Set<string>();
    const branchSyncWarnings: string[] = [];

    for (let idx = 0; idx < incomingBranches.length; idx++) {
      const b = incomingBranches[idx];
      const branchName = String(b?.name || (idx === 0 ? "Clinic 1" : `Branch ${idx + 1}`)).trim();
      if (branchName.length < 2) continue;

      const safeUrl = sanitizeHttpsLocationUrl(b?.googleReviewUrl);
      const addrJson: Record<string, string> = {};
      if (b?.addressLine1?.trim()) addrJson.line1 = b.addressLine1.trim();
      if (b?.city?.trim()) addrJson.city = b.city.trim();
      if (b?.state?.trim()) addrJson.state = b.state.trim();
      if (b?.postalCode?.trim()) addrJson.postal_code = b.postalCode.trim();

      const matchedByName = existingList.find(
        (l) => !claimedIds.has(l.id) && String(l.name).trim().toLowerCase() === branchName.toLowerCase()
      );
      const fallbackUnclaimed = existingList.find(
        (l, eIdx) => eIdx === idx && !claimedIds.has(l.id) && /^(clinic|chamber|branch)\s+\d+$/i.test(String(l.name).trim())
      );
      const targetRow = matchedByName || fallbackUnclaimed || (idx === 0 ? existingList[0] : undefined);

      if (targetRow) {
        claimedIds.add(targetRow.id);
        const branchPhone = String(b?.phone || "").trim() || body.primaryPhone?.trim() || undefined;
        const deskEmail = String(b?.deskEmail || "").trim().toLowerCase();
        const { error: updErr } = await admin
          .from("business_locations")
          .update({
            name: branchName,
            phone: branchPhone,
            ...(deskEmail && deskEmail.includes("@") ? { email: deskEmail } : {}),
            ...(Object.keys(addrJson).length > 0 ? { address: addrJson } : {}),
            ...(safeUrl ? { google_review_url: safeUrl, google_maps_url: safeUrl } : {}),
            active: true,
            updated_at: new Date().toISOString(),
          })
          .eq("id", targetRow.id)
          .eq("organization_id", orgId);
        if (updErr) branchSyncWarnings.push(updErr.message);
      } else {
        const branchPhone = String(b?.phone || "").trim() || body.primaryPhone?.trim() || null;
        const deskEmail = String(b?.deskEmail || "").trim().toLowerCase();
        const { data: insertedLoc, error: insErr } = await admin
          .from("business_locations")
          .insert({
            organization_id: orgId,
            name: branchName,
            location_type: idx === 0 ? "clinic" : "branch",
            timezone: "Asia/Kolkata",
            phone: branchPhone,
            ...(deskEmail && deskEmail.includes("@") ? { email: deskEmail } : {}),
            address: addrJson,
            google_review_url: safeUrl,
            google_maps_url: safeUrl,
            created_by: user.id,
            active: true,
          })
          .select("id")
          .maybeSingle();
        if (insertedLoc?.id) claimedIds.add(insertedLoc.id);
        // If branch limit applies pre-activation, branches are persisted in onboarding_state
        // and auto-created by set_initial_trial_plan once the plan activates in Step 7.
        if (insErr && !/Branch limit reached/i.test(insErr.message)) {
          branchSyncWarnings.push(insErr.message);
        }
      }
    }

    if (branchSyncWarnings.length > 0) {
      console.warn("[onboarding/progress] Branch sync notes:", branchSyncWarnings);
    }
  }

  return NextResponse.json({ ok: true, state: data }, { headers: { "Cache-Control": "no-store" } });
}
