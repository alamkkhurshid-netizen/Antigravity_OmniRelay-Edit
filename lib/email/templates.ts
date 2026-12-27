import { getVerticalEmailCopy } from "./vertical-branding.ts";
import type { EmailVertical } from "./types.ts";

export function escapeHtml(value: string | number | null | undefined): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapLayout(params: {
  orgName: string;
  title: string;
  accentColor: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  const { orgName, title, accentColor, bodyHtml, footerNote } = params;
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:${escapeHtml(accentColor)};padding:20px 24px;color:#ffffff;">
              <div style="font-size:12px;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">${escapeHtml(orgName)}</div>
              <h1 style="margin:6px 0 0;font-size:20px;font-weight:600;">${escapeHtml(title)}</h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px;font-size:15px;line-height:1.6;color:#1e293b;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 24px;background:#f1f5f9;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
              ${footerNote ? `<p style="margin:0 0 6px;">${escapeHtml(footerNote)}</p>` : ""}
              <p style="margin:0;">Sent securely by ${escapeHtml(orgName)} via Synthycon</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export interface BookingEmailParams {
  vertical?: EmailVertical;
  orgName: string;
  customerName?: string;
  providerName?: string;
  serviceName?: string;
  dateTimeLabel: string;
  bookingReference?: string;
  manageUrl?: string;
  venueAddress?: string;
  hasIcsAttachment?: boolean;
}

export function renderBookingConfirmationEmail(p: BookingEmailParams): { subject: string; html: string; text: string } {
  const copy = getVerticalEmailCopy(p.vertical);
  const customer = escapeHtml(p.customerName || "Guest");
  const provider = escapeHtml(p.providerName || "Our Team");
  const service = escapeHtml(p.serviceName || copy.bookingLabel);
  const subject = `Confirmed: ${copy.bookingLabel} with ${p.providerName || p.orgName}`;

  const bodyHtml = `
    <p style="margin-top:0;">Dear ${customer},</p>
    <p>Your <strong>${service}</strong> ${copy.bookingLabel.toLowerCase()} is confirmed.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin:16px 0;font-size:14px;">
      <tr><td style="color:#64748b;width:38%;">${escapeHtml(copy.providerLabel)}</td><td><strong>${provider}</strong></td></tr>
      <tr><td style="color:#64748b;">Date &amp; Time</td><td><strong>${escapeHtml(p.dateTimeLabel)}</strong></td></tr>
      <tr><td style="color:#64748b;">${escapeHtml(copy.venueLabel)}</td><td><strong>${escapeHtml(p.orgName)}</strong>${p.venueAddress ? `<br/><span style="color:#475569;font-size:13px;">${escapeHtml(p.venueAddress)}</span>` : ""}</td></tr>
      ${p.bookingReference ? `<tr><td style="color:#64748b;">Reference ID</td><td><strong>${escapeHtml(p.bookingReference)}</strong></td></tr>` : ""}
    </table>
    ${p.hasIcsAttachment ? `<p style="font-size:13px;color:#475569;">A calendar invitation (<code>invite.ics</code>) is attached so you can add this to Google, Apple, or Outlook Calendar.</p>` : ""}
    ${p.manageUrl ? `<p style="margin-top:20px;"><a href="${escapeHtml(p.manageUrl)}" style="display:inline-block;background:${escapeHtml(copy.accentColor)};color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600;font-size:14px;">Manage ${escapeHtml(copy.bookingLabel)}</a></p>` : ""}
  `;

  return {
    subject,
    html: wrapLayout({ orgName: p.orgName, title: `${copy.bookingLabel} Confirmed`, accentColor: copy.accentColor, bodyHtml, footerNote: copy.defaultFooterNote }),
    text: `Dear ${p.customerName || "Guest"}, your ${p.serviceName || copy.bookingLabel} with ${p.providerName || p.orgName} at ${p.orgName} is confirmed for ${p.dateTimeLabel}.${p.bookingReference ? ` Reference: ${p.bookingReference}.` : ""}`,
  };
}

export function renderBookingReminderEmail(p: BookingEmailParams & { windowLabel?: string }): { subject: string; html: string; text: string } {
  const copy = getVerticalEmailCopy(p.vertical);
  const windowText = p.windowLabel || "Upcoming";
  const subject = `Reminder: ${copy.bookingLabel} with ${p.providerName || p.orgName} (${p.dateTimeLabel})`;

  const bodyHtml = `
    <p style="margin-top:0;">Dear ${escapeHtml(p.customerName || "Guest")},</p>
    <p>This is a friendly reminder for your upcoming <strong>${escapeHtml(p.serviceName || copy.bookingLabel)}</strong>.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin:16px 0;font-size:14px;">
      <tr><td style="color:#64748b;width:38%;">Timing</td><td><strong>${escapeHtml(windowText)} — ${escapeHtml(p.dateTimeLabel)}</strong></td></tr>
      <tr><td style="color:#64748b;">${escapeHtml(copy.providerLabel)}</td><td><strong>${escapeHtml(p.providerName || "Our Team")}</strong></td></tr>
      <tr><td style="color:#64748b;">${escapeHtml(copy.venueLabel)}</td><td><strong>${escapeHtml(p.orgName)}</strong></td></tr>
    </table>
    ${p.manageUrl ? `<p><a href="${escapeHtml(p.manageUrl)}" style="display:inline-block;background:${escapeHtml(copy.accentColor)};color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600;font-size:14px;">Reschedule or Cancel</a></p>` : ""}
  `;

  return {
    subject,
    html: wrapLayout({ orgName: p.orgName, title: `${copy.bookingLabel} Reminder`, accentColor: copy.accentColor, bodyHtml, footerNote: copy.defaultFooterNote }),
    text: `Reminder: Your ${copy.bookingLabel.toLowerCase()} with ${p.providerName || p.orgName} at ${p.orgName} is scheduled for ${p.dateTimeLabel}.`,
  };
}

export function renderBookingStatusEmail(p: BookingEmailParams & { action: "rescheduled" | "cancelled"; reason?: string }): { subject: string; html: string; text: string } {
  const copy = getVerticalEmailCopy(p.vertical);
  const isCancel = p.action === "cancelled";
  const label = isCancel ? "Cancelled" : "Rescheduled";
  const subject = `${label}: ${copy.bookingLabel} at ${p.orgName}`;

  const bodyHtml = `
    <p style="margin-top:0;">Dear ${escapeHtml(p.customerName || "Guest")},</p>
    <p>Your ${copy.bookingLabel.toLowerCase()} with <strong>${escapeHtml(p.providerName || p.orgName)}</strong> has been <strong>${label.toLowerCase()}</strong>.</p>
    <p><strong>${isCancel ? "Original Slot" : "New Date & Time"}:</strong> ${escapeHtml(p.dateTimeLabel)}</p>
    ${p.reason ? `<p><strong>Note:</strong> ${escapeHtml(p.reason)}</p>` : ""}
    ${p.manageUrl ? `<p><a href="${escapeHtml(p.manageUrl)}" style="display:inline-block;background:${escapeHtml(copy.accentColor)};color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600;font-size:14px;">Book / Manage ${escapeHtml(copy.bookingLabel)}</a></p>` : ""}
  `;

  return {
    subject,
    html: wrapLayout({ orgName: p.orgName, title: `${copy.bookingLabel} ${label}`, accentColor: isCancel ? "#dc2626" : copy.accentColor, bodyHtml, footerNote: copy.defaultFooterNote }),
    text: `Dear ${p.customerName || "Guest"}, your ${copy.bookingLabel.toLowerCase()} at ${p.orgName} (${p.dateTimeLabel}) has been ${label.toLowerCase()}.`,
  };
}

export interface PaymentReceiptEmailParams {
  vertical?: EmailVertical;
  orgName: string;
  customerName?: string;
  amountInr: number;
  paymentId: string;
  orderId?: string;
  bookingReference?: string;
  description?: string;
  paidAtLabel?: string;
  invoiceUrl?: string;
}

export function renderPaymentReceiptEmail(p: PaymentReceiptEmailParams): { subject: string; html: string; text: string } {
  const copy = getVerticalEmailCopy(p.vertical);
  const amt = `INR ${p.amountInr.toFixed(2)}`;
  const subject = `Payment Receipt (${amt}) — ${p.orgName}`;

  const bodyHtml = `
    <p style="margin-top:0;">Dear ${escapeHtml(p.customerName || "Customer")},</p>
    <p>We have received your payment of <strong>${escapeHtml(amt)}</strong>. Here are your verified payment details:</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="8" style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;margin:16px 0;font-size:14px;">
      <tr><td style="color:#64748b;width:40%;">Amount Paid</td><td><strong>${escapeHtml(amt)}</strong></td></tr>
      <tr><td style="color:#64748b;">Payment ID</td><td><code>${escapeHtml(p.paymentId)}</code></td></tr>
      ${p.orderId ? `<tr><td style="color:#64748b;">Order ID</td><td><code>${escapeHtml(p.orderId)}</code></td></tr>` : ""}
      ${p.bookingReference ? `<tr><td style="color:#64748b;">Booking Reference</td><td><strong>${escapeHtml(p.bookingReference)}</strong></td></tr>` : ""}
      ${p.description ? `<tr><td style="color:#64748b;">Description</td><td>${escapeHtml(p.description)}</td></tr>` : ""}
      ${p.paidAtLabel ? `<tr><td style="color:#64748b;">Date</td><td>${escapeHtml(p.paidAtLabel)}</td></tr>` : ""}
    </table>
    ${p.invoiceUrl ? `<p style="margin-top:16px;"><a href="${escapeHtml(p.invoiceUrl)}" style="display:inline-block;background:${escapeHtml(copy.accentColor)};color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:600;font-size:14px;">View &amp; Print Invoice / Receipt</a></p>` : ""}
  `;

  return {
    subject,
    html: wrapLayout({ orgName: p.orgName, title: "Payment Receipt", accentColor: copy.accentColor, bodyHtml, footerNote: "Please retain this receipt for your records." }),
    text: `Payment received: ${amt} for ${p.orgName}. Payment ID: ${p.paymentId}.${p.bookingReference ? ` Ref: ${p.bookingReference}.` : ""}${p.invoiceUrl ? ` Invoice: ${p.invoiceUrl}` : ""}`,
  };
}

export interface LowWalletAlertEmailParams {
  orgName: string;
  alertType: "warning" | "critical";
  balanceInr: number;
  billingUrl: string;
}

export function renderLowWalletAlertEmail(p: LowWalletAlertEmailParams): { subject: string; html: string; text: string } {
  const isCritical = p.alertType === "critical";
  const accent = isCritical ? "#dc2626" : "#d97706";
  const subject = `[${isCritical ? "CRITICAL" : "LOW BALANCE"}] Synthycon Wallet Balance: INR ${p.balanceInr.toFixed(2)}`;

  const bodyHtml = `
    <p style="margin-top:0;">Hello ${escapeHtml(p.orgName)} Team,</p>
    <p>Your Synthycon operational wallet balance is currently <strong>INR ${escapeHtml(p.balanceInr.toFixed(2))}</strong>.</p>
    <p>${isCritical ? "Outbound reminders and AI voice services may pause shortly unless topped up." : "Please top up your wallet soon to avoid any interruption in calls or WhatsApp reminders."}</p>
    <p style="margin-top:20px;"><a href="${escapeHtml(p.billingUrl)}" style="display:inline-block;background:${accent};color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:6px;font-weight:600;font-size:14px;">Top Up Wallet Now</a></p>
  `;

  return {
    subject,
    html: wrapLayout({ orgName: "Synthycon Billing", title: isCritical ? "Critical: Wallet Balance Low" : "Low Wallet Balance Warning", accentColor: accent, bodyHtml, footerNote: "Automated 24h-deduplicated alert from Synthycon Billing Engine." }),
    text: `${p.orgName}: Synthycon wallet balance is INR ${p.balanceInr.toFixed(2)}. Top up at ${p.billingUrl}`,
  };
}

export interface ReviewRequestEmailParams {
  vertical?: EmailVertical;
  orgName: string;
  locationName?: string;
  customerName?: string;
  reviewLandingUrl: string;
}

export function renderReviewRequestEmail(p: ReviewRequestEmailParams): { subject: string; html: string; text: string } {
  const copy = getVerticalEmailCopy(p.vertical);
  const customer = escapeHtml(p.customerName || "Valued Guest");
  const place = escapeHtml(p.locationName ? `${p.orgName} — ${p.locationName}` : p.orgName);
  const subject = `How was your visit to ${p.orgName}?`;

  const bodyHtml = `
    <p style="margin-top:0;">Dear ${customer},</p>
    <p>Thank you for visiting <strong>${place}</strong>. Your feedback takes less than 30 seconds and helps other local families &amp; customers find us on Google Maps.</p>
    <p style="margin:24px 0;">
      <a href="${escapeHtml(p.reviewLandingUrl)}" style="display:inline-block;background:${escapeHtml(copy.accentColor)};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:8px;font-weight:600;font-size:15px;">Share Your Experience</a>
    </p>
    <p style="font-size:13px;color:#64748b;margin-bottom:0;">If the button doesn&apos;t work, open: <a href="${escapeHtml(p.reviewLandingUrl)}" style="color:#0f172a;">${escapeHtml(p.reviewLandingUrl)}</a></p>
  `;

  return {
    subject,
    html: wrapLayout({
      orgName: p.orgName,
      title: "We'd love your feedback",
      accentColor: copy.accentColor,
      bodyHtml,
      footerNote: copy.defaultFooterNote,
    }),
    text: `Dear ${p.customerName || "Valued Guest"}, thank you for visiting ${p.locationName ? `${p.orgName} (${p.locationName})` : p.orgName}. Share your feedback in 30 seconds: ${p.reviewLandingUrl}`,
  };
}
