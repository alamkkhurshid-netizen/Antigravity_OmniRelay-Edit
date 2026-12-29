import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmail } from "@/lib/email/client";
import { resolveEmailSender } from "@/lib/email/sender-config";
import { escapeHtml, renderPaymentReceiptEmail } from "@/lib/email/templates";
import type { EmailTemplateId } from "@/lib/email/types";
import { triggerSlotOpenedBackfill } from "@/lib/whatsapp/slot-backfill";

export interface StaffBookingEmailInput {
  organizationId: string;
  appointmentId: string;
  action: "confirmed" | "paid" | "cancelled" | "rescheduled";
  reason?: string;
}

/**
 * Dispatches real-time clinic & attending doctor booking notifications via Resend (`bookings@synthycon.com`)
 * with idempotent deduplication stored in `appointment_events`.
 */
export async function notifyStaffAndDoctorBookingEmail(
  admin: SupabaseClient,
  input: StaffBookingEmailInput
): Promise<{ sent: boolean; recipients: string[]; simulated?: boolean; skippedReason?: string }> {
  const dedupEventType = `staff_booking_email_${input.action}`;

  try {
    // Only deduplicate initial confirmation / paid notifications so repeated reschedules still notify
    if (input.action === "confirmed" || input.action === "paid") {
      const { data: existing } = await admin
        .from("appointment_events")
        .select("id")
        .eq("appointment_id", input.appointmentId)
        .eq("event_type", dedupEventType)
        .limit(1)
        .maybeSingle();

      if (existing?.id) {
        return { sent: false, recipients: [], skippedReason: "already_dispatched" };
      }
    }

    const { data: appt } = await admin
      .from("appointments")
      .select(`
        id, organization_id, customer_name, customer_phone, customer_email, patient_age,
        starts_at, ends_at, status, payment_status, source, notes, metadata,
        resource_id, location_id, service_id,
        resource:booking_resources(id, name, timezone),
        location:business_locations(id, name, location_type, parent_branch_id, address, email),
        service:organization_services(name, price_paise),
        organization:organizations(id, name, extra)
      `)
      .eq("id", input.appointmentId)
      .eq("organization_id", input.organizationId)
      .maybeSingle();

    if (!appt) {
      return { sent: false, recipients: [], skippedReason: "appointment_not_found" };
    }

    const locObj = Array.isArray(appt.location) ? appt.location[0] : appt.location;
    const resObj = Array.isArray(appt.resource) ? appt.resource[0] : appt.resource;
    const svcObj = Array.isArray(appt.service) ? appt.service[0] : appt.service;
    const orgObj = Array.isArray(appt.organization) ? appt.organization[0] : appt.organization;

    const [{ data: profile }, { data: docProfile }, { data: refRow }, { data: ownerAgent }, branchRowRes] = await Promise.all([
      admin
        .from("onboarding_profiles")
        .select("business_name, email, primary_phone")
        .eq("organization_id", input.organizationId)
        .maybeSingle(),
      appt.resource_id
        ? admin
            .from("provider_profiles")
            .select("contact_email, contact_phone, specialization")
            .eq("resource_id", appt.resource_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      admin
        .schema("private")
        .from("customer_booking_access")
        .select("booking_reference")
        .eq("appointment_id", input.appointmentId)
        .limit(1)
        .maybeSingle(),
      admin
        .from("agents")
        .select("user_id, extra")
        .eq("organization_id", input.organizationId)
        .eq("ai", false)
        .order("created_at", { ascending: true })
        .limit(5),
      locObj?.parent_branch_id
        ? admin
            .from("business_locations")
            .select("name, address, email")
            .eq("id", locObj.parent_branch_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const recipientSet = new Set<string>();
    const addRecipient = (raw?: string | null) => {
      const clean = String(raw ?? "").trim().toLowerCase();
      if (clean && clean.includes("@")) recipientSet.add(clean);
    };

    addRecipient(docProfile?.contact_email);
    addRecipient(locObj?.email);
    addRecipient(branchRowRes?.data?.email);
    addRecipient(profile?.email);

    // Fallback to workspace owner email if clinic profile email wasn't set
    if (recipientSet.size === 0 && Array.isArray(ownerAgent)) {
      const firstUserId = ownerAgent.find((a) => a.user_id)?.user_id;
      if (firstUserId) {
        const { data: userRes } = await admin.auth.admin.getUserById(String(firstUserId)).catch(() => ({ data: { user: null } }));
        addRecipient(userRes?.user?.email);
      }
    }

    const recipients = Array.from(recipientSet);
    if (recipients.length === 0) {
      return { sent: false, recipients: [], skippedReason: "no_recipient_email" };
    }

    const clinicName = profile?.business_name || orgObj?.name || "Clinic";
    const doctorName = String(resObj?.name || "Clinic Doctor").replace(/^dr\.?\s*/i, "Dr. ");
    const branchName = branchRowRes?.data?.name || (locObj?.location_type !== "chamber" ? locObj?.name : null) || clinicName;
    const tz = String(resObj?.timezone || "Asia/Kolkata");
    const slotStr = new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: tz,
    }).format(new Date(appt.starts_at));

    const refCode =
      refRow?.booking_reference || `OMNI-${String(appt.id).replace(/-/g, "").slice(0, 8).toUpperCase()}`;
    const feePaise = Number(svcObj?.price_paise ?? 0);
    const feeRs = feePaise > 0 ? Math.round(feePaise / 100) : 0;
    const paymentLabel =
      String(appt.payment_status) === "paid" || input.action === "paid"
        ? `Paid Online${feeRs > 0 ? ` (${feeRs}/-)` : ""}`
        : String(appt.payment_status) === "deposit_paid"
          ? `Deposit Paid Online (Balance at clinic)`
          : `${feeRs > 0 ? `${feeRs}/- · ` : ""}Pay at Clinic`;

    const actionVerb: Record<StaffBookingEmailInput["action"], string> = {
      confirmed: "New Appointment Confirmed",
      paid: "Online Payment Received & Appointment Confirmed",
      rescheduled: "Appointment Rescheduled",
      cancelled: "Appointment Cancelled",
    };

    const subject = `[${clinicName}] ${actionVerb[input.action]}: ${appt.customer_name} · ${doctorName} (${refCode})`;
    const ageLabel = appt.patient_age ? ` (${appt.patient_age} yrs)` : "";
    const phoneLabel = appt.customer_phone || "Not shared";

    const html = `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <table role="presentation" width="580" cellspacing="0" cellpadding="0" style="max-width:580px;width:100%;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
    <tr>
      <td style="background:#199A8E;padding:18px 24px;color:#ffffff;">
        <div style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">${escapeHtml(clinicName)}</div>
        <h1 style="margin:4px 0 0;font-size:18px;font-weight:700;">${escapeHtml(actionVerb[input.action])}</h1>
      </td>
    </tr>
    <tr>
      <td style="padding:20px 24px;font-size:14px;line-height:1.55;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="7" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;font-size:14px;">
          <tr><td style="color:#64748b;width:36%;">Patient</td><td><strong>${escapeHtml(appt.customer_name)}${escapeHtml(ageLabel)}</strong> (${escapeHtml(phoneLabel)})</td></tr>
          <tr><td style="color:#64748b;">Doctor</td><td><strong>${escapeHtml(doctorName)}</strong></td></tr>
          <tr><td style="color:#64748b;">Slot</td><td><strong>${escapeHtml(slotStr)}</strong></td></tr>
          <tr><td style="color:#64748b;">Branch</td><td>${escapeHtml(branchName)}</td></tr>
          <tr><td style="color:#64748b;">Payment</td><td><strong>${escapeHtml(paymentLabel)}</strong></td></tr>
          <tr><td style="color:#64748b;">Booking Ref</td><td><code>${escapeHtml(refCode)}</code></td></tr>
          ${input.reason ? `<tr><td style="color:#64748b;">Note</td><td>${escapeHtml(input.reason)}</td></tr>` : ""}
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:14px 24px;background:#f1f5f9;font-size:12px;color:#64748b;">
        Automated dispatch via Synthycon Bookings (${escapeHtml(appt.source || "whatsapp")}).
      </td>
    </tr>
  </table>
</body>
</html>`;

    const text = `${clinicName} — ${actionVerb[input.action]}\nPatient: ${appt.customer_name}${ageLabel} (${phoneLabel})\nDoctor: ${doctorName}\nSlot: ${slotStr}\nBranch: ${branchName}\nPayment: ${paymentLabel}\nRef: ${refCode}`;

    const sender = resolveEmailSender({
      orgName: clinicName,
      orgExtra: (orgObj?.extra as Record<string, unknown> | null) ?? null,
      fallbackReplyTo: profile?.email,
      platformFromEmail: process.env.BOOKING_FROM_EMAIL || process.env.NOTIFICATION_FROM_EMAIL || "Synthycon Bookings <bookings@synthycon.com>",
    });

    const templateIdMap: Record<StaffBookingEmailInput["action"], EmailTemplateId> = {
      confirmed: "booking_confirmation",
      paid: "payment_receipt",
      rescheduled: "booking_rescheduled",
      cancelled: "booking_cancelled",
    };

    const result = await sendEmail({
      to: recipients,
      from: sender.from,
      replyTo: sender.replyTo,
      subject,
      html,
      text,
      vertical: "healthcare",
      templateId: templateIdMap[input.action],
      organizationId: input.organizationId,
    });

    if (result.success) {
      try {
        await admin.from("appointment_events").insert({
          organization_id: input.organizationId,
          appointment_id: input.appointmentId,
          event_type: dedupEventType,
          actor_type: "system",
          details: { recipients, simulated: Boolean(result.simulated), message_id: result.messageId || null },
        });
      } catch {
        // Non-blocking audit log
      }
    }

    if (input.action === "cancelled") {
      await triggerSlotOpenedBackfill(admin, {
        organizationId: input.organizationId,
        appointmentId: input.appointmentId,
      }).catch(() => null);
    }

    return { sent: result.success, recipients, simulated: result.simulated };
  } catch (err) {
    console.warn("[Booking Email Notification] Failed cleanly:", err);
    return { sent: false, recipients: [], skippedReason: "unexpected_error" };
  }
}

/**
 * Alerts clinic owner/admin inside CRM bell + emails patient receipt on verified online Cashfree PG capture.
 */
export async function recordOnlineBookingPaymentAlerts(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    appointmentId: string;
    paymentId: string;
    orderId: string;
    amountPaise: number;
    bookingReference: string;
    patientName: string;
    doctorName: string;
  }
) {
  try {
    const [{ data: appt }, { data: org }, { data: profile }, { data: admins }] = await Promise.all([
      admin
        .from("appointments")
        .select("customer_email, customer_phone, location_id, starts_at, location:business_locations(name, email, parent_branch_id)")
        .eq("id", params.appointmentId)
        .maybeSingle(),
      admin.from("organizations").select("name, extra").eq("id", params.organizationId).maybeSingle(),
      admin.from("onboarding_profiles").select("business_name, email").eq("organization_id", params.organizationId).maybeSingle(),
      admin.from("agents").select("user_id, extra").eq("organization_id", params.organizationId).eq("ai", false).not("user_id", "is", null),
    ]);

    const orgName = profile?.business_name || org?.name || "Clinic";
    const paymentFrom =
      process.env.PAYMENT_FROM_EMAIL ||
      process.env.NOTIFICATION_FROM_EMAIL ||
      `Synthycon Payments <payments@synthycon.com>`;
    const sender = resolveEmailSender({
      orgName,
      orgExtra: (org?.extra as Record<string, unknown> | null) ?? null,
      fallbackReplyTo: profile?.email,
      platformFromEmail: paymentFrom,
    });

    const rs = Math.max(0, Math.round(params.amountPaise / 100));
    const userIds = (admins ?? [])
      .filter((a) => ["owner", "admin"].includes(String((a.extra as Record<string, unknown> | null)?.role ?? "member").toLowerCase()))
      .map((a) => a.user_id)
      .filter(Boolean);

    if (userIds.length > 0) {
      await admin.from("app_notifications").insert(
        userIds.map((uid) => ({
          organization_id: params.organizationId,
          recipient_user_id: uid,
          notification_type: "system",
          title: `₹${rs} Online Booking Payment Received`,
          body: `${params.patientName} paid online for ${params.doctorName} (${params.bookingReference}).`,
          href: "/app/appointments",
          entity_type: "appointment",
          entity_id: params.appointmentId,
          priority: "normal",
        }))
      );
    }

    // 1. Send Patient Payment Receipt from payments@synthycon.com (if patient email known)
    if (appt?.customer_email && String(appt.customer_email).includes("@")) {
      const receipt = renderPaymentReceiptEmail({
        vertical: "healthcare",
        orgName,
        customerName: params.patientName,
        amountInr: params.amountPaise / 100,
        paymentId: params.paymentId,
        orderId: params.orderId,
        bookingReference: params.bookingReference,
        description: `OPD Consultation — ${params.doctorName}`,
        paidAtLabel: new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date()),
      });
      await sendEmail({
        to: String(appt.customer_email),
        from: sender.from,
        replyTo: sender.replyTo,
        subject: receipt.subject,
        html: receipt.html,
        text: receipt.text,
        vertical: "healthcare",
        templateId: "payment_receipt",
        organizationId: params.organizationId,
      });
    }

    // 2. Send Clinic / Finance Payment Received Email from payments@synthycon.com (deduplicated)
    const { data: existingPayMail } = await admin
      .from("appointment_events")
      .select("id")
      .eq("appointment_id", params.appointmentId)
      .eq("event_type", "staff_payment_email_received")
      .limit(1)
      .maybeSingle();

    if (!existingPayMail?.id) {
      const financeRecipients = new Set<string>();
      const addFinance = (e?: string | null) => {
        const clean = String(e ?? "").trim().toLowerCase();
        if (clean && clean.includes("@")) financeRecipients.add(clean);
      };
      addFinance(profile?.email);
      const apptLoc = Array.isArray(appt?.location) ? appt?.location[0] : appt?.location;
      addFinance(apptLoc?.email);
      if (apptLoc?.parent_branch_id) {
        const { data: parentBr } = await admin
          .from("business_locations")
          .select("email, name")
          .eq("id", apptLoc.parent_branch_id)
          .maybeSingle();
        addFinance(parentBr?.email);
      }
      if (financeRecipients.size === 0 && userIds[0]) {
        const { data: ownerUser } = await admin.auth.admin.getUserById(String(userIds[0])).catch(() => ({ data: { user: null } }));
        addFinance(ownerUser?.user?.email);
      }

      if (financeRecipients.size > 0) {
        const paidAt = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date());
        const payReceiptForClinic = renderPaymentReceiptEmail({
          vertical: "healthcare",
          orgName,
          customerName: `${params.patientName}${appt?.customer_phone ? ` (${appt.customer_phone})` : ""}`,
          amountInr: params.amountPaise / 100,
          paymentId: params.paymentId,
          orderId: params.orderId,
          bookingReference: params.bookingReference,
          description: `Patient Online Payment Received — ${params.doctorName}`,
          paidAtLabel: paidAt,
        });
        const clinicSend = await sendEmail({
          to: Array.from(financeRecipients),
          from: paymentFrom,
          replyTo: sender.replyTo,
          subject: `[${orgName}] Payment Received: INR ${rs} — ${params.patientName} (${params.bookingReference})`,
          html: payReceiptForClinic.html,
          text: payReceiptForClinic.text,
          vertical: "healthcare",
          templateId: "payment_receipt",
          organizationId: params.organizationId,
        });
        if (clinicSend.success) {
          try {
            await admin.from("appointment_events").insert({
              organization_id: params.organizationId,
              appointment_id: params.appointmentId,
              event_type: "staff_payment_email_received",
              actor_type: "system",
              details: { recipients: Array.from(financeRecipients), payment_id: params.paymentId, simulated: Boolean(clinicSend.simulated) },
            });
          } catch {
            // Non-blocking audit log
          }
        }
      }
    }
  } catch (err) {
    console.warn("[Online Booking Payment Alert] Non-blocking error:", err);
  }
}
