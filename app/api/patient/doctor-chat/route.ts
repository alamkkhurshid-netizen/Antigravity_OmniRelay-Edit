import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const rawPhone = searchParams.get("phone") || "";
    if (!rawPhone) {
      return NextResponse.json({ error: "Phone number is required." }, { status: 400 });
    }

    let cleanPhone = rawPhone.replace(/\D/g, "");
    if (cleanPhone.length === 10) cleanPhone = `91${cleanPhone}`;
    if (cleanPhone.length === 11 && cleanPhone.startsWith("0")) cleanPhone = `91${cleanPhone.slice(1)}`;

    const admin = createAdminClient();

    // Find conversation
    const { data: conversation } = await admin
      .from("conversations")
      .select("id, status, ai_paused")
      .eq("organization_id", organization.id)
      .eq("service", "whatsapp")
      .eq("chat_scope", "clinic_desk")
      .or(`contact_address.eq.${cleanPhone},contact_address.eq.+${cleanPhone},contact_address.eq.${rawPhone}`)
      .order("last_message_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!conversation) {
      return NextResponse.json({
        messages: [],
        conversationId: null,
        aiPaused: false,
      });
    }

    const { data: rawMessages } = await admin
      .from("messages")
      .select("id, direction, type, content, timestamp, status")
      .eq("organization_id", organization.id)
      .eq("conversation_id", conversation.id)
      .order("timestamp", { ascending: true })
      .limit(60);

    const messages = (rawMessages || []).map((m: any) => {
      let text = "";
      let attachmentUrl = null;
      let attachmentType = null;

      if (typeof m.content === "string") {
        text = m.content;
      } else if (m.content && typeof m.content === "object") {
        text = m.content.text || m.content.caption || m.content.body || "";
        attachmentUrl = m.content.url || m.content.file_url || null;
        attachmentType = m.content.mime_type?.startsWith("image/") ? "image" : m.content.mime_type ? "document" : null;
      }

      return {
        id: m.id,
        direction: m.direction, // 'incoming' (patient) or 'outgoing' (doctor/clinic)
        text,
        attachmentUrl,
        attachmentType,
        timestamp: m.timestamp,
        status: m.status,
      };
    });

    return NextResponse.json({
      messages,
      conversationId: conversation.id,
      aiPaused: Boolean(conversation.ai_paused),
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to fetch messages" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const payload = await request.json().catch(() => ({})) as {
      phone?: string;
      text?: string;
      patientName?: string;
    };

    const rawPhone = payload.phone?.trim() || "";
    const text = payload.text?.trim() || "";
    const patientName = payload.patientName?.trim() || "Patient";

    if (!rawPhone || !text) {
      return NextResponse.json({ error: "Phone and message text are required." }, { status: 400 });
    }

    let cleanPhone = rawPhone.replace(/\D/g, "");
    if (cleanPhone.length === 10) cleanPhone = `91${cleanPhone}`;
    if (cleanPhone.length === 11 && cleanPhone.startsWith("0")) cleanPhone = `91${cleanPhone.slice(1)}`;

    const admin = createAdminClient();

    // 1. Find or create conversation
    let { data: conversation } = await admin
      .from("conversations")
      .select("id, organization_id, service, organization_address, contact_address, status")
      .eq("organization_id", organization.id)
      .eq("service", "whatsapp")
      .eq("chat_scope", "clinic_desk")
      .or(`contact_address.eq.${cleanPhone},contact_address.eq.+${cleanPhone},contact_address.eq.${rawPhone}`)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!conversation) {
      const { data: connection } = await admin
        .from("channel_connections")
        .select("external_phone_number_id")
        .eq("organization_id", organization.id)
        .eq("channel", "whatsapp")
        .maybeSingle();

      const phoneId = connection?.external_phone_number_id || "whatsapp_phone";

      const { data: newConv } = await admin
        .from("conversations")
        .insert({
          organization_id: organization.id,
          service: "whatsapp",
          organization_address: phoneId,
          contact_address: cleanPhone,
          name: patientName,
          status: "active",
          ai_paused: true,
          chat_scope: "clinic_desk",
          network_doctor_id: null,
        })
        .select()
        .single();

      conversation = newConv;
    } else {
      // Pause AI to ensure human doctor takeover
      await admin
        .from("conversations")
        .update({ ai_paused: true })
        .eq("id", conversation.id);
    }

    if (!conversation) {
      return NextResponse.json({ error: "Could not initialize conversation." }, { status: 500 });
    }

    // Insert message into DB
    const nowIso = new Date().toISOString();
    const { data: insertedMsg, error: msgError } = await admin
      .from("messages")
      .insert({
        organization_id: organization.id,
        conversation_id: conversation.id,
        direction: "outgoing",
        type: "text",
        content: { text, body: text, sender_role: "clinic", sender_label: `${organization.name || "Clinic"} Desk` },
        timestamp: nowIso,
        status: "sent",
      })
      .select()
      .single();

    if (msgError) {
      return NextResponse.json({ error: msgError.message }, { status: 500 });
    }

    // Attempt direct dispatch via WhatsApp channel
    try {
      const { data: connection } = await admin
        .from("channel_connections")
        .select("external_phone_number_id")
        .eq("organization_id", organization.id)
        .eq("channel", "whatsapp")
        .maybeSingle();

      if (connection?.external_phone_number_id) {
        const phoneId = connection.external_phone_number_id;
        let accessToken: string | null = null;
        try {
          const { data: vaultToken } = await admin.rpc("get_whatsapp_access_token", {
            p_organization_id: organization.id,
            p_phone_number_id: phoneId,
          });
          if (typeof vaultToken === "string") accessToken = vaultToken;
        } catch {}

        if (!accessToken) {
          accessToken = process.env.META_SYSTEM_USER_ACCESS_TOKEN || process.env.WHATSAPP_SYSTEM_TOKEN || null;
        }

        if (accessToken) {
          const graphVersion = process.env.WHATSAPP_CLOUD_API_VERSION || "v24.0";
          await fetch(`https://graph.facebook.com/${graphVersion}/${phoneId}/messages`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${accessToken}`,
            },
            body: JSON.stringify({
              messaging_product: "whatsapp",
              recipient_type: "individual",
              to: cleanPhone,
              type: "text",
              text: { preview_url: false, body: text },
            }),
          });
        }
      }
    } catch (e) {
      // Message logged in DB regardless
    }

    return NextResponse.json({
      ok: true,
      message: {
        id: insertedMsg.id,
        direction: "outgoing",
        text,
        timestamp: nowIso,
        status: "sent",
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to send doctor reply" }, { status: 500 });
  }
}
