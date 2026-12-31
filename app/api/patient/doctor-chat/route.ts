import { NextResponse } from "next/server";
import { normalizeSafePhoneVariants, requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/patient/security";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const gate = await requireClinicMember("member");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { organization } = gate;

    const { searchParams } = new URL(request.url);
    const rawPhone = searchParams.get("phone") || "";
    const requestedScope = searchParams.get("scope") || "all";
    const { last10, variants } = normalizeSafePhoneVariants(rawPhone);
    if (!last10 || variants.length === 0) {
      return NextResponse.json({ error: "Valid patient phone number is required." }, { status: 400 });
    }

    const admin = createAdminClient();

    let convQuery = admin
      .from("conversations")
      .select("id, status, ai_paused, chat_scope, free_window_expires_at, last_message_at")
      .eq("organization_id", organization.id)
      .eq("service", "whatsapp")
      .in("contact_address", variants);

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
      .select("id, conversation_id, direction, content, timestamp, status")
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
    const gate = await requireClinicMember("member");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { organization } = gate;

    const payload = (await request.json().catch(() => ({}))) as {
      phone?: string;
      text?: string;
      patientName?: string;
      chatScope?: "clinic_desk" | "doctor_direct";
      doctorName?: string;
      doctorId?: string;
    };

    const rawPhone = payload.phone?.trim() || "";
    const text = payload.text?.trim().slice(0, 2000) || "";
    const patientName = payload.patientName?.trim().slice(0, 120) || "Patient";
    const targetScope = payload.chatScope === "doctor_direct" ? "doctor_direct" : "clinic_desk";

    const { canonical: cleanPhone, last10, variants } = normalizeSafePhoneVariants(rawPhone);
    if (!last10 || !text || variants.length === 0) {
      return NextResponse.json({ error: "Valid phone and message text are required." }, { status: 400 });
    }

    const admin = createAdminClient();

    // 1. Find or create scoped conversation
    let convQuery = admin
      .from("conversations")
      .select("id, organization_id, service, organization_address, contact_address, status, chat_scope, network_doctor_id")
      .eq("organization_id", organization.id)
      .eq("service", "whatsapp")
      .in("contact_address", variants);

    convQuery =
      targetScope === "doctor_direct"
        ? convQuery.in("chat_scope", ["doctor_direct", "emergency"])
        : convQuery.eq("chat_scope", "clinic_desk");

    let { data: conversation } = await convQuery
      .order("last_message_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const nowIso = new Date().toISOString();

    const { data: connection } = await admin
      .from("channel_connections")
      .select("external_phone_number_id")
      .eq("organization_id", organization.id)
      .eq("channel", "whatsapp")
      .in("status", ["live", "connected", "test", "active"])
      .limit(1)
      .maybeSingle();

    const phoneId = String(connection?.external_phone_number_id || "whatsapp_phone");

    // Resolve network_doctor_id when creating/updating doctor_direct thread
    let resolvedNetworkDoctorId: string | null = conversation?.network_doctor_id ?? null;
    if (targetScope === "doctor_direct" && !resolvedNetworkDoctorId) {
      if (payload.doctorId && UUID_RE.test(payload.doctorId)) {
        const { data: linkedDoc } = await admin
          .from("doctor_clinic_links")
          .select("doctor_id")
          .eq("organization_id", organization.id)
          .eq("doctor_id", payload.doctorId)
          .eq("status", "active")
          .maybeSingle();
        resolvedNetworkDoctorId = linkedDoc?.doctor_id ?? null;
      } else if (last10.length === 10) {
        const { data: latestAppt } = await admin
          .from("appointments")
          .select("resource_id")
          .eq("organization_id", organization.id)
          .ilike("customer_phone", `%${last10}`)
          .order("starts_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (latestAppt?.resource_id) {
          const { data: docLink } = await admin
            .from("doctor_clinic_links")
            .select("doctor_id")
            .eq("organization_id", organization.id)
            .eq("resource_id", latestAppt.resource_id)
            .eq("status", "active")
            .limit(1)
            .maybeSingle();
          resolvedNetworkDoctorId = docLink?.doctor_id ?? null;
        }
      }
    }

    if (!conversation) {
      let resolvedOrgAddr = String(connection?.external_phone_number_id || "");
      if (!resolvedOrgAddr) {
        const { data: existingOrgAddr } = await admin
          .from("organizations_addresses")
          .select("address")
          .eq("organization_id", organization.id)
          .limit(1)
          .maybeSingle();
        resolvedOrgAddr = existingOrgAddr?.address || "whatsapp_phone";
      }

      const { data: existingContactAddr } = await admin
        .from("contacts_addresses")
        .select("address")
        .eq("organization_id", organization.id)
        .eq("service", "whatsapp")
        .in("address", variants)
        .limit(1)
        .maybeSingle();
      const resolvedContactAddr = existingContactAddr?.address || cleanPhone;

      const [orgUpRes, contactUpRes] = await Promise.all([
        admin.from("organizations_addresses").upsert(
          { organization_id: organization.id, service: "whatsapp", address: resolvedOrgAddr, status: "connected" },
          { onConflict: "organization_id,address", ignoreDuplicates: true }
        ),
        admin.from("contacts_addresses").upsert(
          { organization_id: organization.id, service: "whatsapp", address: resolvedContactAddr, status: "active" },
          { onConflict: "organization_id,service,address", ignoreDuplicates: true }
        ),
      ]);

      let { data: newConv, error: convErr } = await admin
        .from("conversations")
        .insert({
          organization_id: organization.id,
          service: "whatsapp",
          organization_address: resolvedOrgAddr,
          contact_address: resolvedContactAddr,
          name: patientName,
          status: "active",
          ai_paused: true,
          chat_scope: targetScope,
          network_doctor_id: targetScope === "doctor_direct" ? resolvedNetworkDoctorId : null,
          last_message_at: nowIso,
          updated_at: nowIso,
        })
        .select()
        .single();

      if (convErr?.code === "23505") {
        const { data: fallbackConv } = await admin
          .from("conversations")
          .select("*")
          .eq("organization_id", organization.id)
          .eq("service", "whatsapp")
          .in("contact_address", variants)
          .order("last_message_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (fallbackConv) {
          newConv = fallbackConv;
          convErr = null;
        }
      }

      if (convErr) {
        console.error("[DOCTOR_CHAT_POST] Conversation creation error:", convErr.message, orgUpRes.error?.message, contactUpRes.error?.message);
        return NextResponse.json(
          {
            error: "Could not initialize conversation.",
            detail: convErr.message || orgUpRes.error?.message || contactUpRes.error?.message,
            code: convErr.code || null,
          },
          { status: 500 }
        );
      }
      conversation = newConv;
    } else {
      await admin
        .from("conversations")
        .update({
          ai_paused: true,
          last_message_at: nowIso,
          updated_at: nowIso,
          ...(targetScope === "doctor_direct" && !conversation.network_doctor_id && resolvedNetworkDoctorId
            ? { network_doctor_id: resolvedNetworkDoctorId }
            : {}),
        })
        .eq("id", conversation.id);
    }

    if (!conversation) {
      return NextResponse.json({ error: "Could not initialize conversation." }, { status: 500 });
    }

    const cleanDoctorName = payload.doctorName?.trim().replace(/^Dr\.\s*/i, "");
    const senderLabel =
      targetScope === "doctor_direct"
        ? cleanDoctorName
          ? `Dr. ${cleanDoctorName}`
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
        service: "whatsapp",
        organization_address: String(conversation.organization_address || phoneId),
        contact_address: String(conversation.contact_address || cleanPhone),
        direction: "outgoing",
        content: {
          version: "1",
          type: "text",
          kind: "text",
          text,
          body: text,
          sender_role: targetScope === "doctor_direct" ? "doctor" : "clinic",
          sender_label: senderLabel,
        },
        timestamp: nowIso,
        status: { sent: nowIso },
      })
      .select("id, direction, content, timestamp, status")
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
