import { NextResponse } from "next/server";
import crypto from "crypto";
import { escapeHtml, sendEmail } from "@/lib/email";
import { NO_STORE_HEADERS } from "@/lib/patient/security";
import { normalizeSandboxPhone } from "@/lib/sandbox/demo-engine";
import { timingSafeTokenEqual } from "@/lib/voice/security";

export const dynamic = "force-dynamic";

function verifyHmacRequest(request: Request, orgId: string, idempKey: string): boolean {
  const secret = (
    process.env.WHATSAPP_APP_SECRET ||
    process.env.META_APP_SECRET ||
    process.env.CRON_SECRET ||
    ""
  ).trim();
  if (!secret) return false;

  const ts = request.headers.get("x-omnirelay-notify-ts") ?? "";
  const sig = request.headers.get("x-omnirelay-notify-sig") ?? "";
  if (!/^\d{10}$/.test(ts) || !/^[a-f0-9]{64}$/i.test(sig)) return false;

  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(ts));
  if (age > 300) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${ts}.${orgId}.${idempKey}`)
    .digest("hex");
  return timingSafeTokenEqual(sig.toLowerCase(), expected);
}

async function createZoomMeetingIfConfigured(params: {
  topic: string;
  agenda: string;
}): Promise<{ joinUrl: string; meetingId: string; passcode: string } | null> {
  const accountId = (process.env.ZOOM_ACCOUNT_ID || "").trim();
  const clientId = (process.env.ZOOM_CLIENT_ID || "").trim();
  const clientSecret = (process.env.ZOOM_CLIENT_SECRET || "").trim();
  if (!accountId || !clientId || !clientSecret) return null;

  const hostEmail = (process.env.ZOOM_DEFAULT_HOST_EMAIL || "connect@synthycon.com").trim();
  try {
    const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const tokenRes = await fetch(
      `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(accountId)}`,
      { method: "POST", headers: { Authorization: `Basic ${basic}` } }
    );
    const tokenJson = (await tokenRes.json().catch(() => ({}))) as { access_token?: string };
    if (!tokenRes.ok || !tokenJson.access_token) return null;

    const startUtc = new Date(Date.now() + 24 * 3600_000).toISOString().replace(/\.\d{3}Z$/, "Z");
    const meetRes = await fetch(
      `https://api.zoom.us/v2/users/${encodeURIComponent(hostEmail)}/meetings`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          topic: params.topic,
          type: 2,
          start_time: startUtc,
          duration: 30,
          timezone: "Asia/Kolkata",
          agenda: params.agenda,
          settings: {
            host_video: true,
            participant_video: true,
            join_before_host: false,
            waiting_room: true,
            auto_recording: "none",
          },
        }),
      }
    );
    const meetJson = (await meetRes.json().catch(() => ({}))) as {
      id?: number | string;
      join_url?: string;
      password?: string;
    };
    if (!meetRes.ok || !meetJson.join_url) return null;
    return {
      joinUrl: meetJson.join_url,
      meetingId: String(meetJson.id || ""),
      passcode: String(meetJson.password || ""),
    };
  } catch {
    return null;
  }
}

