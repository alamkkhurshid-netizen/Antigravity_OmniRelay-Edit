import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { parseServiceControls } from "@/lib/service-controls";

export const dynamic = "force-dynamic";

export async function GET() {
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!organization) return NextResponse.json({ error: "Workspace not found." }, { status: 409 });

  return NextResponse.json({
    organization_id: organization.id,
    service_controls: parseServiceControls(organization.extra),
  });
}

export async function POST(request: Request) {
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!organization) return NextResponse.json({ error: "Workspace not found." }, { status: 409 });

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
