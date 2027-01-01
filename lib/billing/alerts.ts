import { createAdminClient } from "../supabase/admin";
import { renderLowWalletAlertEmail, resolveEmailSender, sendEmail } from "../email";
import { buildGstInvoiceData, renderInvoiceHtml } from "./invoice";

export interface ThresholdAlertResult {
  alertFired: boolean;
  type?: "warning" | "critical";
  balanceInr: number;
  reason?: string;
}

function escapeHtml(raw: string): string {
  return String(raw ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

async function createBillingAppNotification(params: {
  admin: ReturnType<typeof createAdminClient>;
  organizationId: string;
  entityType: string;
  title: string;
  body: string;
  priority: "high" | "normal";
}) {
  try {
    const { data: admins } = await params.admin
      .from("agents")
      .select("user_id, extra")
      .eq("organization_id", params.organizationId)
      .eq("ai", false)
      .not("user_id", "is", null);

    const recipients = (admins ?? [])
      .filter((a) => {
        const extra = (a.extra || {}) as Record<string, unknown>;
        const role = String(extra.role ?? "member").toLowerCase();
        const st = String(extra.status ?? "active").toLowerCase();
        return ["owner", "admin"].includes(role) && st !== "disabled" && st !== "inactive";
      })
      .map((a) => a.user_id)
      .filter((id): id is string => Boolean(id));

    if (recipients.length === 0) return;

    await params.admin.from("app_notifications").insert(
      recipients.map((userId) => ({
        organization_id: params.organizationId,
        recipient_user_id: userId,
        notification_type: params.priority === "high" ? "serious_action" : "system",
        title: params.title.slice(0, 150),
        body: params.body,
        href: "/app/billing",
        entity_type: params.entityType,
        entity_id: params.organizationId,
        priority: params.priority,
        escalation_level: params.priority === "high" ? 2 : 0,
      }))
    );
  } catch {
    // Non-blocking notification insert
  }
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

  await createBillingAppNotification({
    admin,
    organizationId,
    entityType: alertType === "critical" ? "low_wallet_critical" : "low_wallet_warning",
    title:
      alertType === "critical"
        ? `Critical: Wallet Balance Low (₹${balanceInr.toFixed(0)})`
        : `Low Wallet Warning (₹${balanceInr.toFixed(0)})`,
    body:
      alertType === "critical"
        ? `Your prepaid wallet balance is ₹${balanceInr.toFixed(2)}. Voice overage & WhatsApp automations may pause — top up now in Billing.`
        : `Your prepaid wallet balance is ₹${balanceInr.toFixed(2)}. Please recharge soon to keep Voice AI and WhatsApp uninterrupted.`,
    priority: alertType === "critical" ? "high" : "normal",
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
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com";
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
  const { data: entCycle } = await admin
    .from("entitlements")
    .select("voice_cycle_started_at")
    .eq("organization_id", organizationId)
    .maybeSingle();
  const cycleStartIso =
    entCycle?.voice_cycle_started_at ||
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const { data: recent } = await admin
    .from("operational_events")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("error_code", errorCode)
    .gte("occurred_at", cycleStartIso)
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

  await createBillingAppNotification({
    admin,
    organizationId,
    entityType: alertKind === "QUOTA_100" ? "voice_quota_100" : "voice_quota_80",
    title:
      alertKind === "QUOTA_100"
        ? "100% Plan Voice Minutes Used"
        : "80% Plan Voice Minutes Used",
    body: message,
    priority: alertKind === "QUOTA_100" ? "high" : "normal",
  });

  // Email + WhatsApp notification to clinic contact
  try {
    const [{ data: org }, { data: profile }] = await Promise.all([
      admin.from("organizations").select("name, extra").eq("id", organizationId).maybeSingle(),
      admin.from("onboarding_profiles").select("email, primary_phone").eq("organization_id", organizationId).maybeSingle(),
    ]);
    const extra = (org?.extra || {}) as Record<string, any>;
    const billingEmail = extra?.billing?.email || profile?.email;
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com";

    if (billingEmail && String(billingEmail).includes("@")) {
      const safeOrgName = escapeHtml(org?.name || "Team");
      await sendEmail({
        to: billingEmail,
        subject: `[Synthycon Voice] ${alertKind === "QUOTA_100" ? "100% Voice Quota Reached" : "80% Voice Quota Used"}`,
        html: `<p>Hello ${safeOrgName},</p><p>${escapeHtml(message)}</p><p><a href="${appUrl}/app/billing">Manage Plan &amp; Top Up Wallet</a></p>`,
        text: `${org?.name || "Team"}: ${message} Manage at ${appUrl}/app/billing`,
        organizationId,
        templateId: "low_wallet_alert",
      });
    }

    const phoneId = process.env.WHATSAPP_PHONE_ID;
    const token = process.env.WHATSAPP_SYSTEM_TOKEN;
    const contactPhone = String(extra?.billing?.phone || profile?.primary_phone || "").replace(/\D/g, "");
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
  sacCode?: string;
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
    description: params.description,
    sacCode: params.sacCode,
    issuedAt: new Date().toISOString().split("T")[0],
  });

  const invoiceHtml = renderInvoiceHtml(invoiceData);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/+$/, "");
  const invoiceUrl = `${appUrl}/api/billing/invoices/${encodeURIComponent(params.referenceId)}`;
  const sender = resolveEmailSender({ orgName: "Synthycon Billing", orgExtra: null });

  const mail = await sendEmail({
    to: toEmail,
    from: sender.from,
    subject: `Tax Invoice ${params.invoiceNumber} — ₹${invoiceData.grandTotalInr.toFixed(2)} (Synthycon)`,
    html: `<p>Dear ${escapeHtml(org?.name || "Customer")},</p><p>Thank you for your payment of <strong>₹${invoiceData.grandTotalInr.toFixed(2)}</strong> (incl. 18% GST). Your Tax Invoice (<strong>${escapeHtml(params.invoiceNumber)}</strong>) is attached and also available anytime at <a href="${invoiceUrl}">${invoiceUrl}</a>.</p>`,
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

  if (mail.success && !mail.simulated) {
    const { error: evErr } = await admin.from("operational_events").insert({
      organization_id: params.organizationId,
      event_source: "billing_invoice_mailer",
      severity: "warning",
      error_code: errorCode,
      safe_message: `Sent GST Invoice ${params.invoiceNumber} to ${toEmail}`,
      resolved_at: new Date().toISOString(),
      metadata: { invoice_number: params.invoiceNumber, reference_id: params.referenceId },
    });
    if (evErr) {
      console.warn("[Billing Invoice Mailer] Failed to record sent marker:", evErr.message);
    }
    return { sent: true };
  }

  await admin.from("operational_events").insert({
    organization_id: params.organizationId,
    event_source: "billing_invoice_mailer",
    severity: "warning",
    error_code: "INVOICE_EMAIL_NOT_DELIVERED",
    safe_message: mail.simulated
      ? `Email delivery skipped for invoice ${params.invoiceNumber} because RESEND_API_KEY is missing.`
      : `Could not email invoice ${params.invoiceNumber}: ${mail.error || "Unknown email error"}`,
    metadata: { invoice_number: params.invoiceNumber, reference_id: params.referenceId, simulated: Boolean(mail.simulated) },
  });

  return { sent: false };
}
