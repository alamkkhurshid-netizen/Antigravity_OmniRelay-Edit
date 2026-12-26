import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { sanitizeGoogleReviewUrl } from "@/lib/voice/security";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    if (!organization) {
      return NextResponse.json({ error: "Workspace organization not found." }, { status: 404 });
    }

    const { data: config, error } = await supabase
      .from("voice_agent_configs")
      .select("*")
      .eq("org_id", organization.id)
      .maybeSingle();

    if (error && error.code !== "PGRST116") {
      console.error("[VOICE_CONFIG_GET] Database error:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Default smart configuration for a new clinic
    const defaultConfig = {
      org_id: organization.id,
      clinic_name: organization.name || "My Clinic",
      bot_name: "Maya",
      agent_persona: "receptionist",
      voice_id: "sonic-english-indian-1",
      virtual_number: "",
      receptionist_phone: "",
      greeting_message: `Hello! Thank you for calling ${organization.name || "our clinic"}. How can I assist you with your appointment today?`,
      primary_language: "en-IN",
      auto_language_switch: true,
      enabled_languages: ["en-IN", "hi-IN", "kn-IN", "ta-IN", "te-IN"],
      operating_hours: {
        mon_sat: "09:00 - 19:00",
        sunday: "closed",
      },
      emergency_instructions: "In case of severe medical emergency, please call 108 or proceed to the nearest emergency hospital immediately.",
      sms_confirmation_enabled: true,
      whatsapp_confirmation_enabled: true,
      is_active: true,
      onboarding_completed: false,
      telephony_mode: "smart_forwarding",
      forwarding_carrier: "airtel",
      forwarding_phone_number: "",
      vmn_number: null,
      vmn_status: "none",
      business_vertical: "healthcare",
      business_category: "dental",
      vertical_settings: {
        vertical: "healthcare",
        enable_booking: true,
        enable_emergency_bypass: true,
        order_tracking_enabled: false,
        room_reservation_enabled: false
      },
      receptionist_eq_tone: "empathetic",
      sales_agent_name: "Rohan",
      sales_agent_active: true,
      sales_eq_style: "consultative",
      sales_packages: [
        { name: "Comprehensive Dental & Scaling Package", price_inr: 999, description: "Ultrasonic scaling, intraoral checkup & polish" },
        { name: "Teeth Whitening & Smile Makeover", price_inr: 4999, description: "Laser whitening with protective mineral seal" }
      ],
      sales_campaign_type: "promotional_leads",
      outbound_calling_window: { start: "09:30", end: "19:30" },
      google_review_url: "",
      followup_language_mode: "auto_location",
      clinic_city: "",
    };

    let effectiveConfig = config || defaultConfig;
    if (config?.operating_hours && typeof config.operating_hours === "object") {
      const extra = (config.operating_hours as any)._persona_settings;
      if (extra && typeof extra === "object") {
        const cleanHours = Object.fromEntries(
          Object.entries(config.operating_hours).filter(([k]) => k !== "_persona_settings")
        );
        effectiveConfig = {
          ...defaultConfig,
          ...extra,
          ...config,
          operating_hours: cleanHours,
        };
      }
    }

    if (effectiveConfig.virtual_number === "08047283676") {
      effectiveConfig.virtual_number = "";
    }

    return NextResponse.json({
      config: effectiveConfig,
      is_new: !config,
    });
  } catch (err: any) {
    console.error("[VOICE_CONFIG_GET] Unexpected error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    if (!organization) {
      return NextResponse.json({ error: "Workspace organization not found." }, { status: 404 });
    }

    const voiceEnt = await checkFeatureEntitlement(organization.id, "voice_ai_agent");
    if (!voiceEnt.allowed) {
      return NextResponse.json(
        { error: voiceEnt.reason || "Voice AI configuration requires Voice Flex PAYG, Voice Starter, or higher.", code: "UPGRADE_REQUIRED" },
        { status: 402 }
      );
    }

    const body = await request.json();

    const businessName = (body.clinic_name || body.business_name || "").trim();
    if (!businessName) {
      return NextResponse.json({ error: "Business / Clinic name is required." }, { status: 400 });
    }

    if (!body.receptionist_phone?.trim()) {
      return NextResponse.json(
        { error: "Phone number for escalation / human transfer is required." },
        { status: 400 }
      );
    }

    const businessVertical = body.business_vertical || "healthcare";
    const rawHoursForPayload =
      typeof body.operating_hours === "object" && body.operating_hours
        ? body.operating_hours
        : { mon_sat: "09:00 - 19:00", sunday: "closed" };
    const existingPersonaSettings =
      typeof (rawHoursForPayload as any)._persona_settings === "object" && (rawHoursForPayload as any)._persona_settings
        ? (rawHoursForPayload as any)._persona_settings
        : {};
    const rawReviewUrl = typeof body.google_review_url === "string" ? body.google_review_url.trim() : "";
    let validatedReviewUrl = existingPersonaSettings.google_review_url || "";
    if (rawReviewUrl) {
      const sanitized = sanitizeGoogleReviewUrl(rawReviewUrl);
      if (!sanitized) {
        return NextResponse.json(
          { error: "Google Review URL must be a valid https:// Google or g.page URL." },
          { status: 400 }
        );
      }
      validatedReviewUrl = sanitized;
    }

    const mergedOperatingHours = {
      ...rawHoursForPayload,
      _persona_settings: {
        ...existingPersonaSettings,
        google_review_url: validatedReviewUrl,
        followup_language_mode: body.followup_language_mode || existingPersonaSettings.followup_language_mode || "auto_location",
        clinic_city: body.clinic_city?.trim() || existingPersonaSettings.clinic_city || "",
      },
    };
    const verticalSettings = body.vertical_settings || {
      vertical: businessVertical,
      enable_booking: true,
      enable_emergency_bypass: businessVertical === "healthcare",
      order_tracking_enabled: businessVertical === "retail",
      room_reservation_enabled: businessVertical === "hospitality"
    };

    const payload = {
      org_id: organization.id,
      clinic_name: businessName,
      bot_name: body.bot_name?.trim() || (businessVertical === "retail" ? "Priya" : businessVertical === "hospitality" ? "Aria" : "Maya"),
      agent_persona: body.agent_persona || "receptionist",
      voice_id: body.voice_id || "sonic-english-indian-1",
      virtual_number: (!body.virtual_number || body.virtual_number === "08047283676") ? "" : String(body.virtual_number).trim(),
      receptionist_phone: body.receptionist_phone.trim(),
      greeting_message: body.greeting_message?.trim() || `Hello! Thank you for calling ${businessName}. How can I help you today?`,
      primary_language: body.primary_language || "en-IN",
      auto_language_switch: body.auto_language_switch !== false,
      enabled_languages: Array.isArray(body.enabled_languages) && body.enabled_languages.length > 0
        ? body.enabled_languages
        : ["en-IN", "hi-IN", "kn-IN"],
      operating_hours: mergedOperatingHours,
      emergency_instructions: body.emergency_instructions || "Call 108 or proceed to the nearest emergency hospital immediately.",
      sms_confirmation_enabled: body.sms_confirmation_enabled !== false,
      whatsapp_confirmation_enabled: body.whatsapp_confirmation_enabled !== false,
      is_active: body.is_active !== false,
      onboarding_completed: true,
      telephony_mode: body.telephony_mode || "smart_forwarding",
      forwarding_carrier: body.forwarding_carrier || "airtel",
      forwarding_phone_number: body.forwarding_phone_number?.trim() || "",
      vmn_number: body.vmn_number?.trim() || null,
      vmn_status: body.vmn_status || (body.vmn_number ? "active" : "none"),
      vmn_plan_active: body.vmn_plan_active === true,
      business_vertical: businessVertical,
      business_category: body.business_category || (businessVertical === "retail" ? "fashion" : businessVertical === "hospitality" ? "luxury_hotel" : "dental"),
      vertical_settings: verticalSettings,
      receptionist_eq_tone: body.receptionist_eq_tone || "empathetic",
      sales_agent_name: body.sales_agent_name?.trim() || (businessVertical === "retail" ? "Kabir" : businessVertical === "hospitality" ? "Neil" : "Rohan"),
      sales_agent_active: body.sales_agent_active !== false,
      sales_eq_style: body.sales_eq_style || "consultative",
      sales_packages: Array.isArray(body.sales_packages) && body.sales_packages.length > 0
        ? body.sales_packages
        : [
            { name: "Consultation & Health Screening", price_inr: 799, description: "Full diagnostic assessment" }
          ],
      sales_campaign_type: body.sales_campaign_type || "promotional_leads",
      outbound_calling_window: body.outbound_calling_window || { start: "09:30", end: "19:30" },
      updated_at: new Date().toISOString(),
    };

    // Attempt 1: Try full column upsert (for instances where latest migrations are applied)
    let savedConfig: any = null;
    const { data: directSaved, error: directError } = await supabase
      .from("voice_agent_configs")
      .upsert(payload, { onConflict: "org_id" })
      .select("*")
      .single();

    if (directError) {
      // Check if failure is due to missing columns in PostgREST schema cache
      const isColumnMismatch =
        directError.code === "PGRST204" ||
        directError.code === "42703" ||
        directError.message?.includes("in the schema cache") ||
        directError.message?.includes("does not exist");

      if (isColumnMismatch) {
        console.warn(
          "[VOICE_CONFIG_POST] Schema mismatch detected, switching to JSONB compatibility mode:",
          directError.message
        );

        const rawHours =
          typeof body.operating_hours === "object" && body.operating_hours
            ? body.operating_hours
            : { mon_sat: "09:00 - 19:00", sunday: "closed" };

        const compatHours = {
          ...rawHours,
          _persona_settings: {
            bot_name: payload.bot_name,
            agent_persona: payload.agent_persona,
            voice_id: payload.voice_id,
            receptionist_phone: payload.receptionist_phone,
            greeting_message: payload.greeting_message,
            auto_language_switch: payload.auto_language_switch,
            enabled_languages: payload.enabled_languages,
            emergency_instructions: payload.emergency_instructions,
            sms_confirmation_enabled: payload.sms_confirmation_enabled,
            whatsapp_confirmation_enabled: payload.whatsapp_confirmation_enabled,
            onboarding_completed: payload.onboarding_completed,
            business_vertical: payload.business_vertical,
            business_category: payload.business_category,
            vertical_settings: payload.vertical_settings,
            receptionist_eq_tone: payload.receptionist_eq_tone,
            sales_agent_name: payload.sales_agent_name,
            sales_agent_active: payload.sales_agent_active,
            sales_eq_style: payload.sales_eq_style,
            sales_packages: payload.sales_packages,
            sales_campaign_type: payload.sales_campaign_type,
            outbound_calling_window: payload.outbound_calling_window,
            google_review_url: mergedOperatingHours._persona_settings.google_review_url,
            followup_language_mode: mergedOperatingHours._persona_settings.followup_language_mode,
            clinic_city: mergedOperatingHours._persona_settings.clinic_city,
          },
        };

        const safePayload = {
          org_id: organization.id,
          clinic_name: businessName,
          virtual_number: payload.virtual_number,
          primary_language: payload.primary_language,
          operating_hours: compatHours,
          is_active: payload.is_active,
          telephony_mode: payload.telephony_mode,
          forwarding_carrier: payload.forwarding_carrier,
          forwarding_phone_number: payload.forwarding_phone_number,
          vmn_number: payload.vmn_number,
          vmn_status: payload.vmn_status,
          vmn_plan_active: payload.vmn_plan_active,
          updated_at: payload.updated_at,
        };

        const { data: compatSaved, error: compatError } = await supabase
          .from("voice_agent_configs")
          .upsert(safePayload, { onConflict: "org_id" })
          .select("*")
          .single();

        if (compatError) {
          console.error("[VOICE_CONFIG_POST] Compatibility upsert error:", compatError);
          return NextResponse.json({ error: compatError.message }, { status: 500 });
        }

        savedConfig = {
          ...payload,
          ...compatSaved,
          operating_hours: rawHours,
        };
      } else {
        console.error("[VOICE_CONFIG_POST] Supabase upsert error:", directError);
        return NextResponse.json({ error: directError.message }, { status: 500 });
      }
    } else {
      savedConfig = directSaved;
    }

    return NextResponse.json({
      success: true,
      config: savedConfig,
      message: "Voice AI settings saved and synced successfully.",
    });
  } catch (err: any) {
    console.error("[VOICE_CONFIG_POST] Unexpected error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
