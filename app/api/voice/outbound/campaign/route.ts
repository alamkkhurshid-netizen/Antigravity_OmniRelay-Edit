import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { getActorVoiceRole, resolveAuthorizedCallerId } from "@/lib/voice/security";
import { getVoiceQuotaStatus } from "@/lib/billing/voice-quota";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { parseServiceControls } from "@/lib/service-controls";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ent = await checkFeatureEntitlement(organization.id, "outbound_voice_recall");
    if (!ent.allowed) {
      return NextResponse.json(
        { error: ent.reason || "Outbound Voice Recall requires Voice Flex PAYG, Voice Starter, or higher.", code: "UPGRADE_REQUIRED", required_plan: "payg" },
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

    const { data: appts, error } = await supabase
      .from("appointments")
      .select("customer_name, customer_phone")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const seen = new Set<string>();
    const contacts: { phone: string; name: string }[] = [];
    for (const row of appts || []) {
      const digits = String(row.customer_phone || "").replace(/\D/g, "");
      if (digits.length < 10) continue;
      const key = digits.slice(-10);
      if (seen.has(key)) continue;
      seen.add(key);
      const cleanName = String(row.customer_name || "Patient").split("(")[0].trim() || "Patient";
      contacts.push({ phone: `+91${key}`, name: cleanName });
      if (contacts.length >= 100) break;
    }

    return NextResponse.json({ contacts });
  } catch (err: any) {
    console.error("[VOICE_CAMPAIGN_GET] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const ent = await checkFeatureEntitlement(organization.id, "outbound_voice_recall");
    if (!ent.allowed) {
      return NextResponse.json(
        { error: ent.reason || "Outbound Voice Recall requires Voice Flex PAYG, Voice Starter, or higher.", code: "UPGRADE_REQUIRED", required_plan: "payg" },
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

    const { role, clinicRole } = await getActorVoiceRole(supabase, organization.id, user.id);
    if (role !== "owner" && role !== "admin" && clinicRole !== "doctor") {
      return NextResponse.json(
        { error: "Forbidden: Bulk outbound campaigns require workspace owner, admin, or doctor role." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const offerName = String(body?.offer_name || "").trim();
    const contacts = Array.isArray(body?.contacts) ? body.contacts.slice(0, 200) : [];
    if (!offerName || contacts.length === 0) {
      return NextResponse.json({ error: "Offer name and at least 1 contact are required." }, { status: 400 });
    }

    const callerCheck = await resolveAuthorizedCallerId(supabase, organization.id, body?.caller_id);
    if (!callerCheck.authorized) {
      return NextResponse.json(
        { error: "Forbidden: caller_id is not registered to this workspace." },
        { status: 403 }
      );
    }

    if (!body?.dry_run) {
      try {
        const quota = await getVoiceQuotaStatus(organization.id);
        if (!quota.allowed) {
          return NextResponse.json(
            {
              error:
                quota.reason === "PLAN_VOICE_DISABLED"
                  ? "Voice AI is not included in your current plan. Please upgrade first."
                  : "Voice quota and wallet balance exhausted. Please top up before launching a campaign.",
            },
            { status: 402 }
          );
        }
      } catch (qErr) {
        console.error("[VOICE_CAMPAIGN_POST] Quota check failed closed:", qErr);
        return NextResponse.json(
          { error: "Unable to verify voice quota/wallet balance. Please retry shortly." },
          { status: 503 }
        );
      }
    }

    const engineUrl = (process.env.VOICE_ENGINE_URL || process.env.VOICE_AGENT_SERVER_URL || "").trim().replace(/\/+$/, "");
    if (!engineUrl) {
      return NextResponse.json({ error: "VOICE_ENGINE_URL is not configured on the server." }, { status: 503 });
    }
    const apiKey =
      process.env.VOICE_ENGINE_API_KEY ||
      process.env.OMNIRELAY_VOICE_API_KEY ||
      process.env.VOICE_API_KEY ||
      process.env.OMNIRELAY_API_KEY ||
      "";

    const upstream = await fetch(`${engineUrl}/api/voice/outbound/campaign`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(apiKey ? { "X-API-Key": apiKey, Authorization: `Bearer ${apiKey}` } : {}),
      },
      body: JSON.stringify({
        offer_name: offerName,
        campaign_type: body?.campaign_type || "marketing",
        contacts,
        tenant_id: organization.id,
        caller_id: callerCheck.callerId,
        dry_run: Boolean(body?.dry_run),
      }),
    });

    const data = await upstream.json();
    if (!upstream.ok) {
      return NextResponse.json({ error: data?.detail || "Campaign dispatch failed" }, { status: upstream.status });
    }
    return NextResponse.json(data);
  } catch (err: any) {
    console.error("[VOICE_CAMPAIGN_POST] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
