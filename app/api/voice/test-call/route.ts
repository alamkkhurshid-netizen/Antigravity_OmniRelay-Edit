import { NextResponse } from "next/server";
import { resolveSharedPlivoDid } from "@/lib/voice/forwarding";
import { getWorkspace } from "@/lib/workspace";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import { parseServiceControls } from "@/lib/service-controls";
import { resolveAuthorizedCallerId } from "@/lib/voice/security";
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
      console.error("[VOICE_TEST_CALL] Missing VOICE_ENGINE_URL or VOICE_ENGINE_API_KEY configuration.");
      return NextResponse.json(
        { error: "Voice Engine is not configured on the server." },
        { status: 503 }
      );
    }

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

    const controls = parseServiceControls(organization.extra);
    if (!controls.outbound_voice_enabled) {
      return NextResponse.json({ error: "Outbound Voice AI is disabled in clinic controls." }, { status: 403 });
    }

    const ent = await checkFeatureEntitlement(organization.id, "voice_ai_agent");
    if (!ent.allowed) {
      return NextResponse.json(
        { error: ent.reason || "Voice AI test calls require Voice Flex PAYG, Voice Starter, or higher.", code: "UPGRADE_REQUIRED" },
        { status: 402 }
      );
    }

    const quota = await getVoiceQuotaStatus(organization.id);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: "Voice AI minutes quota and wallet buffer are exhausted. Recharge your wallet in Billing to place test calls.", code: "QUOTA_EXHAUSTED" },
        { status: 402 }
      );
    }

    const body = await request.json();
    const phone = body.phone?.trim();

    if (!phone) {
      return NextResponse.json({ error: "Phone number is required." }, { status: 400 });
    }

    const callerCheck = await resolveAuthorizedCallerId(supabase, organization.id, body.caller_id);
    if (!callerCheck.authorized) {
      return NextResponse.json(
        { error: "Forbidden: caller_id is not registered to this workspace." },
        { status: 403 }
      );
    }

    // Call Voice Engine /dial endpoint bound strictly to authenticated workspace
    const voicePayload = {
      to_phone: phone,
      patient_name: body.tester_name || user.email?.split("@")[0] || "Doctor",
      doctor_name: body.bot_name || "Maya AI",
      appointment_time: "Now (Interactive Test)",
      campaign_type: body.campaign_type || (body.agent_role === "sales" ? "sales_package" : "demo_test"),
      caller_id: callerCheck.callerId,
      tenant_id: organization.id,
      custom_context: {
        organization_id: organization.id,
        user_id: user.id,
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
        let errorMsg = data.detail?.reason || data.detail?.message || "Failed to initiate test call.";
        const attemptsStr = JSON.stringify(data.detail?.attempts || "");
        if (attemptsStr.includes("KYC compliant")) {
          const fallbackDid = resolveSharedPlivoDid();
          errorMsg = `Outbound calling requires telecom KYC verification. Inbound calls are live! Call ${fallbackDid} directly to speak with Maya.`;
        }
        return NextResponse.json(
          { error: errorMsg },
          { status: response.status }
        );
      }

      return NextResponse.json({
        success: true,
        call_sid: data.call_sid,
        message: `Test call initiated successfully to ${phone}! Your phone will ring in a few seconds.`,
      });
    } catch (networkErr: any) {
      console.error("[VOICE_TEST_CALL] Network error calling Voice Engine:", networkErr);
      return NextResponse.json(
        { error: "Could not connect to Voice AI cluster. Please check server status." },
        { status: 502 }
      );
    }
  } catch (err: any) {
    console.error("[VOICE_TEST_CALL] Unexpected error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
