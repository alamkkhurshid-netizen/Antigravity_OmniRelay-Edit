import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";

export async function POST(request: Request) {
  const { supabase, user, organization, memberRole } = await getWorkspace();
  if (!user || !organization?.id) {
    return NextResponse.json({ error: "Workspace authentication required." }, { status: 401 });
  }
  if (!["owner", "admin"].includes(String(memberRole ?? "").toLowerCase())) {
    return NextResponse.json({ error: "Only a workspace owner or admin can update GST & billing details." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    gstin?: string;
    state_code?: string;
    email?: string;
    address?: string;
    phone?: string;
  };

  const { data, error } = await supabase.rpc("update_organization_billing_profile", {
    p_organization_id: organization.id,
    p_gstin: body.gstin ?? null,
    p_state_code: body.state_code ?? null,
    p_billing_email: body.email ?? null,
    p_billing_address: body.address ?? null,
    p_billing_phone: body.phone ?? null,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
