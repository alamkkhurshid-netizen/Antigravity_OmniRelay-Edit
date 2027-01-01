import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import { parseServiceControls } from "@/lib/service-controls";
import { resolveAuthorizedCallerId } from "@/lib/voice/security";
import { normalizePhoneNumber } from "@/lib/campaign-csv";
import { getVoiceEngineUrl } from "@/lib/voice/config";

export const dynamic = "force-dynamic";

const VOICE_ENGINE_URL = getVoiceEngineUrl();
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
      return NextResponse.json({ error: "Voice Engine URL / API key is not configured on the server." }, { status: 503 });
    }

    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const ent = await checkFeatureEntitlement(organization.id, "outbound_voice_recall");
    if (!ent.allowed) {
      return NextResponse.json(
        { error: ent.reason || "Voice Broadcast Campaigns require Voice Flex PAYG, Voice Starter, or higher.", code: "UPGRADE_REQUIRED", required_plan: "payg" },
        { status: 402 }
      );
    }

    const controls = parseServiceControls(organization.extra);
    if (!controls.outbound_voice_enabled) {
      return NextResponse.json(
        { error: "Outbound Voice AI is currently OFF in Settings Kill Switch." },
        { status: 403 }
      );
    }

    const quota = await getVoiceQuotaStatus(organization.id);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: "Voice AI minutes quota and wallet buffer are exhausted. Top up your wallet in Billing to run campaigns.", code: "QUOTA_EXHAUSTED" },
        { status: 402 }
      );
    }

    const body = await request.json().catch(() => ({}));
    const offerName = String(body.offerName ?? body.campaignName ?? "").trim();
    const campaignType = String(body.campaignType ?? "care_recall").trim();
    const audienceMode = String(body.audienceMode ?? "patients"); // "patients" | "csv"

    if (offerName.length < 2) {
      return NextResponse.json({ error: "Enter a campaign or offer title." }, { status: 400 });
    }

    const { data: optOuts } = await supabase
      .from("communication_opt_outs")
      .select("address")
      .eq("organization_id", organization.id);
    const optedOutDigits = new Set((optOuts ?? []).map((o) => String(o.address || "").replace(/\D/g, "")));

    const contacts: Array<{ phone: string; name: string }> = [];

    if (audienceMode === "csv") {
      const rawCsv = Array.isArray(body.csvContacts) ? body.csvContacts : [];
      for (const row of rawCsv) {
        const norm = normalizePhoneNumber(String(row?.phone ?? ""));
        if (!norm) continue;
        const digits = norm.replace(/\D/g, "");
        if (optedOutDigits.has(digits)) continue;
        contacts.push({ phone: norm, name: String(row?.name || "Patient").trim() || "Patient" });
      }
    } else {
      const { data: patients } = await supabase
        .from("patient_profiles")
        .select("id,full_name,phone,health_concern,care_communications_consent,marketing_consent")
        .eq("organization_id", organization.id);

      const isPromo = ["sales", "marketing", "promotional", "sales_package"].includes(campaignType);
      const keyword = String(body.keyword ?? "").toLowerCase().trim();
      const segment = String(body.segment ?? "all");

      for (const p of patients ?? []) {
        if (!p.phone) continue;
        if (isPromo ? !p.marketing_consent : !p.care_communications_consent) continue;
        const norm = normalizePhoneNumber(p.phone);
        if (!norm) continue;
        if (optedOutDigits.has(norm.replace(/\D/g, ""))) continue;
        if (segment === "health" && keyword && !String(p.health_concern ?? "").toLowerCase().includes(keyword)) {
          continue;
        }
        contacts.push({ phone: norm, name: p.full_name || "Patient" });
      }
    }

    if (contacts.length === 0) {
      return NextResponse.json({ error: "No eligible consented contacts found for this voice campaign." }, { status: 400 });
    }

    const callerId = await resolveAuthorizedCallerId(supabase, organization.id);
    const voiceResp = await fetch(`${getVoiceEngineUrl()}/api/voice/outbound/campaign`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-Key": VOICE_ENGINE_API_KEY,
      },
      body: JSON.stringify({
        offer_name: offerName,
        campaign_type: campaignType,
        contacts: contacts.slice(0, 200),
        caller_id: callerId,
        tenant_id: organization.id,
      }),
    });

    const data = await voiceResp.json().catch(() => ({}));
    if (!voiceResp.ok) {
      return NextResponse.json(
        { error: data.message || data.detail || "Voice campaign launch failed." },
        { status: voiceResp.status }
      );
    }

    return NextResponse.json({ success: true, ...data });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
