import { NextResponse } from "next/server";
import { dispatchMetaWhatsAppWithId } from "@/lib/network/doctor-whatsapp";
import {
  NO_STORE_HEADERS,
  UUID_RE,
  createServiceAdminClient,
  normalizeCanonicalPhone,
  sanitizeExternalHttpsUrl,
  verifyPatientPortalSession,
} from "@/lib/patient/security";

export const dynamic = "force-dynamic";

function normalizePhoneVariants(raw?: string | null) {
  const { digits, last10 } = normalizeCanonicalPhone(raw);
  if (last10.length !== 10) return { canonical: "", variants: [] as string[] };
  const variants = Array.from(new Set([digits, `+${digits}`, last10, `+91${last10}`, `0${last10}`]));
  return {
    canonical: digits,
    variants,
  };
}

function cleanDoctorDisplay(name: string): string {
  const stripped = String(name ?? "").replace(/^Dr\.?\s+/i, "").trim();
  return stripped || "Attending Doctor";
}

async function resolveActiveOrgContext(
  admin: any,
  session: { organizationId: string; businessName: string; patient: { phone?: string | null; identity_status?: string | null } },
  requestedOrgId?: string | null
) {
  const cleanRequested = String(requestedOrgId ?? "").trim();
  if (!cleanRequested || cleanRequested === session.organizationId) {
    return { organizationId: session.organizationId, businessName: session.businessName };
  }
  if (!UUID_RE.test(cleanRequested)) return null;

  const isVerified =
    session.patient.identity_status === "verified" ||
    session.patient.identity_status === "staff_verified";
  const { last10 } = normalizeCanonicalPhone(session.patient.phone);
  if (!isVerified || last10.length !== 10) return null;

  const { data: appt } = await admin
    .from("appointments")
    .select("id")
    .eq("organization_id", cleanRequested)
    .neq("status", "cancelled")
    .ilike("customer_phone", `%${last10}`)
    .limit(1)
    .maybeSingle();

  if (!appt) return null;

  const { data: orgRow } = await admin
    .from("organizations")
    .select("name")
    .eq("id", cleanRequested)
    .maybeSingle();

  return {
    organizationId: cleanRequested,
    businessName: orgRow?.name || session.businessName,
  };
}

async function resolveAvailableClinics(
  admin: any,
  session: { organizationId: string; businessName: string; patient: { phone?: string | null } }
): Promise<Array<{ id: string; name: string }>> {
  const map = new Map<string, string>();
  map.set(session.organizationId, session.businessName);

  const { last10 } = normalizeCanonicalPhone(session.patient.phone);
  if (last10.length === 10) {
    const { data: appts } = await admin
      .from("appointments")
      .select("organization_id, organization:organizations(id, name)")
      .neq("status", "cancelled")
      .ilike("customer_phone", `%${last10}`)
      .order("starts_at", { ascending: false })
      .limit(30);

    for (const row of appts ?? []) {
      const orgObj = Array.isArray((row as any).organization) ? (row as any).organization[0] : (row as any).organization;
      const oid = String((row as any).organization_id ?? orgObj?.id ?? "").trim();
      const oname = String(orgObj?.name ?? "").trim();
      if (oid && !map.has(oid)) {
        map.set(oid, oname || "Clinic");
      }
    }
  }

  return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
}

