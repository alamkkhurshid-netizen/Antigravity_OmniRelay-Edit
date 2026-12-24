import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { classifyAiAttribution } from "@/lib/geo/attribution";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    booking_reference?: string;
    manage_token?: string;
    source?: string;
    utm_source?: string;
    utm_medium?: string;
    utm_campaign?: string;
    referrer?: string;
  };

  const ref = String(body.booking_reference ?? "").trim();
  const token = String(body.manage_token ?? "").trim();
  if (!ref || !token || token.length < 12) {
    return NextResponse.json({ error: "Invalid attribution credentials." }, { status: 400 });
  }

  const admin = createAdminClient();
  const attribution = classifyAiAttribution({
    source: body.source,
    utmSource: body.utm_source,
    utmMedium: body.utm_medium,
    utmCampaign: body.utm_campaign,
    referrer: body.referrer,
  });

  const { error } = await admin
    .from("appointments")
    .update({ attribution_metadata: attribution })
    .eq("booking_reference", ref)
    .eq("manage_token", token);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ ok: true, attribution });
}
