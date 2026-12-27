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
      .select("id, name, active")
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
      .select("bot_name, primary_language, enabled_languages, greeting_message, forwarding_carrier, receptionist_phone, onboarding_completed")
      .eq("org_id", organization.id)
      .maybeSingle(),
  ]);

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
    voiceConfig: voiceCfg ?? null,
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
    clinicMode?: string;
    branchNames?: string[];
  };

  const nextState = body.state && typeof body.state === "object" ? body.state : {};
  const { data, error } = await supabase.rpc("upsert_onboarding_state", {
    p_organization_id: orgId,
    p_state: nextState,
    p_clinic_name: body.clinicName ?? null,
    p_business_category: body.businessCategory ?? null,
    p_primary_phone: body.primaryPhone ?? null,
    p_clinic_mode: body.clinicMode ?? null,
    p_branch_names: Array.isArray(body.branchNames) ? body.branchNames : null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, state: data }, { headers: { "Cache-Control": "no-store" } });
}
