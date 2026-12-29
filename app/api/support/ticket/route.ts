import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { escapeHtml, sendEmail } from "@/lib/email";

export async function POST(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Sign in required to submit a support ticket." }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const message = String(body.message ?? "").trim();
    const subject = String(body.subject ?? "Synthycon Product Support Request").trim();
    const email = String(body.email ?? user?.email ?? "").trim();
    const name = String(body.name ?? "").trim();
    const phone = String(body.phone ?? "").trim();
    const pathname = String(body.pathname ?? "/app");
    const priority = ["normal", "high", "urgent"].includes(body.priority) ? body.priority : "normal";
    const chatContext = Array.isArray(body.chatHistory) ? body.chatHistory.slice(-8) : null;

    if (!message || message.length < 5) {
      return NextResponse.json({ error: "Please enter a detailed message (minimum 5 characters)." }, { status: 400 });
    }
    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "A valid email address is required so our team can reply." }, { status: 400 });
    }

    const ticketNumber = `TKT-${Math.floor(100000 + Math.random() * 900000)}`;
    const admin = createAdminClient();

    const { data: ticket, error } = await admin
      .from("support_tickets")
      .insert({
        ticket_number: ticketNumber,
        organization_id: organization?.id ?? null,
        user_id: user?.id ?? null,
        user_email: email,
        user_name: name || null,
        user_phone: phone || null,
        subject: subject.slice(0, 160),
        message,
        pathname,
        chat_context: chatContext,
        priority,
        status: "open",
      })
      .select("id, ticket_number, created_at")
      .single();

    if (error) {
      console.error("[Support Ticket Error]", error);
      return NextResponse.json({ error: "Failed to create support ticket. Please try again." }, { status: 500 });
    }

    // Optional: Log an operational event for auditing
    if (organization?.id) {
      try {
        await admin.from("operational_events").insert({
          organization_id: organization.id,
          event_type: "support_ticket_created",
          severity: priority === "urgent" ? "warning" : "info",
          description: `Support ticket ${ticketNumber} raised: ${subject}`,
          metadata: { ticket_id: ticket.id, ticket_number: ticketNumber, user_email: email, pathname },
        });
      } catch {
        // non-blocking
      }
    }

    // Dispatch email notification to support@synthycon.com + founder inbox
    const supportInbox = process.env.FOUNDER_ALERT_EMAIL || "connect@synthycon.com";
    const recipients = Array.from(new Set(["support@synthycon.com", supportInbox]));
    await sendEmail({
      to: recipients,
      replyTo: email || undefined,
      subject: `[Synthycon Support ${ticketNumber}] ${subject} (${priority.toUpperCase()})`,
      templateId: "support_ticket",
      organizationId: organization?.id,
      html: `
        <div style="font-family: sans-serif; max-width: 600px; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
          <h2 style="color: #0d9488; margin-top: 0;">New Support Ticket: ${escapeHtml(ticketNumber)}</h2>
          <p><strong>Priority:</strong> <span style="text-transform: uppercase; color: ${priority === "urgent" ? "#e11d48" : "#0f172a"};">${escapeHtml(priority)}</span></p>
          <p><strong>Clinic / Org:</strong> ${escapeHtml(organization?.name || "Synthycon Workspace")}</p>
          <p><strong>User:</strong> ${escapeHtml(name || "Staff Member")} (${escapeHtml(email)}${phone ? `, ${escapeHtml(phone)}` : ""})</p>
          <p><strong>Page URL:</strong> ${escapeHtml(pathname)}</p>
          <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
          <h3 style="margin-bottom: 8px;">Subject: ${escapeHtml(subject)}</h3>
          <div style="background-color: #f8fafc; padding: 12px; border-radius: 6px; white-space: pre-wrap; font-size: 14px; color: #334155;">${escapeHtml(message)}</div>
        </div>
      `,
    });

    // Send instant WhatsApp alert to founder/onboarding desk (+91 93304 83304)
    const waToken = (process.env.META_SYSTEM_USER_ACCESS_TOKEN || process.env.WHATSAPP_SYSTEM_TOKEN || "").trim();
    const waPhoneId = (process.env.SYNTHYCON_WABA_PHONE_NUMBER_ID || process.env.META_WA_PHONE_NUMBER_ID || "").trim();
    if (waToken && waPhoneId) {
      const founderWa = (process.env.FOUNDER_ALERT_WHATSAPP || "919330483304").replace(/\D/g, "");
      await fetch(`https://graph.facebook.com/v21.0/${waPhoneId}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${waToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: founderWa,
          type: "text",
          text: {
            body: `🚨 *${ticketNumber}* (${pathname})\nClinic: ${organization?.name || "New Clinic"}\nUser: ${name || email} ${phone ? `(${phone})` : ""}\nIssue: ${message.slice(0, 350)}`,
          },
        }),
      }).catch(() => null);
    }

    return NextResponse.json({
      success: true,
      ticketNumber,
      message: `Support ticket ${ticketNumber} created successfully. Our engineering and support team has been notified and will reply to ${email}.`,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : "Internal server error";
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
