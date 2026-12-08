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

    // Resolve or find conversation
    const { data: conversation } = await admin
      .from("conversations")
      .select("id")
      .eq("organization_id", session.organizationId)
      .or(phoneFilter)
      .order("last_message_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (!conversation) {
      return NextResponse.json({
        messages: [
          {
            id: "welcome_msg",
            direction: "outgoing",
            text: `Hello ${session.patient.full_name}, this is the verified clinical care channel for ${session.businessName}. You can send urgent follow-up queries or share symptoms directly with Dr. ${session.primaryDoctor} here.`,
            timestamp: new Date().toISOString(),
            status: "delivered",
          },
        ],
        primaryDoctor: session.primaryDoctor,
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

      if (typeof m.content === "string") {
        text = m.content;
      } else if (m.content && typeof m.content === "object") {
        text = m.content.text || m.content.caption || m.content.body || "";
        attachmentUrl = m.content.url || m.content.file_url || null;
        attachmentType = m.content.mime_type?.startsWith("image/") ? "image" : m.content.mime_type ? "document" : null;
      }

      return {
        id: m.id,
        direction: m.direction, // 'incoming' = from patient, 'outgoing' = from doctor/clinic
        text,
        attachmentUrl,
        attachmentType,
        timestamp: m.timestamp,
        status: m.status || "delivered",
      };
    });

    return NextResponse.json({
      messages,
      primaryDoctor: session.primaryDoctor,
      businessName: session.businessName,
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

    if (!text && !attachmentUrl) {
      return NextResponse.json({ error: "Please type a message or attach a file." }, { status: 400 });
    }

    const { canonical: phone, filter: phoneFilter } = normalizePhoneVariants(session.patient.phone);
    if (!phone) {
      return NextResponse.json({ error: "Patient phone number is not available for chat routing." }, { status: 400 });
    }

    // 1. Find or create active conversation
    let { data: conversation } = await admin
      .from("conversations")
      .select("id")
      .eq("organization_id", session.organizationId)
      .or(phoneFilter)
      .order("last_message_at", { ascending: false })
      .limit(1)
      .maybeSingle();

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
          ai_paused: true, // Urgent clinical query pauses AI bot to ensure human doctor takeover
          last_message_at: new Date().toISOString(),
        })
        .select("id")
        .single();

      if (convErr || !newConv) {
        console.error("[PATIENT_CHAT_POST] Conversation creation error:", convErr);
        return NextResponse.json({ error: "Could not initialize clinical chat." }, { status: 500 });
      }
      conversation = newConv;
    } else {
      // Pause AI to ensure doctor receives the follow-up
      await admin
        .from("conversations")
        .update({
          ai_paused: true,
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

    // 3. High-Priority Floating Notification for Clinic Staff / Doctors
    try {
      const { data: humanAgents } = await admin
        .from("agents")
        .select("user_id")
        .eq("organization_id", session.organizationId)
        .eq("ai", false);

      const recipientIds = Array.from(
        new Set((humanAgents ?? []).map((a: any) => a.user_id).filter((id: unknown): id is string => typeof id === "string" && id.length > 0))
      );

      if (recipientIds.length > 0) {
        await admin.from("app_notifications").insert(
          recipientIds.map((recipientUserId) => ({
            organization_id: session.organizationId,
            recipient_user_id: recipientUserId,
            notification_type: "urgent_clinical_chat",
            priority: "high",
            title: `🚨 Urgent Query: ${session.patient.full_name}`,
            body: text || "Patient shared an urgent clinical document / report.",
            href: `/app/conversations?phone=${phone}`,
            entity_type: "patient_urgent_message",
            entity_id: newMsg.id,
            escalation_level: 2,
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
