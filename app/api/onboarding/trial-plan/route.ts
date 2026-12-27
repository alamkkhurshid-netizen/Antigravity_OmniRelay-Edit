import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { normalizePlanId, SAAS_PLANS } from "@/lib/billing/subscription";

interface DraftVoicePayload {
  bot_name?: string;
  primary_language?: string;
  enabled_languages?: string[];
  greeting_message?: string;
  forwarding_carrier?: string;
  receptionist_phone?: string;
  forwarding_phone_number?: string;
  google_review_url?: string;
}

export async function POST(request: Request) {
  const { user, organization, memberRole } = await getWorkspace();
  if (!user || !organization?.id) {
    return NextResponse.json({ error: "Workspace authentication required." }, { status: 401 });
  }
  if (!["owner", "admin"].includes(String(memberRole ?? "").toLowerCase())) {
    return NextResponse.json({ error: "Owner/Admin required." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    planId?: string;
    mandateGateway?: "cashfree" | "razorpay" | null;
    mandateSubscriptionId?: string | null;
    branchCount?: number;
    includeGeoAddon?: boolean;
    draftVoice?: DraftVoicePayload;
  };
  const normalizedPlan = normalizePlanId(body.planId || "starter");
  const planDef = SAAS_PLANS[normalizedPlan];

  const admin = createAdminClient();
  const { data: ent } = await admin
    .from("entitlements")
    .select("status, mandate_subscription_id")
    .eq("organization_id", organization.id)
    .maybeSingle();

  // For Free tier, invoke activate_free_saas_plan cleanly
  let activationResult: unknown = null;
  if (normalizedPlan === "free") {
    const { data, error } = await admin.rpc("activate_free_saas_plan", {
      p_organization_id: organization.id,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    activationResult = data;
  } else if (ent?.status === "active") {
    // Already paid/active via direct checkout -> keep active & apply voice defaults cleanly
    activationResult = { status: "active", plan_id: normalizedPlan };
  } else {
    const { data, error } = await admin.rpc("set_initial_trial_plan", {
      p_organization_id: organization.id,
      p_plan_id: normalizedPlan,
      p_mandate_gateway: body.mandateGateway || null,
      p_mandate_subscription_id: body.mandateSubscriptionId || ent?.mandate_subscription_id || null,
      p_branch_count: Math.max(1, Math.min(25, Number(body.branchCount || 1))),
      p_include_geo_addon: Boolean(body.includeGeoAddon),
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    activationResult = data;
  }

  // Auto-apply Maya Voice AI defaults/draft right when plan activates (zero post-onboarding settings!)
  const hasVoice =
    planDef.features.includes("voice_ai_agent") ||
    normalizedPlan === "payg";
  if (hasVoice) {
    const [{ data: org }, { data: profile }] = await Promise.all([
      admin.from("organizations").select("name").eq("id", organization.id).maybeSingle(),
      admin.from("onboarding_profiles").select("primary_phone, onboarding_state").eq("organization_id", organization.id).maybeSingle(),
    ]);
    const stateDraft = ((profile?.onboarding_state as Record<string, unknown> | null)?.draft_voice || {}) as DraftVoicePayload;
    const voiceInput: DraftVoicePayload = { ...stateDraft, ...(body.draftVoice || {}) };
    const clinicName = org?.name || "Synthycon Clinic";
    const botName = (voiceInput.bot_name || "Maya").trim();
    const langs = Array.isArray(voiceInput.enabled_languages) && voiceInput.enabled_languages.length
      ? voiceInput.enabled_languages
      : ["English", "Hindi"];
    const greeting =
      (voiceInput.greeting_message || "").trim() ||
      `Namaste! Thank you for calling ${clinicName}. I am ${botName}, your automated assistant. How can I help you with an appointment today?`;

    await admin.from("voice_agent_configs").upsert(
      {
        org_id: organization.id,
        clinic_name: clinicName,
        bot_name: botName,
        primary_language: voiceInput.primary_language || langs[0] || "English",
        auto_language_switch: true,
        enabled_languages: langs,
        greeting_message: greeting,
        receptionist_phone: (voiceInput.receptionist_phone || profile?.primary_phone || "").trim(),
        forwarding_phone_number: (voiceInput.forwarding_phone_number || voiceInput.receptionist_phone || profile?.primary_phone || "").trim(),
        telephony_mode: "smart_forwarding",
        forwarding_carrier: voiceInput.forwarding_carrier || "airtel",
        is_active: true,
        onboarding_completed: true,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "org_id" }
    );
  }

  return NextResponse.json({ ok: true, trial: activationResult });
}
