import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { supabaseUrl } from "@/lib/supabase/config";
import crypto from "crypto";

export const dynamic = "force-dynamic";

function adminClient() {
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return null;
  return createClient(supabaseUrl, secret, { auth: { persistSession: false, autoRefreshToken: false } });
}

const cookieName = "omnirelay_patient_session";

function normalizePhoneVariants(raw?: string | null) {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (!digits) return { canonical: "", filter: "" };
  const last10 = digits.length >= 10 ? digits.slice(-10) : digits;
  const canonical = digits.length === 10 ? `91${digits}` : digits.length === 11 && digits.startsWith("0") ? `91${digits.slice(1)}` : digits;
  const variants = Array.from(new Set([canonical, `+${canonical}`, last10, `+91${last10}`, `0${last10}`]));
  return {
    canonical,
    filter: variants.map((v) => `contact_address.eq.${v}`).join(","),
  };
}

function cookieValue(request: Request) {
  const cookie = request.headers.get("cookie") ?? "";
  const value = cookie.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  return value ? decodeURIComponent(value.slice(cookieName.length + 1)) : "";
}

async function resolvePatientSession(request: Request, admin: any) {
  const sessionToken = cookieValue(request) || request.headers.get("x-patient-session-token") || "";
  if (!/^[a-f0-9]{64}$/.test(sessionToken)) return null;

  const { data: portalData } = await admin.rpc("get_patient_portal", { p_token: sessionToken });
  if (!portalData?.patient?.id) return null;

  const { data: patientProf } = await admin
    .from("patient_profiles")
    .select("id, organization_id, full_name, phone")
    .eq("id", portalData.patient.id)
    .maybeSingle();

  if (!patientProf) return null;

  return {
    patient: patientProf,
    organizationId: patientProf.organization_id,
    businessName: portalData.business || "Clinic",
    primaryDoctor: portalData.primary_doctor || "Doctor",
  };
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
      .select("user_id, doc_code, full_name")
      .eq("id", networkDoctorId)
      .maybeSingle();
    if (netDoc) {
      doctorUserId = netDoc.user_id ?? null;
      doctorCode = netDoc.doc_code ?? null;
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
    doctorName,
    freeWindowExpiresAt,
    isWithinFreeWindow,
  };
}