async function sendProspectWhatsAppConfirmation(params: {
  metaTo: string;
  prospectName: string;
  preferredDateOrDay: string;
  preferredTime: string;
  bookingRef: string;
  zoomJoinUrl: string | null;
}): Promise<boolean> {
  const phoneId = process.env.WHATSAPP_PHONE_ID;
  const waToken = process.env.WHATSAPP_SYSTEM_TOKEN;
  if (!phoneId || !waToken) return false;

  const textBody = params.zoomJoinUrl
    ? `Hi ${params.prospectName}! Your Synthycon Zoom walkthrough (${params.bookingRef}) is confirmed for ${params.preferredDateOrDay} at ${params.preferredTime} IST.\n\nJoin Zoom: ${params.zoomJoinUrl}\n\nOur solutions team (connect@synthycon.com) looks forward to speaking with you!`
    : `Hi ${params.prospectName}! Your Synthycon Zoom walkthrough request (${params.bookingRef}) for ${params.preferredDateOrDay} at ${params.preferredTime} IST is confirmed.\n\nOur solutions team (connect@synthycon.com) will drop your Zoom link here shortly before the call.`;

  try {
    const res = await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${waToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: params.metaTo,
        type: "text",
        text: { body: textBody },
      }),
    });
    const json = (await res.json().catch(() => ({}))) as { messages?: Array<{ id?: string }> };
    return Boolean(res.ok && json.messages?.[0]?.id);
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as {
    organizationId?: string;
    idempotencyKey?: string;
    callSid?: string;
    preferredDateOrDay?: string;
    preferredTime?: string;
    prospectName?: string;
    prospectPhone?: string;
    companyName?: string;
    focusTopic?: string;
    escalatedQuestion?: string;
  };

  const orgId = String(body.organizationId ?? "synthycon_sandbox").trim();
  const idempKey = String(body.idempotencyKey ?? "").trim();
  if (!idempKey || !verifyHmacRequest(request, orgId, idempKey)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const preferredDateOrDay = String(body.preferredDateOrDay ?? "").trim();
  const preferredTime = String(body.preferredTime ?? "").trim();
  if (!preferredDateOrDay || !preferredTime) {
    return NextResponse.json(
      { error: "preferredDateOrDay and preferredTime are required." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const prospectName = String(body.prospectName ?? "Guest").trim() || "Guest";
  const companyName = String(body.companyName ?? "Clinic").trim() || "Clinic";
  const focusTopic = String(body.focusTopic ?? "").trim();
  const escalatedQuestion = String(body.escalatedQuestion ?? "").trim();
  const bookingRef = `ZM-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;

  const phoneInfo = normalizeSandboxPhone(String(body.prospectPhone ?? ""), "+91");
  const zoomMeeting = await createZoomMeetingIfConfigured({
    topic: `Synthycon Walkthrough — ${prospectName} (${companyName})`,
    agenda: `Ref: ${bookingRef} | Slot: ${preferredDateOrDay} ${preferredTime} IST`,
  });

  const whatsappSent = phoneInfo
    ? await sendProspectWhatsAppConfirmation({
        metaTo: phoneInfo.metaTo,
        prospectName,
        preferredDateOrDay,
        preferredTime,
        bookingRef,
        zoomJoinUrl: zoomMeeting?.joinUrl ?? null,
      })
    : false;

  const teamEmail = process.env.FOUNDER_NOTIFICATION_EMAIL || "connect@synthycon.com";
  await sendEmail({
    to: [teamEmail],
    subject: `[Voice AI Zoom Booked ${bookingRef}] ${prospectName} (${companyName}) — ${preferredDateOrDay} ${preferredTime}`,
    templateId: "support_ticket",
    html: `
      <div style="font-family: sans-serif; max-width: 600px; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="margin: 0 0 12px;">Live Voice AI Booked a Zoom Walkthrough (${escapeHtml(bookingRef)})</h2>
        <p><strong>Prospect:</strong> ${escapeHtml(prospectName)} (${escapeHtml(companyName)})</p>
        <p><strong>Phone / WhatsApp:</strong> ${escapeHtml(phoneInfo?.e164 || body.prospectPhone || "Unknown")}</p>
        <p><strong>Requested Slot (IST):</strong> ${escapeHtml(preferredDateOrDay)} · ${escapeHtml(preferredTime)}</p>
        <p><strong>Focus Topic:</strong> ${escapeHtml(focusTopic || "General Synthycon Demo")}</p>
        ${escalatedQuestion ? `<p><strong>Escalated Question:</strong> ${escapeHtml(escalatedQuestion)}</p>` : ""}
        <p><strong>Zoom Link:</strong> ${zoomMeeting ? escapeHtml(zoomMeeting.joinUrl) : "Pending manual Zoom link (send on WhatsApp)"}</p>
        <p><strong>WhatsApp Delivered:</strong> ${whatsappSent ? "Yes" : "No"}</p>
      </div>
    `,
  }).catch((err) => console.warn("[SalesBookDemo] Email notification failed:", err));

  return NextResponse.json(
    {
      ok: true,
      bookingRef,
      whatsappSent,
      zoomJoinUrl: zoomMeeting?.joinUrl ?? null,
    },
    { status: 202, headers: NO_STORE_HEADERS }
  );
}
