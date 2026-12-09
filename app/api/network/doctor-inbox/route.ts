import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const admin = createAdminClient();
  const { data: myDoc } = await admin
    .from("network_doctors")
    .select("id, doc_code, full_name")
    .eq("user_id", user.id)
    .maybeSingle();

  if (!myDoc) return NextResponse.json({ threads: [] });

  const { data: convs } = await admin
    .from("conversations")
    .select("id, organization_id, contact_address, name, chat_scope, free_window_expires_at, last_message_at, org:organizations(name, cln_code)")
    .eq("network_doctor_id", myDoc.id)
    .in("chat_scope", ["doctor_direct", "emergency"])
    .order("last_message_at", { ascending: false })
    .limit(25);

  const threads = await Promise.all(
    (convs ?? []).map(async (c: any) => {
      const { data: msgs } = await admin
        .from("messages")
        .select("id, direction, content, timestamp")
        .eq("conversation_id", c.id)
        .order("timestamp", { ascending: false })
        .limit(12);

      const org = Array.isArray(c.org) ? c.org[0] : c.org;
      return {
        conversation_id: c.id,
        organization_id: c.organization_id,
        clinic_name: org?.name ?? "Clinic",
        cln_code: org?.cln_code ?? null,
        patient_name: c.name || "Patient",
        patient_phone: c.contact_address,
        chat_scope: c.chat_scope,
        free_window_expires_at: c.free_window_expires_at,
        messages: (msgs ?? []).reverse().map((m: any) => ({
          id: m.id,
          direction: m.direction,
          text: typeof m.content === "string" ? m.content : m.content?.text || m.content?.body || "",
          timestamp: m.timestamp,
        })),
      };
    })
  );

  return NextResponse.json({ threads });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  const admin = createAdminClient();
  const { data: myDoc } = await admin
    .from("network_doctors")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!myDoc) return NextResponse.json({ error: "Doctor profile required." }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as { conversation_id?: string; text?: string };
  const conversationId = String(body.conversation_id ?? "").trim();
  const text = String(body.text ?? "").trim();
  if (!conversationId || !text) {
    return NextResponse.json({ error: "Conversation ID and reply text are required." }, { status: 400 });
  }

  const { data: conv } = await admin
    .from("conversations")
    .select("id, organization_id, network_doctor_id, contact_address")
    .eq("id", conversationId)
    .maybeSingle();

  if (!conv || conv.network_doctor_id !== myDoc.id) {
    return NextResponse.json({ error: "Not authorized for this patient thread." }, { status: 403 });
  }

  const nowIso = new Date().toISOString();
  const { data: inserted, error } = await admin
    .from("messages")
    .insert({
      organization_id: conv.organization_id,
      conversation_id: conv.id,
      direction: "outgoing",
      type: "text",
      content: { text, body: text },
      timestamp: nowIso,
      status: "sent",
    })
    .select("id, direction, content, timestamp")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await admin.from("conversations").update({ last_message_at: nowIso, ai_paused: true }).eq("id", conv.id);

  return NextResponse.json({
    ok: true,
    message: { id: inserted.id, direction: "outgoing", text, timestamp: nowIso },
  });
}
