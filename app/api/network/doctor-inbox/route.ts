import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchMetaWhatsApp } from "@/lib/network/doctor-whatsapp";
import { UUID_RE } from "@/lib/patient/security";

export const dynamic = "force-dynamic";

async function pushWhatsAppCopyToPatient(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
  conversationId: string,
  contactAddress: string | null | undefined,
  fallbackText: string
) {
  try {
    const toDigits = String(contactAddress ?? "").replace(/\D/g, "");
    if (!toDigits) return false;

    const { data: latestIncoming } = await admin
      .from("messages")
      .select("timestamp")
      .eq("organization_id", organizationId)
      .eq("conversation_id", conversationId)
      .eq("direction", "incoming")
      .order("timestamp", { ascending: false })
      .limit(1)
      .maybeSingle();

    const incomingMs = latestIncoming?.timestamp ? new Date(latestIncoming.timestamp).getTime() : Number.NaN;
    if (!Number.isFinite(incomingMs) || Date.now() - incomingMs >= 24 * 60 * 60 * 1000) {
      return false;
    }

    const { data: waConn } = await admin
      .from("channel_connections")
      .select("external_phone_number_id")
      .eq("organization_id", organizationId)
      .eq("channel", "whatsapp")
      .in("status", ["live", "connected", "active"])
      .limit(1)
      .maybeSingle();

    const phoneId = String(waConn?.external_phone_number_id ?? "").trim();
    if (!phoneId) return false;

    return await dispatchMetaWhatsApp({
      admin,
      organizationId,
      phoneId,
      toDigits,
      fallbackText,
    });
  } catch (err) {
    console.warn("[DOCTOR_INBOX_WA_PUSH] Non-blocking dispatch error:", err);
    return false;
  }
}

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

  const { data: activeLinks } = await admin
    .from("doctor_clinic_links")
    .select("organization_id")
    .eq("doctor_id", myDoc.id)
    .eq("status", "active");

  const linkedOrgIds = (activeLinks ?? []).map((l: any) => String(l.organization_id));
  if (linkedOrgIds.length === 0) return NextResponse.json({ threads: [] });

  const { data: convs } = await admin
    .from("conversations")
    .select("id, organization_id, contact_address, name, chat_scope, free_window_expires_at, last_message_at, org:organizations(name, cln_code)")
    .eq("network_doctor_id", myDoc.id)
    .in("organization_id", linkedOrgIds)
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
        messages: (msgs ?? []).reverse().map((m: any) => {
          const obj = m.content && typeof m.content === "object" ? m.content : null;
          return {
            id: m.id,
            direction: m.direction,
            text: typeof m.content === "string" ? m.content : obj?.text || obj?.caption || obj?.body || "",
            attachmentUrl: obj?.url || obj?.file_url || null,
            attachmentType: obj?.mime_type?.startsWith("image/") ? "image" : obj?.mime_type ? "document" : null,
            senderLabel: typeof obj?.sender_label === "string" ? obj.sender_label : null,
            timestamp: m.timestamp,
          };
        }),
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
    .select("id, full_name")
    .eq("user_id", user.id)
    .maybeSingle();
  if (!myDoc) return NextResponse.json({ error: "Doctor profile required." }, { status: 403 });

  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    conversation_id?: string;
    text?: string;
  };
  const action = String(body.action ?? "reply");
  const conversationId = String(body.conversation_id ?? "").trim();
  const text = String(body.text ?? "").trim().slice(0, 2000);

  if (!UUID_RE.test(conversationId)) {
    return NextResponse.json({ error: "Valid Conversation ID is required." }, { status: 400 });
  }

  const { data: conv } = await admin
    .from("conversations")
    .select("id, organization_id, organization_address, network_doctor_id, contact_address, name")
    .eq("id", conversationId)
    .maybeSingle();

  if (!conv || conv.network_doctor_id !== myDoc.id) {
    return NextResponse.json({ error: "Not authorized for this patient thread." }, { status: 403 });
  }

  const { data: activeLink } = await admin
    .from("doctor_clinic_links")
    .select("id")
    .eq("doctor_id", myDoc.id)
    .eq("organization_id", conv.organization_id)
    .eq("status", "active")
    .maybeSingle();

  if (!activeLink) {
    return NextResponse.json({ error: "Your link with this clinic is no longer active." }, { status: 403 });
  }

  const cleanDocName = String(myDoc.full_name || "Doctor").replace(/^(?:dr\.?\s+)+/i, "").trim() || "Doctor";
  const drDisplay = `Dr. ${cleanDocName}`;
  const nowIso = new Date().toISOString();
  const orgAddress = String(conv.organization_address || "whatsapp_phone");
  const contactAddr = String(conv.contact_address || "");

  if (action === "handoff_to_clinic") {
    const handoffMsg =
      text ||
      `${drDisplay} has handed this request to Clinic Reception so our front-desk team can assist you.`;

    // Ensure a dedicated clinic_desk thread exists for this patient
    const { data: existingDesk } = await admin
      .from("conversations")
      .select("id, organization_address")
      .eq("organization_id", conv.organization_id)
      .eq("contact_address", contactAddr)
      .eq("chat_scope", "clinic_desk")
      .limit(1)
      .maybeSingle();

    let deskConvId = existingDesk?.id;
    let deskOrgAddr = existingDesk?.organization_address || orgAddress;
    if (!deskConvId) {
      const { data: createdDesk } = await admin
        .from("conversations")
        .insert({
          organization_id: conv.organization_id,
          service: "whatsapp",
          organization_address: orgAddress,
          contact_address: contactAddr,
          name: conv.name || "Patient",
          status: "active",
          ai_paused: true,
          chat_scope: "clinic_desk",
          network_doctor_id: null,
          last_message_at: nowIso,
        })
        .select("id, organization_address")
        .single();
      deskConvId = createdDesk?.id;
      deskOrgAddr = createdDesk?.organization_address || orgAddress;
    }

    if (deskConvId) {
      await admin.from("messages").insert({
        organization_id: conv.organization_id,
        conversation_id: deskConvId,
        service: "whatsapp",
        organization_address: String(deskOrgAddr),
        contact_address: contactAddr,
        direction: "outgoing",
        content: {
          version: "1",
          type: "text",
          kind: "text",
          text: handoffMsg,
          body: handoffMsg,
          sender_role: "clinic",
          sender_label: "Clinic Desk (Handoff)",
        },
        timestamp: nowIso,
        status: { sent: nowIso },
      });
    }

    // Notify clinic reception staff (active agents only)
    const { data: humanAgents } = await admin
      .from("agents")
      .select("user_id, extra")
      .eq("organization_id", conv.organization_id)
      .eq("ai", false);

    const recipientIds = Array.from(
      new Set(
        (humanAgents ?? [])
          .filter((a: any) => String(a?.extra?.status ?? "active") !== "inactive")
          .map((a: any) => a.user_id)
          .filter((id: unknown): id is string => typeof id === "string" && id.length > 0)
      )
    );
    if (recipientIds.length > 0) {
      await admin.from("app_notifications").insert(
        recipientIds.map((recipientUserId) => ({
          organization_id: conv.organization_id,
          recipient_user_id: recipientUserId,
          notification_type: "serious_action",
          priority: "high",
          title: `Handoff from ${drDisplay}: ${conv.name || "Patient"}`,
          body: "Doctor requested Clinic Reception assistance on this patient thread.",
          href: `/app/contacts?phone=${encodeURIComponent(contactAddr)}`,
          entity_type: "doctor_clinic_handoff",
          entity_id: conv.id,
          escalation_level: 1,
        }))
      );
    }

    await pushWhatsAppCopyToPatient(admin, conv.organization_id, conv.id, contactAddr, handoffMsg);

    return NextResponse.json({ ok: true, handed_off: true });
  }

  if (!text) {
    return NextResponse.json({ error: "Reply text is required." }, { status: 400 });
  }

  const { data: inserted, error } = await admin
    .from("messages")
    .insert({
      organization_id: conv.organization_id,
      conversation_id: conv.id,
      service: "whatsapp",
      organization_address: orgAddress,
      contact_address: contactAddr,
      direction: "outgoing",
      content: {
        version: "1",
        type: "text",
        kind: "text",
        text,
        body: text,
        sender_role: "doctor",
        sender_label: drDisplay,
      },
      timestamp: nowIso,
      status: { sent: nowIso },
    })
    .select("id, direction, content, timestamp")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await admin.from("conversations").update({ last_message_at: nowIso, ai_paused: true }).eq("id", conv.id);
  const whatsappDelivered = await pushWhatsAppCopyToPatient(
    admin,
    conv.organization_id,
    conv.id,
    contactAddr,
    `${drDisplay}: ${text}`
  );

  return NextResponse.json({
    ok: true,
    whatsapp_delivered: whatsappDelivered,
    message: { id: inserted.id, direction: "outgoing", text, timestamp: nowIso },
  });
}
