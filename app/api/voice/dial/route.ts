import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { resolveAuthorizedCallerId } from "@/lib/voice/security";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { parseServiceControls } from "@/lib/service-controls";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import { UUID_RE } from "@/lib/patient/security";
import { getVoiceEngineUrl } from "@/lib/voice/config";

export const dynamic = "force-dynamic";
const VOICE_ENGINE_API_KEY =
  process.env.VOICE_ENGINE_API_KEY ||
  process.env.OMNIRELAY_VOICE_API_KEY ||
  process.env.INTERNAL_SERVICE_KEY ||
  process.env.VOICE_SERVICE_SECRET ||
  process.env.OMNIRELAY_API_KEY;

export async function POST(request: Request) {
  try {
    const engineUrl = getVoiceEngineUrl();
    if (!VOICE_ENGINE_API_KEY || !engineUrl) {
      console.error("[VOICE_DIAL] Missing VOICE_ENGINE_URL or VOICE_ENGINE_API_KEY configuration.");
      return NextResponse.json(
        { error: "Voice Engine is not configured on the server." },
        { status: 503 }
      );
    }

    const gate = await requireClinicMember("member");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { supabase, organization, user } = gate;

    const controls = parseServiceControls(organization.extra);
    if (!controls.outbound_voice_enabled) {
      return NextResponse.json({ error: "Outbound Voice AI is disabled in clinic controls." }, { status: 403 });
    }

    const ent = await checkFeatureEntitlement(organization.id, "voice_ai_agent");
    if (!ent.allowed) {
      return NextResponse.json(
        { error: ent.reason || "Voice AI requires Voice Starter or higher.", code: "UPGRADE_REQUIRED" },
        { status: 402 }
      );
    }

    const quota = await getVoiceQuotaStatus(organization.id);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: "Voice AI minutes quota and wallet buffer are exhausted." },
        { status: 402 }
      );
    }

    const body = await request.json();
    const phone = body.phone?.trim();

    if (!phone) {
      return NextResponse.json({ error: "Phone number is required." }, { status: 400 });
    }

    const campaignType = body.campaign_type || "reminder";
    const patientName = body.patient_name || "Valued Patient";
    const doctorName = body.doctor_name || "the doctor";
    const appointmentTime = body.appointment_time || "your scheduled time";
    const appointmentId = body.appointment_id || undefined;
    const offerName = body.offer_name || undefined;
    const callerCheck = await resolveAuthorizedCallerId(supabase, organization.id, body.caller_id);
    if (!callerCheck.authorized) {
      return NextResponse.json(
        { error: "Forbidden: caller_id is not registered to this workspace." },
        { status: 403 }
      );
    }
    const callerId = callerCheck.callerId;

    const voicePayload = {
      to_phone: phone,
      patient_name: patientName,
      doctor_name: doctorName,
      appointment_time: appointmentTime,
      appointment_id: appointmentId,
      campaign_type: campaignType,
      offer_name: offerName,
      caller_id: callerId,
      tenant_id: organization.id,
      custom_context: {
        organization_id: organization.id,
        user_id: user.id,
        initiated_by: user.email,
        appointment_id: appointmentId,
        max_duration_seconds: quota.maxAllowedCallSeconds,
      },
    };

    try {
      const response = await fetch(`${getVoiceEngineUrl()}/dial`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": VOICE_ENGINE_API_KEY,
        },
        body: JSON.stringify(voicePayload),
      });

      const data = await response.json();

      if (!response.ok) {
        let errorMsg = data.detail?.reason || data.detail?.message || "Failed to initiate outbound AI call.";
        const attemptsStr = JSON.stringify(data.detail?.attempts || "");
        if (attemptsStr.includes("KYC compliant")) {
          errorMsg = "Exotel outbound calling requires telecom KYC verification. Inbound calls are live! Once KYC completes, live outbound dialing will activate.";
        }
        return NextResponse.json(
          { error: errorMsg, details: data.detail },
          { status: response.status }
        );
      }

      // If tied to an appointment, append audit note
      if (appointmentId && UUID_RE.test(appointmentId)) {
        try {
          await supabase
            .from("appointments")
            .update({
              notes: `[Voice AI Outbound Initiated] Call dispatched via Maya AI (CallSid: ${data.call_sid || "pending"}).`,
              updated_at: new Date().toISOString(),
            })
            .eq("id", appointmentId)
            .eq("organization_id", organization.id);
        } catch (dbErr) {
          console.warn("[VOICE_DIAL] Non-blocking: Could not update appointment notes:", dbErr);
        }
      }

      return NextResponse.json({
        success: true,
        call_sid: data.call_sid,
        session_id: data.session_id,
        provider: data.provider,
        status: data.status,
        message: `Outbound AI call initiated to ${phone}. Recipient will receive call shortly.`,
      });
    } catch (networkErr: any) {
      console.error("[VOICE_DIAL] Network error calling Voice Engine:", networkErr);
      return NextResponse.json(
        { error: "Could not connect to Voice AI microservice. Please check cluster health." },
        { status: 502 }
      );
    }
  } catch (err: any) {
    console.error("[VOICE_DIAL] Unexpected error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
