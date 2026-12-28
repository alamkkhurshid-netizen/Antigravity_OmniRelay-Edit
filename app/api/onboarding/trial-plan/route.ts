import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { normalizePlanId, SAAS_PLANS } from "@/lib/billing/subscription";
import { cancelCashfreeSubscription } from "@/lib/billing/cashfree";
import { cancelRazorpaySubscription } from "@/lib/billing/razorpay";
import { resolveSharedPlivoDid, sanitizeClinicVirtualDid } from "@/lib/voice/forwarding";

interface DraftVoicePayload {
  bot_name?: string;
  voice_id?: string;
  preset?: "maya_female" | "aarav_male";
  primary_language?: string;
  enabled_languages?: string[];
  greeting_message?: string;
  forwarding_carrier?: string;
  receptionist_phone?: string;
  forwarding_phone_number?: string;
  google_review_url?: string;
}

const VOICE_LABEL_TO_BCP47: Record<string, string> = {
  English: "en-IN",
  Hindi: "hi-IN",
  Bengali: "bn-IN",
  Tamil: "ta-IN",
  Telugu: "te-IN",
  Marathi: "mr-IN",
  Gujarati: "gu-IN",
  Kannada: "kn-IN",
};

function toBcp47Lang(raw?: string): string {
  const clean = String(raw || "").trim();
  if (!clean) return "en-IN";
  if (/^[a-z]{2}-[A-Z]{2}$/.test(clean)) return clean;
  return VOICE_LABEL_TO_BCP47[clean] || "en-IN";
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

  const admin = createAdminClient();
  const { data: ent } = await admin
    .from("entitlements")
    .select("plan_id, status, mandate_gateway, mandate_subscription_id, mandate_status")
    .eq("organization_id", organization.id)
    .maybeSingle();

  // Never allow client callers to spoof a "free" downgrade over an active paid plan,
  // and never trust client-supplied mandate IDs (verified exclusively via /api/billing/verify|webhook).
  let activationResult: unknown = null;
  if (ent?.status === "active" && ent?.plan_id && ent.plan_id !== "free") {
    activationResult = { status: "active", plan_id: ent.plan_id };
  } else if (normalizedPlan === "free") {
    if (ent?.mandate_subscription_id && ent.mandate_status !== "cancelled") {
      try {
        if (ent.mandate_gateway === "cashfree") {
          await cancelCashfreeSubscription(ent.mandate_subscription_id);
        } else if (ent.mandate_gateway === "razorpay") {
          await cancelRazorpaySubscription(ent.mandate_subscription_id, ent.status !== "trialing");
        }
      } catch (cancelErr) {
        const msg = cancelErr instanceof Error ? cancelErr.message : "Could not cancel active AutoPay mandate.";
        if (!/already\s*cancel|cancelled/i.test(msg)) {
          return NextResponse.json({ error: `Cannot switch to Free until AutoPay mandate is cancelled: ${msg}` }, { status: 502 });
        }
      }
    }
    const { data, error } = await admin.rpc("activate_free_saas_plan", {
      p_organization_id: organization.id,
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    activationResult = data;
  } else if (ent?.status === "active") {
    activationResult = { status: "active", plan_id: normalizedPlan };
  } else {
    const verifiedExistingMandate =
      ent?.mandate_status === "authorized" ? ent?.mandate_subscription_id || null : null;
    const { data, error } = await admin.rpc("set_initial_trial_plan", {
      p_organization_id: organization.id,
      p_plan_id: normalizedPlan,
      p_mandate_gateway: verifiedExistingMandate ? ent?.mandate_gateway || null : null,
      p_mandate_subscription_id: verifiedExistingMandate,
      p_branch_count: Math.max(1, Math.min(25, Number(body.branchCount || 1))),
      p_include_geo_addon: Boolean(body.includeGeoAddon),
    });
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    activationResult = data;
  }

  const { data: refreshedEnt } = await admin
    .from("entitlements")
    .select("plan_id, mandate_status, channels")
    .eq("organization_id", organization.id)
    .maybeSingle();
  const effectivePlan = SAAS_PLANS[normalizePlanId(refreshedEnt?.plan_id || normalizedPlan)];
  const hasVoice =
    effectivePlan.features.includes("voice_ai_agent") ||
    effectivePlan.id === "payg";
  const hasWhatsapp =
    (Array.isArray(refreshedEnt?.channels) && refreshedEnt.channels.includes("whatsapp")) ||
    effectivePlan.features.includes("whatsapp_concierge");

  const [{ data: org }, { data: profile }, { data: existingVoice }] = await Promise.all([
    admin.from("organizations").select("name").eq("id", organization.id).maybeSingle(),
    admin.from("onboarding_profiles").select("primary_phone, onboarding_state").eq("organization_id", organization.id).maybeSingle(),
    hasVoice
      ? admin.from("voice_agent_configs").select("virtual_number, vmn_number, operating_hours").eq("org_id", organization.id).maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  if (hasWhatsapp) {
    try {
      const nowIso = new Date().toISOString();
      const rawPortalBase = (process.env.NEXT_PUBLIC_APP_URL || "https://care.synthycon.com").trim().replace(/\/+$/, "");
      const safePortalBase = /^https:\/\/[^\s]+$/i.test(rawPortalBase) ? rawPortalBase : "https://care.synthycon.com";
      await admin.from("whatsapp_booking_settings").upsert(
        {
          organization_id: organization.id,
          enabled: true,
          confirmation_mode: "instant",
          allow_secure_history: true,
          welcome_message: "Welcome. I can help you book an appointment, view an existing booking, or speak with our team.",
          session_timeout_minutes: 30,
          waitlist_offer_minutes: 30,
          patient_portal_base_url: safePortalBase,
          updated_at: nowIso,
        },
        { onConflict: "organization_id" }
      );
      const { data: existingPage } = await admin
        .from("booking_pages")
        .select("id")
        .eq("organization_id", organization.id)
        .maybeSingle();
      if (!existingPage) {
        const rawSlug = (org?.name || "clinic")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "clinic";
        await admin.from("booking_pages").insert({
          organization_id: organization.id,
          slug: `${rawSlug}-${organization.id.slice(0, 6)}`,
          headline: org?.name || "Clinic Appointments",
          description: "Official Online & WhatsApp Booking Page",
          accent_color: "#087fb9",
          active: true,
        });
      }

      const { syncClinicStandardTemplates } = await import("@/lib/whatsapp/meta-template-sync");
      await syncClinicStandardTemplates(admin, organization.id).catch(() => {});
    } catch {
      // Non-fatal: SQL foundation sync also backs up WhatsApp concierge settings
    }
  }

  if (hasVoice) {
    const stateDraft = ((profile?.onboarding_state as Record<string, unknown> | null)?.draft_voice || {}) as DraftVoicePayload;
    const voiceInput: DraftVoicePayload = { ...stateDraft, ...(body.draftVoice || {}) };
    const clinicName = org?.name || "Synthycon Clinic";
    const resolvedVoiceId =
      voiceInput.voice_id?.trim() ||
      (voiceInput.preset === "aarav_male" ? "694f9389-aac1-45b6-b726-9d9369183238" : "47f3bbb1-2085-4f86-9955-261529f51946");
    const botName = (voiceInput.bot_name || (voiceInput.preset === "aarav_male" ? "Aarav" : "Maya")).trim();
    const rawLangs = Array.isArray(voiceInput.enabled_languages) && voiceInput.enabled_languages.length
      ? voiceInput.enabled_languages
      : ["English", "Hindi"];
    const langs = Array.from(new Set(rawLangs.map((l) => toBcp47Lang(l))));
    const primaryLang = toBcp47Lang(voiceInput.primary_language || rawLangs[0]);
    const greeting =
      (voiceInput.greeting_message || "").trim() ||
      `Namaste! Thank you for calling ${clinicName}. I am ${botName}, your automated assistant. How can I help you with an appointment today?`;
    const receptionistPhone = (voiceInput.receptionist_phone || profile?.primary_phone || "").trim();
    const forwardingPhone = (voiceInput.forwarding_phone_number || receptionistPhone).trim();
    const assignedDid =
      sanitizeClinicVirtualDid(existingVoice?.vmn_number) ||
      sanitizeClinicVirtualDid(existingVoice?.virtual_number) ||
      resolveSharedPlivoDid();
    const prevHours =
      existingVoice?.operating_hours && typeof existingVoice.operating_hours === "object"
        ? (existingVoice.operating_hours as Record<string, unknown>)
        : { mon_sat: "09:00 - 19:00", sunday: "closed" };
    const prevPersona =
      prevHours._persona_settings && typeof prevHours._persona_settings === "object"
        ? (prevHours._persona_settings as Record<string, unknown>)
        : {};

    const baseVoicePayload = {
      org_id: organization.id,
      clinic_name: clinicName,
      virtual_number: assignedDid,
      emergency_fallback_number: receptionistPhone,
      forwarding_phone_number: forwardingPhone,
      telephony_mode: "smart_forwarding",
      forwarding_carrier: voiceInput.forwarding_carrier || "airtel",
      operating_hours: {
        ...prevHours,
        _persona_settings: {
          ...prevPersona,
          bot_name: botName,
          voice_id: resolvedVoiceId,
          primary_language: primaryLang,
          receptionist_phone: receptionistPhone,
          greeting_message: greeting,
          auto_language_switch: true,
          enabled_languages: langs,
          onboarding_completed: true,
        },
      },
      is_active: true,
      updated_at: new Date().toISOString(),
    };

    let { error: voiceErr } = await admin.from("voice_agent_configs").upsert(
      {
        ...baseVoicePayload,
        primary_language: primaryLang,
        auto_detect_language: true,
        supported_languages: langs,
      },
      { onConflict: "org_id" }
    );
    if (voiceErr && /column|PGRST204|42703/i.test(voiceErr.message || "")) {
      const retry = await admin.from("voice_agent_configs").upsert(baseVoicePayload, { onConflict: "org_id" });
      voiceErr = retry.error;
    }
    if (voiceErr) {
      return NextResponse.json({ error: `Trial activated, but voice config failed to save: ${voiceErr.message}` }, { status: 500 });
    }
  }

  return NextResponse.json({ ok: true, trial: activationResult });
}
