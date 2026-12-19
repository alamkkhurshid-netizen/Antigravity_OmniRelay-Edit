import { createAdminClient } from "../supabase/admin";
import { renderLowWalletAlertEmail, resolveEmailSender, sendEmail } from "../email";
import { buildGstInvoiceData, renderInvoiceHtml } from "./invoice";

export interface ThresholdAlertResult {
  alertFired: boolean;
  type?: "warning" | "critical";
  balanceInr: number;
  reason?: string;
}

/**
 * Dispatches balance threshold crossing notifications (deduplicated per 24 hours).
 * Prevents alert storms by checking operational_events for recent alerts.
 */
export async function dispatchThresholdAlertIfNeeded(
  organizationId: string,
  balancePaise: number,
  warningTriggered: boolean,
  criticalTriggered: boolean
): Promise<ThresholdAlertResult> {
  if (!warningTriggered && !criticalTriggered) {
    return { alertFired: false, balanceInr: balancePaise / 100 };
  }

  const alertType = criticalTriggered ? "critical" : "warning";
  const balanceInr = balancePaise / 100;
  const admin = createAdminClient();

  // Deduplication check: Has an alert of this type been dispatched in the last 24h?
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data: recentAlert } = await admin
    .from("operational_events")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("error_code", alertType === "critical" ? "LOW_WALLET_CRITICAL" : "LOW_WALLET_WARNING")
    .gte("occurred_at", twentyFourHoursAgo)
    .limit(1)
    .maybeSingle();

  if (recentAlert) {
    return {
      alertFired: false,
      type: alertType,
      balanceInr,
      reason: "Alert suppressed: Already notified within past 24 hours",
    };
  }

  // Record operational event for tracking and operator dashboard visibility
  await admin.from("operational_events").insert({
    organization_id: organizationId,
    event_source: "billing_deduction_engine",
    severity: alertType,
    error_code: alertType === "critical" ? "LOW_WALLET_CRITICAL" : "LOW_WALLET_WARNING",
    safe_message: alertType === "critical"
      ? `CRITICAL: Operational wallet balance is ₹${balanceInr.toFixed(2)}. Outbound messaging will pause soon.`
      : `WARNING: Operational wallet balance is low (₹${balanceInr.toFixed(2)}). Please top up.`,
    metadata: {
      balance_paise: balancePaise,
      balance_inr: balanceInr,
      alert_type: alertType,
      dispatched_at: new Date().toISOString(),
    },
  });

  // Non-blocking email alert to workspace billing contact
  try {
    const [{ data: org }, { data: profile }] = await Promise.all([
      admin.from("organizations").select("name, extra").eq("id", organizationId).maybeSingle(),
      admin.from("onboarding_profiles").select("email").eq("organization_id", organizationId).maybeSingle(),
    ]);
    const extra = (org?.extra || {}) as Record<string, any>;
    const billingEmail = extra?.billing?.email || profile?.email;
    if (billingEmail && String(billingEmail).includes("@")) {
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://care.synthycon.com";
      const rendered = renderLowWalletAlertEmail({
        orgName: org?.name || "Synthycon Clinic",
        alertType,
        balanceInr,
        billingUrl: `${appUrl}/app/billing`,
      });
      await sendEmail({
        to: billingEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        organizationId,
        templateId: "low_wallet_alert",
      });
    }
  } catch (emailErr) {
    console.warn("[BillingAlert] Failed to dispatch low-wallet email:", emailErr);
  }

  return {
    alertFired: true,
    type: alertType,
    balanceInr,
  };
}

export async function dispatchVoiceQuotaAlertIfNeeded(
  organizationId: string,
  alertKind: "QUOTA_80" | "QUOTA_100",
  details: { quotaMinutes: number; minutesUsed: number; balanceInr: number }
): Promise<{ alertFired: boolean }> {
  const admin = createAdminClient();
  const errorCode = alertKind === "QUOTA_100" ? "VOICE_QUOTA_100" : "VOICE_QUOTA_80";
  const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const { data: recent } = await admin
    .from("operational_events")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("error_code", errorCode)
    .gte("occurred_at", twentyFourHoursAgo)
    .limit(1)
    .maybeSingle();

  if (recent) return { alertFired: false };

  const message =
    alertKind === "QUOTA_100"
      ? `100% of included AI Voice minutes used (${details.minutesUsed}/${details.quotaMinutes} mins). Overages now deduct from your ₹${details.balanceInr.toFixed(2)} wallet.`
      : `80% of included AI Voice minutes used (${details.minutesUsed}/${details.quotaMinutes} mins). Top up your wallet to avoid interruption.`;

  await admin.from("operational_events").insert({
    organization_id: organizationId,
    event_source: "voice_quota_engine",
    severity: alertKind === "QUOTA_100" ? "critical" : "warning",
    error_code: errorCode,
    safe_message: message,
    metadata: details,
  });

  // Email + WhatsApp notification to clinic contact
  try {
    const [{ data: org }, { data: profile }] = await Promise.all([
      admin.from("organizations").select("name, extra").eq("id", organizationId).maybeSingle(),
      admin.from("onboarding_profiles").select("email, phone").eq("organization_id", organizationId).maybeSingle(),
    ]);
    const extra = (org?.extra || {}) as Record<string, any>;
    const billingEmail = extra?.billing?.email || profile?.email;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://care.synthycon.com";

    if (billingEmail && String(billingEmail).includes("@")) {
      await sendEmail({
        to: billingEmail,
        subject: `[Synthycon Voice] ${alertKind === "QUOTA_100" ? "100% Voice Quota Reached" : "80% Voice Quota Used"}`,
        html: `<p>Hello ${org?.name || "Team"},</p><p>${message}</p><p><a href="${appUrl}/app/billing">Manage Plan &amp; Top Up Wallet</a></p>`,
        text: `${org?.name || "Team"}: ${message} Manage at ${appUrl}/app/billing`,
        organizationId,
        templateId: "low_wallet_alert",
      });
    }

    const phoneId = process.env.WHATSAPP_PHONE_ID;
    const token = process.env.WHATSAPP_SYSTEM_TOKEN;
    const contactPhone = String(extra?.billing?.phone || profile?.phone || "").replace(/\D/g, "");
    if (phoneId && token && contactPhone.length >= 10) {
      const to = contactPhone.length === 10 ? `91${contactPhone}` : contactPhone;
      await fetch(`https://graph.facebook.com/v21.0/${phoneId}/messages`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "text",
          text: { body: `Synthycon Alert: ${message} Recharge: ${appUrl}/app/billing` },
        }),
      }).catch(() => {});
    }
  } catch {
    // Non-blocking
  }

  return { alertFired: true };
}

