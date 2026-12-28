import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";

export async function GET() {
  const { user, organization } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!organization?.id) {
    return NextResponse.json({ error: "No active organization." }, { status: 400 });
  }

  const admin = createAdminClient();
  const [{ data: locations }, { data: primaryWa }, { data: branchAddresses }] = await Promise.all([
    admin
      .from("business_locations")
      .select("id, name, phone, email, active")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("created_at", { ascending: true }),
    admin
      .from("channel_connections")
      .select("id, external_phone_number_id, display_address, location_id, status")
      .eq("organization_id", organization.id)
      .eq("channel", "whatsapp")
      .maybeSingle(),
    admin
      .from("organizations_addresses")
      .select("id, address, status, extra")
      .eq("organization_id", organization.id)
      .eq("service", "whatsapp")
      .eq("status", "connected"),
  ]);

  return NextResponse.json({
    ok: true,
    locations: locations ?? [],
    primaryWhatsapp: primaryWa ?? null,
    branchMappings: (branchAddresses ?? []).map((row) => ({
      id: row.id,
      phoneNumberId: row.address,
      extra: row.extra ?? {},
    })),
  });
}

export async function POST(req: NextRequest) {
  const { user, organization } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }
  if (!organization?.id) {
    return NextResponse.json({ error: "No active organization." }, { status: 400 });
  }

  const body = (await req.json().catch(() => ({}))) as {
    mappings?: Array<{
      locationId: string;
      phoneNumberId?: string;
      displayNumber?: string;
    }>;
  };

  if (!Array.isArray(body.mappings)) {
    return NextResponse.json({ error: "mappings array is required." }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: validLocs } = await admin
    .from("business_locations")
    .select("id, name")
    .eq("organization_id", organization.id);
  const validLocIds = new Set((validLocs ?? []).map((l) => String(l.id)));

  for (const m of body.mappings) {
    const locId = String(m.locationId || "").trim();
    const phoneNumId = String(m.phoneNumberId || "").trim();
    if (!locId || !validLocIds.has(locId) || !phoneNumId) continue;

    // Update organizations_addresses per branch phoneNumberId -> location_id
    const { data: existing } = await admin
      .from("organizations_addresses")
      .select("id, extra")
      .eq("organization_id", organization.id)
      .eq("service", "whatsapp")
      .eq("address", phoneNumId)
      .maybeSingle();

    const mergedExtra = {
      ...((existing?.extra as Record<string, unknown> | null) ?? {}),
      location_id: locId,
      ...(m.displayNumber ? { display_number: String(m.displayNumber).trim() } : {}),
    };

    if (existing?.id) {
      await admin
        .from("organizations_addresses")
        .update({ extra: mergedExtra, status: "connected" })
        .eq("id", existing.id)
        .eq("organization_id", organization.id);
    } else {
      await admin.from("organizations_addresses").insert({
        organization_id: organization.id,
        service: "whatsapp",
        address: phoneNumId,
        status: "connected",
        extra: mergedExtra,
      });
    }
  }

  return NextResponse.json({ ok: true });
}
