import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

function buildPhoneFilter(rawPhone: string) {
  const digits = rawPhone.replace(/\D/g, "");
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  const canonical =
    digits.length === 10
      ? `91${digits}`
      : digits.length === 11 && digits.startsWith("0")
        ? `91${digits.slice(1)}`
        : digits;
  const variants = Array.from(new Set([canonical, `+${canonical}`, last10, `+91${last10}`, `0${last10}`, rawPhone.trim()].filter(Boolean)));
  return {
    canonical,
    last10,
    filter: variants.map((v) => `contact_address.eq.${v}`).join(","),
  };
}

export async function GET(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const rawPhone = searchParams.get("phone") || "";
    const requestedScope = searchParams.get("scope") || "all";
    if (!rawPhone) {
      return NextResponse.json({ error: "Phone number is required." }, { status: 400 });
    }

    const { last10, filter } = buildPhoneFilter(rawPhone);
    const admin = createAdminClient();

    let convQuery = admin
      .from("conversations")
      .select("id, status, ai_paused, chat_scope, free_window_expires_at, last_message_at")
      .eq("organization_id", organization.id)
      .eq("service", "whatsapp")
      .or(filter);

    if (requestedScope === "clinic_desk") {
      convQuery = convQuery.eq("chat_scope", "clinic_desk");
    } else if (requestedScope === "doctor_direct") {
      convQuery = convQuery.in("chat_scope", ["doctor_direct", "emergency"]);
    } else {
      convQuery = convQuery.in("chat_scope", ["clinic_desk", "doctor_direct", "emergency"]);
    }

    const [{ data: convs }, { data: latestAppt }] = await Promise.all([
      convQuery.order("last_message_at", { ascending: false }).limit(5),
      last10
        ? admin
            .from("appointments")
            .select("id, starts_at, ends_at, resource:booking_resources(name)")
            .eq("organization_id", organization.id)
            .neq("status", "cancelled")
            .ilike("customer_phone", `%${last10}`)
            .order("starts_at", { ascending: false })
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null as any }),
    ]);

    const anchorIso = latestAppt?.ends_at || latestAppt?.starts_at || null;
    const postVisitWindowExpiresAt = anchorIso
      ? new Date(new Date(anchorIso).getTime() + 24 * 3600 * 1000).toISOString()
      : null;
    const postVisitWindowOpen = postVisitWindowExpiresAt
      ? Date.now() <= Date.parse(postVisitWindowExpiresAt)
      : false;

    const convList = convs || [];
    if (convList.length === 0) {
      return NextResponse.json({
        messages: [],
        conversationId: null,
        aiPaused: false,
        postVisitWindowExpiresAt,
        postVisitWindowOpen,
        whatsappWindowEndsAt: null,
        whatsappWindowOpen: false,
      });
    }

    const scopeByConvId = new Map<string, string>(
      convList.map((c: any) => [String(c.id), String(c.chat_scope || "clinic_desk")])
    );
    const convIds = convList.map((c: any) => c.id);

    const { data: rawMessages } = await admin
      .from("messages")
      .select("id, conversation_id, direction, type, content, timestamp, status")
      .eq("organization_id", organization.id)
      .in("conversation_id", convIds)
      .order("timestamp", { ascending: true })
      .limit(100);

    const messages = (rawMessages || []).map((m: any) => {
      let text = "";
      let attachmentUrl = null;
      let attachmentType = null;
      let senderLabel: string | null = null;

      if (typeof m.content === "string") {
        text = m.content;
      } else if (m.content && typeof m.content === "object") {
        text = m.content.text || m.content.caption || m.content.body || "";
        attachmentUrl = m.content.url || m.content.file_url || null;
        attachmentType = m.content.mime_type?.startsWith("image/") ? "image" : m.content.mime_type ? "document" : null;
        senderLabel = typeof m.content.sender_label === "string" ? m.content.sender_label : null;
      }

      return {
        id: m.id,
        conversationId: m.conversation_id,
        chatScope: scopeByConvId.get(String(m.conversation_id)) || "clinic_desk",
        direction: m.direction,
        text,
        senderLabel,
        attachmentUrl,
        attachmentType,
        timestamp: m.timestamp,
        status: m.status,
      };
    });

    const latestIncoming = [...messages].reverse().find((m) => m.direction === "incoming");
    const whatsappWindowEndsAt = latestIncoming?.timestamp
      ? new Date(new Date(latestIncoming.timestamp).getTime() + 24 * 3600 * 1000).toISOString()
      : null;
    const whatsappWindowOpen = whatsappWindowEndsAt
      ? Date.now() <= Date.parse(whatsappWindowEndsAt)
      : false;

    return NextResponse.json({
      messages,
      conversationId: convList[0]?.id ?? null,
      aiPaused: convList.some((c: any) => Boolean(c.ai_paused)),
      postVisitWindowExpiresAt,
      postVisitWindowOpen,
      whatsappWindowEndsAt,
      whatsappWindowOpen,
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
      chatScope?: "clinic_desk" | "doctor_direct";
      doctorName?: string;
    };

    const rawPhone = payload.phone?.trim() || "";
    const text = payload.text?.trim() || "";
    const patientName = payload.patientName?.trim() || "Patient";
    const targetScope = payload.chatScope === "doctor_direct" ? "doctor_direct" : "clinic_desk";

    if (!rawPhone || !text) {
      return NextResponse.json({ error: "Phone and message text are required." }, { status: 400 });
    }

    const { canonical: cleanPhone, filter } = buildPhoneFilter(rawPhone);
    const admin = createAdminClient();

    // 1. Find or create scoped conversation
    let convQuery = admin
      .from("conversations")
      .select("id, organization_id, service, organization_address, contact_address, status, chat_scope")
      .eq("organization_id", organization.id)
      .eq("service", "whatsapp")
      .or(filter);

    convQuery =
      targetScope === "doctor_direct"
        ? convQuery.in("chat_scope", ["doctor_direct", "emergency"])
        : convQuery.eq("chat_scope", "clinic_desk");

    let { data: conversation } = await convQuery
      .order("last_message_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nowIso = new Date().toISOString();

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
          chat_scope: targetScope,
          network_doctor_id: null,
          last_message_at: nowIso,
          updated_at: nowIso,
        })
        .select()
        .single();

      conversation = newConv;
    } else {
      await admin
        .from("conversations")
        .update({ ai_paused: true, last_message_at: nowIso, updated_at: nowIso })
        .eq("id", conversation.id);
    }

    if (!conversation) {
      return NextResponse.json({ error: "Could not initialize conversation." }, { status: 500 });
    }

    const senderLabel =
      targetScope === "doctor_direct"
        ? payload.doctorName?.trim()
          ? (payload.doctorName.trim().startsWith("Dr.") ? payload.doctorName.trim() : `Dr. ${payload.doctorName.trim()}`)
          : "Doctor"
        : `${organization.name || "Clinic"} Desk`;

    // Check Meta 24h session window on this conversation before attempting free-form WA push
    const { data: latestIncoming } = await admin
      .from("messages")
      .select("timestamp")
      .eq("organization_id", organization.id)
      .eq("conversation_id", conversation.id)
      .eq("direction", "incoming")
      .order("timestamp", { ascending: false })
      .limit(1)
      .maybeSingle();

    const incomingMs = latestIncoming?.timestamp ? new Date(latestIncoming.timestamp).getTime() : Number.NaN;
    const whatsappWindowOpen = Number.isFinite(incomingMs) && Date.now() - incomingMs < 24 * 60 * 60 * 1000;

    // Always insert into Care Pass chat thread so the patient sees it live in-app
    const { data: insertedMsg, error: msgError } = await admin
      .from("messages")
      .insert({
        organization_id: organization.id,
        conversation_id: conversation.id,
        direction: "outgoing",
        type: "text",
        content: {
          text,
          body: text,
          sender_role: targetScope === "doctor_direct" ? "doctor" : "clinic",
          sender_label: senderLabel,
        },
        timestamp: nowIso,
        status: "sent",
      })
      .select()
      .single();

    if (msgError) {
      return NextResponse.json({ error: msgError.message }, { status: 500 });
    }

    let whatsappDelivered = false;
    if (whatsappWindowOpen) {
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
            const waRes = await fetch(`https://graph.facebook.com/${graphVersion}/${phoneId}/messages`, {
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
                text: { preview_url: false, body: `${senderLabel}: ${text}` },
              }),
            });
            whatsappDelivered = waRes.ok;
          }
        }
      } catch {
        // Message still saved for in-app Care Pass delivery
      }
    }

    return NextResponse.json({
      ok: true,
      whatsappDelivered,
      whatsappWindowOpen,
      message: {
        id: insertedMsg.id,
        chatScope: conversation.chat_scope || targetScope,
        direction: "outgoing",
        text,
        senderLabel,
        timestamp: nowIso,
        status: "sent",
      },
    });
  } catch (err: any) {
    return NextResponse.json({ error: err?.message || "Failed to send doctor reply" }, { status: 500 });
  }
}