export async function GET(request: Request) {
  try {
    const admin = adminClient();
    if (!admin) return NextResponse.json({ error: "Service unavailable." }, { status: 503 });

    const session = await resolvePatientSession(request, admin);
    if (!session) return NextResponse.json({ error: "Unauthorized session." }, { status: 401 });

    const { canonical: phone, filter: phoneFilter } = normalizePhoneVariants(session.patient.phone);
    if (!phone) {
      return NextResponse.json({ messages: [], primaryDoctor: session.primaryDoctor });
    }

    const url = new URL(request.url);
    const viewScope = url.searchParams.get("scope") === "clinic_desk" ? "clinic_desk" : "doctor";

    let convQuery = admin
      .from("conversations")
      .select("id, emergency_post_window_count, free_window_expires_at, chat_scope")
      .eq("organization_id", session.organizationId)
      .or(phoneFilter);

    convQuery =
      viewScope === "clinic_desk"
        ? convQuery.eq("chat_scope", "clinic_desk")
        : convQuery.in("chat_scope", ["doctor_direct", "emergency"]);

    const [{ data: conversation }, visitCtx] = await Promise.all([
      convQuery.order("last_message_at", { ascending: false }).limit(1).maybeSingle(),
      resolveVisitChatContext(admin, session.organizationId, session.patient.phone, session.primaryDoctor),
    ]);

    const emergencyRemaining = Math.max(0, 3 - Number(conversation?.emergency_post_window_count ?? 0));
    const chatContext = {
      appointment_id: visitCtx.appointmentId,
      network_doctor_id: visitCtx.networkDoctorId,
      doctor_code: visitCtx.doctorCode,
      doctor_name: visitCtx.doctorName,
      free_window_expires_at: visitCtx.freeWindowExpiresAt ?? conversation?.free_window_expires_at ?? null,
      is_within_free_window: visitCtx.isWithinFreeWindow,
      emergency_remaining: emergencyRemaining,
    };

    if (!conversation) {
      return NextResponse.json({
        messages: [
          {
            id: "welcome_msg",
            direction: "outgoing",
            text: `Hello ${session.patient.full_name}, this is the verified clinical care channel for ${session.businessName} with Dr. ${visitCtx.doctorName}. ${
              visitCtx.isWithinFreeWindow
                ? "Your 24-hour free post-visit doctor chat window is active."
                : "Your 24-hour free doctor window has ended — you can message Clinic Reception or use Emergency (Free)."
            }`,
            timestamp: new Date().toISOString(),
            status: "delivered",
          },
        ],
        primaryDoctor: visitCtx.doctorName,
        businessName: session.businessName,
        chatContext,
      });
    }

    const { data: rawMessages } = await admin
      .from("messages")
      .select("id, direction, type, content, timestamp, status")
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
        senderLabel = viewScope === "clinic_desk" ? `${session.businessName} Desk` : `Dr. ${visitCtx.doctorName}`;
      }

      return {
        id: m.id,
        direction: m.direction, // 'incoming' = from patient, 'outgoing' = from doctor/clinic
        text,
        senderLabel,
        attachmentUrl,
        attachmentType,
        timestamp: m.timestamp,
        status: m.status || "delivered",
      };
    });

    return NextResponse.json({
      messages,
      primaryDoctor: visitCtx.doctorName,
      businessName: session.businessName,
      chatContext,
    });
  } catch (err: any) {
    console.error("[PATIENT_CHAT_GET] Error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const admin = adminClient();
    if (!admin) return NextResponse.json({ error: "Service unavailable." }, { status: 503 });

    const session = await resolvePatientSession(request, admin);
    if (!session) return NextResponse.json({ error: "Unauthorized session." }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const text = body.text?.trim() || "";
    const attachmentUrl = body.attachmentUrl?.trim() || null;
    const attachmentType = body.attachmentType || null;
    const requestedScope = body.chatScope === "emergency" ? "emergency" : body.chatScope === "clinic_desk" ? "clinic_desk" : "doctor_direct";

    if (!text && !attachmentUrl) {
      return NextResponse.json({ error: "Please type a message or attach a file." }, { status: 400 });
    }

    const { canonical: phone, filter: phoneFilter } = normalizePhoneVariants(session.patient.phone);
    if (!phone) {
      return NextResponse.json({ error: "Patient phone number is not available for chat routing." }, { status: 400 });
    }

    let existingConvQuery = admin
      .from("conversations")
      .select("id, emergency_post_window_count")
      .eq("organization_id", session.organizationId)
      .or(phoneFilter);

    existingConvQuery =
      requestedScope === "clinic_desk"
        ? existingConvQuery.eq("chat_scope", "clinic_desk")
        : existingConvQuery.in("chat_scope", ["doctor_direct", "emergency"]);

    const [{ data: existingConv }, visitCtx] = await Promise.all([
      existingConvQuery.order("last_message_at", { ascending: false }).limit(1).maybeSingle(),
      resolveVisitChatContext(admin, session.organizationId, session.patient.phone, session.primaryDoctor),
    ]);

    if (!visitCtx.isWithinFreeWindow && requestedScope === "doctor_direct") {
      return NextResponse.json(
        {
          error: "Your 24-hour free direct doctor follow-up window has ended. Choose Emergency (Free) or Message Clinic Reception.",
          code: "WINDOW_EXPIRED",
        },
        { status: 402 }
      );
    }

    const postWindowEmergencyCount = Number(existingConv?.emergency_post_window_count ?? 0);
    if (!visitCtx.isWithinFreeWindow && requestedScope === "emergency" && postWindowEmergencyCount >= 3) {
      return NextResponse.json(
        {
          error: "Emergency free message limit (3) reached for this visit. Please contact the clinic directly or call 108 in a medical emergency.",
          code: "EMERGENCY_LIMIT_REACHED",
        },
        { status: 429 }
      );
    }

    // 1. Find or create active visit-anchored conversation
    let conversation = existingConv;

    if (!conversation) {
      const { data: waConn } = await admin
        .from("channel_connections")
        .select("external_phone_number_id")
        .eq("organization_id", session.organizationId)
        .eq("channel", "whatsapp")
        .limit(1)
        .maybeSingle();

      const { data: newConv, error: convErr } = await admin
        .from("conversations")
        .insert({
          organization_id: session.organizationId,
          service: "whatsapp",
          organization_address: waConn?.external_phone_number_id || "whatsapp_phone",
          contact_address: phone,
          name: session.patient.full_name || "Patient",
          status: "active",
          ai_paused: requestedScope !== "clinic_desk",
          appointment_id: visitCtx.appointmentId,
          network_doctor_id: requestedScope === "clinic_desk" ? null : visitCtx.networkDoctorId,
          chat_scope: requestedScope,
          free_window_expires_at: visitCtx.freeWindowExpiresAt,
          emergency_post_window_count: !visitCtx.isWithinFreeWindow && requestedScope === "emergency" ? 1 : 0,
          last_message_at: new Date().toISOString(),
        })
        .select("id, emergency_post_window_count")
        .single();

      if (convErr || !newConv) {
        console.error("[PATIENT_CHAT_POST] Conversation creation error:", convErr);
        return NextResponse.json({ error: "Could not initialize clinical chat." }, { status: 500 });
      }
      conversation = newConv;
    } else {
      await admin
        .from("conversations")
        .update({
          ai_paused: requestedScope !== "clinic_desk",
          appointment_id: visitCtx.appointmentId ?? undefined,
          network_doctor_id: requestedScope === "clinic_desk" ? null : visitCtx.networkDoctorId,
          chat_scope: requestedScope,
          free_window_expires_at: visitCtx.freeWindowExpiresAt ?? undefined,
          emergency_post_window_count:
            !visitCtx.isWithinFreeWindow && requestedScope === "emergency"
              ? postWindowEmergencyCount + 1
              : postWindowEmergencyCount,
          last_message_at: new Date().toISOString(),
        })
        .eq("id", conversation.id);
    }

    // 2. Format content according to messages_content_schema
    let messageType = "text";
    let messageContent: any = { text };

    if (attachmentUrl) {
      messageType = "file";
      messageContent = {
        kind: "file",
        url: attachmentUrl,
        text: text || "Clinical attachment",
        mime_type: attachmentType === "image" ? "image/jpeg" : "application/pdf",
      };
    }

    const now = new Date().toISOString();
    const { data: newMsg, error: msgErr } = await admin
      .from("messages")
      .insert({
        organization_id: session.organizationId,
        conversation_id: conversation.id,
        direction: "incoming", // Patient is sending
        type: messageType,
        content: messageContent,
        timestamp: now,
        status: "received",
      })
      .select("id, direction, type, content, timestamp, status")
      .single();

    if (msgErr) {
      console.error("[PATIENT_CHAT_POST] Message insert error:", msgErr);
      return NextResponse.json({ error: "Failed to record message in conversation thread." }, { status: 500 });
    }

    // 3. Targeted Notification Routing:
    // - doctor_direct / emergency -> notify ONLY the consulted doctor (DOC-ID user_id) when claimed
    // - clinic_desk (or unclaimed doctor) -> notify clinic human agents
    try {
      let recipientIds: string[] = [];
      let targetHref = `/app/conversations?phone=${phone}`;

      if (requestedScope !== "clinic_desk" && visitCtx.doctorUserId) {
        recipientIds = [visitCtx.doctorUserId];
        targetHref = "/app/my-chambers";
      } else {
        const { data: humanAgents } = await admin
          .from("agents")
          .select("user_id")
          .eq("organization_id", session.organizationId)
          .eq("ai", false);

        recipientIds = Array.from(
          new Set((humanAgents ?? []).map((a: any) => a.user_id).filter((id: unknown): id is string => typeof id === "string" && id.length > 0))
        );
      }

      if (recipientIds.length > 0) {
        const prefix = requestedScope === "emergency" ? "🚨 Emergency" : requestedScope === "clinic_desk" ? "🏥 Clinic Desk" : "💬 Doctor Chat";
        await admin.from("app_notifications").insert(
          recipientIds.map((recipientUserId) => ({
            organization_id: session.organizationId,
            recipient_user_id: recipientUserId,
            notification_type: "urgent_clinical_chat",
            priority: requestedScope === "clinic_desk" ? "normal" : "high",
            title: `${prefix}: ${session.patient.full_name}`,
            body: text || "Patient shared a clinical document / report.",
            href: targetHref,
            entity_type: "patient_urgent_message",
            entity_id: newMsg.id,
            escalation_level: requestedScope === "emergency" ? 2 : 1,
          }))
        );
      }

      // Create urgent patient care task
      await admin.from("patient_care_tasks").insert({
        organization_id: session.organizationId,
        title: `Urgent Clinical Reply: ${session.patient.full_name}`,
        task_type: "chat",
        priority: "high",
        status: "pending",
        due_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(), // 30 mins SLA
        notes: `Patient submitted urgent post-consultation query: "${text}". Please review and reply via WhatsApp Clinical Chat.`,
      });
    } catch (notifErr) {
      console.warn("[PATIENT_CHAT_POST] Non-blocking notification error:", notifErr);
    }

    return NextResponse.json({
      ok: true,
      message: {
        id: newMsg.id,
        direction: "incoming",
        text,
        attachmentUrl,
        attachmentType,
        timestamp: now,
        status: "delivered",
      },
    });
  } catch (err: any) {
    console.error("[PATIENT_CHAT_POST] Unexpected error:", err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
