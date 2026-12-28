import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { parseServiceControls } from "@/lib/service-controls";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireClinicMember("member");
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  const { organization } = gate;

  return NextResponse.json({
    organization_id: organization.id,
    service_controls: parseServiceControls(organization.extra),
  });
}

export async function POST(request: Request) {
  const gate = await requireClinicMember("admin");
  if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
  const { supabase, organization } = gate;

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const current = parseServiceControls(organization.extra);

  const next = {
    inbound_voice_enabled:
      typeof body.inbound_voice_enabled === "boolean"
        ? body.inbound_voice_enabled
        : current.inbound_voice_enabled,
    outbound_voice_enabled:
      typeof body.outbound_voice_enabled === "boolean"
        ? body.outbound_voice_enabled
        : current.outbound_voice_enabled,
    whatsapp_enabled:
      typeof body.whatsapp_enabled === "boolean"
        ? body.whatsapp_enabled
        : current.whatsapp_enabled,
  };

  const existingExtra =
    organization.extra && typeof organization.extra === "object"
      ? (organization.extra as Record<string, unknown>)
      : {};

  const { error } = await supabase
    .from("organizations")
    .update({
      extra: {
        ...existingExtra,
        service_controls: next,
      },
    })
    .eq("id", organization.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }

  return NextResponse.json({ ok: true, service_controls: next });
}