async function resolveVisitChatContext(admin: any, organizationId: string, rawPhone?: string | null, fallbackDoctorName?: string) {
  const digits = String(rawPhone ?? "").replace(/\D/g, "");
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  let latestAppt: any = null;
  if (last10) {
    const { data } = await admin
      .from("appointments")
      .select("id, resource_id, network_doctor_id, starts_at, ends_at, status, resource:booking_resources(name)")
      .eq("organization_id", organizationId)
      .neq("status", "cancelled")
      .ilike("customer_phone", `%${last10}`)
      .order("starts_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    latestAppt = data;
  }

  let networkDoctorId: string | null = latestAppt?.network_doctor_id ?? null;
  let doctorUserId: string | null = null;
  let doctorCode: string | null = null;
  let doctorPhone: string | null = null;
  const resObj = Array.isArray(latestAppt?.resource) ? latestAppt.resource[0] : latestAppt?.resource;
  let doctorName = String(resObj?.name ?? fallbackDoctorName ?? "Doctor");

  if (!networkDoctorId && latestAppt?.resource_id) {
    const { data: link } = await admin
      .from("doctor_clinic_links")
      .select("doctor_id")
      .eq("organization_id", organizationId)
      .eq("resource_id", latestAppt.resource_id)
      .eq("status", "active")
      .limit(1)
      .maybeSingle();
    networkDoctorId = link?.doctor_id ?? null;
  }

  if (networkDoctorId) {
    const { data: netDoc } = await admin
      .from("network_doctors")
      .select("user_id, doc_code, full_name, phone_e164")
      .eq("id", networkDoctorId)
      .maybeSingle();
    if (netDoc) {
      doctorUserId = netDoc.user_id ?? null;
      doctorCode = netDoc.doc_code ?? null;
      doctorPhone = netDoc.phone_e164 ?? null;
      if (netDoc.full_name) doctorName = String(netDoc.full_name);
    }
  }

  const anchorIso = latestAppt?.ends_at || latestAppt?.starts_at || null;
  const freeWindowExpiresAt = anchorIso
    ? new Date(new Date(anchorIso).getTime() + 24 * 3600 * 1000).toISOString()
    : null;
  const isWithinFreeWindow = freeWindowExpiresAt ? Date.now() <= Date.parse(freeWindowExpiresAt) : false;

  return {
    appointmentId: latestAppt?.id ?? null,
    networkDoctorId,
    doctorUserId,
    doctorCode,
    doctorPhone,
    doctorName,
    freeWindowExpiresAt,
    isWithinFreeWindow,
  };
}

export async function GET(request: Request) {
  try {
    const admin = createServiceAdminClient();
    if (!admin) return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });

    const session = await verifyPatientPortalSession(request, admin, new Set(["records", "bookings", "all"]));
    if (!session) return NextResponse.json({ error: "Unauthorized session." }, { status: 401, headers: NO_STORE_HEADERS });
    if (session.forbiddenScope) return NextResponse.json({ error: "Forbidden scope." }, { status: 403, headers: NO_STORE_HEADERS });

    const { canonical: phone, variants } = normalizePhoneVariants(session.patient.phone);
    if (!phone || variants.length === 0) {
      return NextResponse.json({ messages: [], primaryDoctor: cleanDoctorDisplay(session.primaryDoctor) }, { headers: NO_STORE_HEADERS });
    }

    const url = new URL(request.url);
    const activeOrg = await resolveActiveOrgContext(admin, session, url.searchParams.get("org_id"));
    if (!activeOrg) {
      return NextResponse.json({ error: "Selected clinic is not linked to your Care Pass." }, { status: 403, headers: NO_STORE_HEADERS });
    }
    const activeOrgId = activeOrg.organizationId;
    const activeBusinessName = activeOrg.businessName;

    const rawScope = url.searchParams.get("scope");
    const viewScope = rawScope === "clinic_desk" ? "clinic_desk" : rawScope === "emergency" ? "emergency" : "doctor";

    let convQuery = admin
      .from("conversations")
      .select("id, emergency_post_window_count, free_window_expires_at, chat_scope")
      .eq("organization_id", activeOrgId)
      .in("contact_address", variants);

    convQuery =
      viewScope === "clinic_desk"
        ? convQuery.eq("chat_scope", "clinic_desk")
        : viewScope === "emergency"
          ? convQuery.eq("chat_scope", "emergency")
          : convQuery.in("chat_scope", ["doctor_direct", "emergency"]);

    const [{ data: conversation }, visitCtx, availableClinics] = await Promise.all([
      convQuery.order("last_message_at", { ascending: false }).limit(1).maybeSingle(),
      resolveVisitChatContext(admin, activeOrgId, session.patient.phone, session.primaryDoctor),
      resolveAvailableClinics(admin, session),
    ]);

    const cleanDoc = cleanDoctorDisplay(visitCtx.doctorName);
    const emergencyRemaining = Math.max(0, 3 - Number(conversation?.emergency_post_window_count ?? 0));
    const chatContext = {
      appointment_id: visitCtx.appointmentId,
      network_doctor_id: visitCtx.networkDoctorId,
      doctor_code: visitCtx.doctorCode,
      doctor_name: cleanDoc,
      free_window_expires_at: visitCtx.freeWindowExpiresAt ?? conversation?.free_window_expires_at ?? null,
      is_within_free_window: visitCtx.isWithinFreeWindow,
      emergency_remaining: emergencyRemaining,
    };

    if (!conversation) {
      return NextResponse.json(
        {
          messages: [
            {
              id: "welcome_msg",
              direction: "outgoing",
              text: `Hello ${session.patient.full_name}, this is the verified clinical care channel for ${activeBusinessName} with Dr. ${cleanDoc}. ${
                visitCtx.isWithinFreeWindow
                  ? "Your 24-hour free post-visit doctor chat window is active."
                  : "Your 24-hour free doctor window has ended — you can message Clinic Reception or use Emergency (Free)."
              }`,
              timestamp: new Date().toISOString(),
              status: "delivered",
            },
          ],
          primaryDoctor: cleanDoc,
          businessName: activeBusinessName,
          activeOrgId,
          availableClinics,
          chatContext,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const { data: rawMessages } = await admin
      .from("messages")
      .select("id, direction, content, timestamp, status")
      .eq("organization_id", activeOrgId)
      .eq("conversation_id", conversation.id)
      .order("timestamp", { ascending: true })
      .limit(50);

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

      if (m.direction === "outgoing" && !senderLabel) {
        senderLabel = viewScope === "clinic_desk" ? `${activeBusinessName} Desk` : `Dr. ${cleanDoc}`;
      }

      const statusText =
        typeof m.status === "string"
          ? m.status
          : m.status && typeof m.status === "object"
            ? (m.status.read ? "read" : m.status.delivered ? "delivered" : m.status.sent ? "sent" : "delivered")
            : "delivered";

      return {
        id: m.id,
        direction: m.direction,
        text,
        senderLabel,
        attachmentUrl,
        attachmentType,
        timestamp: m.timestamp,
        status: statusText,
      };
    });

    return NextResponse.json(
      {
        messages,
        primaryDoctor: cleanDoc,
        businessName: activeBusinessName,
        activeOrgId,
        availableClinics,
        chatContext,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[PATIENT_CHAT_GET] Error:", err);
    return NextResponse.json({ error: "Failed to load chat." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}

export async function POST(request: Request) {
  try {
    const admin = createServiceAdminClient();
    if (!admin) return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });

    const session = await verifyPatientPortalSession(request, admin, new Set(["records", "bookings", "all"]));
    if (!session) return NextResponse.json({ error: "Unauthorized session." }, { status: 401, headers: NO_STORE_HEADERS });
    if (session.forbiddenScope) return NextResponse.json({ error: "Forbidden scope." }, { status: 403, headers: NO_STORE_HEADERS });

    const body = await request.json().catch(() => ({}));
    const text = String(body.text ?? "").trim().slice(0, 2000);
    const attachmentUrl = sanitizeExternalHttpsUrl(body.attachmentUrl);
    const attachmentType = body.attachmentType === "image" ? "image" : body.attachmentType === "document" ? "document" : null;
    const requestedScope = body.chatScope === "emergency" ? "emergency" : body.chatScope === "clinic_desk" ? "clinic_desk" : "doctor_direct";
    if ((requestedScope === "doctor_direct" || requestedScope === "emergency") && session.scope === "bookings") {
      return NextResponse.json({ error: "Medical chat requires records-level portal access." }, { status: 403, headers: NO_STORE_HEADERS });
    }

    const activeOrg = await resolveActiveOrgContext(admin, session, body.org_id);
    if (!activeOrg) {
      return NextResponse.json({ error: "Selected clinic is not linked to your Care Pass." }, { status: 403, headers: NO_STORE_HEADERS });
    }
    const activeOrgId = activeOrg.organizationId;

    if (!text && !attachmentUrl) {
      return NextResponse.json({ error: "Please type a message or attach a valid file." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const { canonical: phone, variants } = normalizePhoneVariants(session.patient.phone);
    if (!phone || variants.length === 0) {
      return NextResponse.json({ error: "Valid 10-digit patient phone number is required for chat routing." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    let existingConvQuery = admin
      .from("conversations")
      .select("id, organization_address, emergency_post_window_count, chat_scope")
      .eq("organization_id", activeOrgId)
      .in("contact_address", variants);

    existingConvQuery =
      requestedScope === "clinic_desk"
        ? existingConvQuery.eq("chat_scope", "clinic_desk")
        : existingConvQuery.in("chat_scope", ["doctor_direct", "emergency"]);

    const [{ data: existingConv }, visitCtx, { data: waConn }] = await Promise.all([
      existingConvQuery.order("last_message_at", { ascending: false }).limit(1).maybeSingle(),
      resolveVisitChatContext(admin, activeOrgId, session.patient.phone, session.primaryDoctor),
      admin
        .from("channel_connections")
        .select("external_phone_number_id")
        .eq("organization_id", activeOrgId)
        .eq("channel", "whatsapp")
        .in("status", ["live", "connected", "active"])
        .limit(1)
        .maybeSingle(),
    ]);

    if (!visitCtx.isWithinFreeWindow && requestedScope === "doctor_direct") {
      return NextResponse.json(
        {
          error: "Your 24-hour free direct doctor follow-up window has ended. Choose Emergency (Free) or Message Clinic Reception.",
          code: "WINDOW_EXPIRED",
        },
        { status: 402, headers: NO_STORE_HEADERS }
      );
    }

    if (!visitCtx.isWithinFreeWindow && requestedScope === "emergency" && !visitCtx.appointmentId) {
      return NextResponse.json(
        {
          error: "Emergency doctor escalation requires an appointment at this clinic. Please call 108 in a medical emergency or message Clinic Reception.",
          code: "NO_VISIT",
        },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    const postWindowEmergencyCount = Number(existingConv?.emergency_post_window_count ?? 0);
    if (!visitCtx.isWithinFreeWindow && requestedScope === "emergency" && postWindowEmergencyCount >= 3) {
      return NextResponse.json(
        {
          error: "Emergency free message limit (3) reached for this visit. Please contact the clinic directly or call 108 in a medical emergency.",
          code: "EMERGENCY_LIMIT_REACHED",
        },
        { status: 429, headers: NO_STORE_HEADERS }
      );
    }

    const now = new Date().toISOString();
    let orgAddress = existingConv?.organization_address || waConn?.external_phone_number_id || "";
    if (!orgAddress) {
      const { data: existingOrgAddr } = await admin
        .from("organizations_addresses")
        .select("address")
        .eq("organization_id", activeOrgId)
        .limit(1)
        .maybeSingle();
      orgAddress = existingOrgAddr?.address || "whatsapp_phone";
    }

    // 1. Find or create active visit-anchored conversation (never clobber doctor_direct badge silently)
    let conversation = existingConv;

    if (!conversation) {
      const { data: existingContactAddr } = await admin
        .from("contacts_addresses")
        .select("address")
        .eq("organization_id", activeOrgId)
        .eq("service", "whatsapp")
        .in("address", variants)
        .limit(1)
        .maybeSingle();
      const resolvedContactAddr = existingContactAddr?.address || phone;

      const [orgUpRes, contactUpRes] = await Promise.all([
        admin.from("organizations_addresses").upsert(
          { organization_id: activeOrgId, service: "whatsapp", address: orgAddress, status: "connected" },
          { onConflict: "organization_id,address", ignoreDuplicates: true }
        ),
        admin.from("contacts_addresses").upsert(
          { organization_id: activeOrgId, service: "whatsapp", address: resolvedContactAddr, status: "active" },
          { onConflict: "organization_id,service,address", ignoreDuplicates: true }
        ),
      ]);

      let { data: newConv, error: convErr } = await admin
        .from("conversations")
        .insert({
          organization_id: activeOrgId,
          service: "whatsapp",
          organization_address: orgAddress,
          contact_address: resolvedContactAddr,
          name: session.patient.full_name || "Patient",
          status: "active",
          ai_paused: requestedScope !== "clinic_desk",
          appointment_id: visitCtx.appointmentId,
          network_doctor_id: requestedScope === "clinic_desk" ? null : visitCtx.networkDoctorId,
          chat_scope: requestedScope,
          free_window_expires_at: visitCtx.freeWindowExpiresAt,
          emergency_post_window_count: !visitCtx.isWithinFreeWindow && requestedScope === "emergency" ? 1 : 0,
          last_message_at: now,
          updated_at: now,
        })
        .select("id, organization_address, emergency_post_window_count, chat_scope")
        .single();

      if (convErr?.code === "23505") {
        const { data: fallbackConv } = await admin
          .from("conversations")
          .select("id, organization_address, emergency_post_window_count, chat_scope")
          .eq("organization_id", activeOrgId)
          .in("contact_address", variants)
          .order("last_message_at", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (fallbackConv) {
          newConv = fallbackConv;
          convErr = null;
        }
      }

      if (convErr || !newConv) {
        console.error("[PATIENT_CHAT_POST] Conversation creation error:", convErr?.message, orgUpRes.error?.message, contactUpRes.error?.message);
        return NextResponse.json(
          {
            error: "Could not initialize clinical chat.",
            detail: convErr?.message || orgUpRes.error?.message || contactUpRes.error?.message || "unknown",
            code: convErr?.code || null,
          },
          { status: 500, headers: NO_STORE_HEADERS }
        );
      }
      conversation = newConv;
    } else {
      const { error: convUpdateErr } = await admin
        .from("conversations")
        .update({
          ai_paused: requestedScope !== "clinic_desk",
          appointment_id: visitCtx.appointmentId ?? undefined,
          network_doctor_id: requestedScope === "clinic_desk" ? null : visitCtx.networkDoctorId,
          chat_scope: requestedScope === "clinic_desk" ? "clinic_desk" : (requestedScope === "emergency" ? "emergency" : conversation.chat_scope),
          free_window_expires_at: visitCtx.freeWindowExpiresAt ?? undefined,
          emergency_post_window_count:
            !visitCtx.isWithinFreeWindow && requestedScope === "emergency"
              ? postWindowEmergencyCount + 1
              : postWindowEmergencyCount,
          last_message_at: now,
          updated_at: now,
        })
        .eq("id", conversation.id);
      if (convUpdateErr) {
        console.warn("[PATIENT_CHAT_POST] Conversation update warning:", convUpdateErr.message);
      }
    }

    // 2. Canonical public.messages row (service, organization_address, contact_address, content CHECK, jsonb status; NO non-existent `type` column)
    const contentType = attachmentUrl ? "file" : "text";
    const contentKind = attachmentUrl ? (attachmentType === "image" ? "image" : "document") : "text";
    const messageContent: Record<string, unknown> = {
      version: "1",
      type: contentType,
      kind: contentKind,
      text: text || "Clinical attachment",
      body: text || "Clinical attachment",
      sender_role: "patient",
      ...(requestedScope === "emergency" ? { is_emergency: true } : {}),
      ...(attachmentUrl
        ? {
            url: attachmentUrl,
            mime_type: attachmentType === "image" ? "image/jpeg" : "application/pdf",
          }
        : {}),
    };

    const { data: newMsg, error: msgErr } = await admin
      .from("messages")
      .insert({
        organization_id: activeOrgId,
        conversation_id: conversation.id,
        service: "whatsapp",
        organization_address: orgAddress,
        contact_address: phone,
        direction: "incoming",
        content: messageContent,
        timestamp: now,
        status: { received: now },
      })
      .select("id, direction, content, timestamp, status")
      .single();

    if (msgErr) {
      console.error("[PATIENT_CHAT_POST] Message insert error:", msgErr.message);
      return NextResponse.json({ error: "Failed to record message in conversation thread." }, { status: 500, headers: NO_STORE_HEADERS });
    }

    // 3. Targeted Notification Routing inside activeOrgId
    try {
      let recipientIds: string[] = [];
      let targetHref = `/app/conversations?phone=${phone}`;

      const { data: humanAgents } = await admin
        .from("agents")
        .select("user_id")
        .eq("organization_id", activeOrgId)
        .eq("ai", false)
        .not("user_id", "is", null);

      const clinicAgentIds = Array.from(
        new Set((humanAgents ?? []).map((a: any) => a.user_id).filter((id: unknown): id is string => typeof id === "string" && id.length > 0))
      );

      if (requestedScope !== "clinic_desk" && visitCtx.doctorUserId) {
        recipientIds = [visitCtx.doctorUserId];
        targetHref = "/app/my-chambers";
      } else {
        recipientIds = clinicAgentIds;
      }

      if (recipientIds.length > 0) {
        const prefix = requestedScope === "emergency" ? "🚨 Emergency" : requestedScope === "clinic_desk" ? "🏥 Clinic Desk" : "💬 Doctor Chat";
        await admin.from("app_notifications").insert(
          recipientIds.map((recipientUserId) => ({
            organization_id: activeOrgId,
            recipient_user_id: recipientUserId,
            notification_type: requestedScope === "clinic_desk" ? "system" : "serious_action",
            priority: requestedScope === "clinic_desk" ? "normal" : "high",
            title: `${prefix}: ${session.patient.full_name}`.slice(0, 160),
            body: text || "Patient shared a clinical document / report.",
            href: targetHref,
            entity_type: "patient_urgent_message",
            entity_id: newMsg.id,
            escalation_level: requestedScope === "emergency" ? 2 : 1,
          }))
        );
      }

      // Resolve org-scoped patient_id & fallback created_by for patient_care_tasks
      const { data: orgPatient } =
        activeOrgId === session.organizationId
          ? { data: { id: session.patient.id } }
          : await admin
              .from("patient_profiles")
              .select("id")
              .eq("organization_id", activeOrgId)
              .ilike("phone", `%${phone.slice(-10)}`)
              .limit(1)
              .maybeSingle();

      const taskCreatorId = visitCtx.doctorUserId || clinicAgentIds[0] || null;
      if (orgPatient?.id && taskCreatorId) {
        await admin.from("patient_care_tasks").insert({
          organization_id: activeOrgId,
          patient_id: orgPatient.id,
          created_by: taskCreatorId,
          title: `Urgent Clinical Reply: ${session.patient.full_name}`.slice(0, 160),
          task_type: "follow_up",
          priority: requestedScope === "emergency" ? "urgent" : "high",
          status: "open",
          due_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
          details: `Patient submitted ${requestedScope.replace("_", " ")} message: "${text}". Please review and reply via Clinical Chat.`,
        });
      }

      // 4. WhatsApp Relay -> Doctor's Personal WhatsApp (privacy-preserving via Hospital WABA)
      if (requestedScope !== "clinic_desk" && visitCtx.networkDoctorId && visitCtx.doctorPhone) {
        const { canonical: doctorDigits } = normalizePhoneVariants(visitCtx.doctorPhone);
        if (doctorDigits.length >= 10) {
          const { data: docAlertTpl } = await admin
            .from("channel_message_templates")
            .select("provider_template_name, language_code")
            .eq("organization_id", activeOrgId)
            .eq("channel", "whatsapp")
            .eq("event_type", "doctor_patient_message_alert")
            .eq("status", "approved")
            .limit(1)
            .maybeSingle();

          const phoneId = String(waConn?.external_phone_number_id ?? "").trim();
          if (phoneId) {
            const scopeTag = requestedScope === "emergency" ? "EMERGENCY CARE" : "24h Follow-Up";
            const msgBody = text || "Shared a clinical file in Care Pass";
            const relayText =
              `💬 ${activeOrg.businessName} · ${scopeTag}\n` +
              `Patient: ${session.patient.full_name}\n` +
              `"${msgBody}"\n\n` +
              `↩️ Swipe-Reply to this message to answer directly into their Synthycon Care App (your personal number remains private).`;

            const dispatch = await dispatchMetaWhatsAppWithId({
              admin,
              organizationId: activeOrgId,
              phoneId,
              toDigits: doctorDigits,
              templateName: docAlertTpl?.provider_template_name ?? null,
              languageCode: docAlertTpl?.language_code ?? "en",
              bodyParams: docAlertTpl?.provider_template_name
                ? [session.patient.full_name, activeOrg.businessName, msgBody.slice(0, 240)]
                : undefined,
              fallbackText: relayText,
            });

            if (dispatch.ok) {
              try {
                await admin.from("doctor_whatsapp_relay_map").insert({
                  organization_id: activeOrgId,
                  doctor_id: visitCtx.networkDoctorId,
                  doctor_phone: doctorDigits,
                  patient_conversation_id: conversation.id,
                  patient_name: session.patient.full_name,
                  outbound_wamid: dispatch.wamid,
                });
              } catch {
                // Non-blocking if relay table migration not yet applied
              }
            }
          }
        }
      }
    } catch (notifErr) {
      console.warn("[PATIENT_CHAT_POST] Non-blocking notification error:", notifErr);
    }

    const updatedEmergencyRemaining =
      !visitCtx.isWithinFreeWindow && requestedScope === "emergency"
        ? Math.max(0, 3 - (postWindowEmergencyCount + 1))
        : undefined;

    return NextResponse.json(
      {
        ok: true,
        emergency_remaining: updatedEmergencyRemaining,
        message: {
          id: newMsg.id,
          direction: "incoming",
          text,
          attachmentUrl,
          attachmentType,
          timestamp: now,
          status: "delivered",
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("[PATIENT_CHAT_POST] Unexpected error:", err);
    return NextResponse.json({ error: "Failed to send message." }, { status: 500, headers: NO_STORE_HEADERS });
  }
}