/**
 * Sends a zero-storage GST Tax Invoice email when a wallet top-up or SaaS payment succeeds.
 * Deduplicated via operational_events so webhook + return-URL reconciliation never double-emails.
 */
export async function sendGstInvoiceEmailIfNeeded(params: {
  organizationId: string;
  referenceId: string;
  invoiceNumber: string;
  baseAmountPaise: number;
  gstAmountPaise: number;
  paymentId: string;
  orderId?: string | null;
  customerGstin?: string | null;
  description?: string;
}): Promise<{ sent: boolean }> {
  const admin = createAdminClient();
  const errorCode = `INVOICE_EMAILED_${params.referenceId}`;

  const { data: already } = await admin
    .from("operational_events")
    .select("id")
    .eq("organization_id", params.organizationId)
    .eq("error_code", errorCode)
    .limit(1)
    .maybeSingle();

  if (already) return { sent: false };

  const [{ data: org }, { data: profile }] = await Promise.all([
    admin.from("organizations").select("name, vertical, extra").eq("id", params.organizationId).maybeSingle(),
    admin.from("onboarding_profiles").select("email").eq("organization_id", params.organizationId).maybeSingle(),
  ]);

  const extra = (org?.extra || {}) as Record<string, any>;
  const billingMeta = (extra.billing || {}) as Record<string, string>;
  const toEmail = billingMeta.email || profile?.email;
  if (!toEmail || !String(toEmail).includes("@")) return { sent: false };

  const invoiceData = buildGstInvoiceData({
    invoiceNumber: params.invoiceNumber,
    organizationId: params.organizationId,
    organizationName: org?.name || "Clinic",
    amountPaise: params.baseAmountPaise,
    gstAmountPaise: params.gstAmountPaise,
    razorpayPaymentId: params.paymentId,
    razorpayOrderId: params.orderId || undefined,
    customerStateCode: billingMeta.state_code || "19",
    customerGstin: params.customerGstin || billingMeta.gstin,
    customerAddress: billingMeta.address,
    issuedAt: new Date().toISOString().split("T")[0],
  });

  const invoiceHtml = renderInvoiceHtml(invoiceData);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://care.synthycon.com").replace(/\/+$/, "");
  const invoiceUrl = `${appUrl}/api/billing/invoices/${encodeURIComponent(params.referenceId)}`;
  const sender = resolveEmailSender({ orgName: "Synthycon Billing", orgExtra: null });

  const mail = await sendEmail({
    to: toEmail,
    from: sender.from,
    subject: `Tax Invoice ${params.invoiceNumber} — ₹${invoiceData.grandTotalInr.toFixed(2)} (Synthycon)`,
    html: `<p>Dear ${org?.name || "Customer"},</p><p>Thank you for your payment of <strong>₹${invoiceData.grandTotalInr.toFixed(2)}</strong> (incl. 18% GST). Your Tax Invoice (<strong>${params.invoiceNumber}</strong>) is attached and also available anytime at <a href="${invoiceUrl}">${invoiceUrl}</a>.</p>`,
    text: `Tax Invoice ${params.invoiceNumber} for ₹${invoiceData.grandTotalInr.toFixed(2)} (incl. 18% GST). View/Print PDF: ${invoiceUrl}`,
    attachments: [
      {
        filename: `${params.invoiceNumber}.html`,
        content: invoiceHtml,
        encoding: "utf8",
        contentType: "text/html",
      },
    ],
    organizationId: params.organizationId,
    templateId: "gst_invoice",
  });

  if (mail.success) {
    await admin.from("operational_events").insert({
      organization_id: params.organizationId,
      event_source: "billing_invoice_mailer",
      severity: "info",
      error_code: errorCode,
      safe_message: `Sent GST Invoice ${params.invoiceNumber} to ${toEmail}`,
      metadata: { invoice_number: params.invoiceNumber, reference_id: params.referenceId },
    });
    return { sent: true };
  }

  return { sent: false };
}
