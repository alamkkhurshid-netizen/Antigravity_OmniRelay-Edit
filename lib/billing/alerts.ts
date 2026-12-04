import { createAdminClient } from "../supabase/admin";
import { renderLowWalletAlertEmail, sendEmail } from "../email";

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
      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://omnirelay.in";
      const rendered = renderLowWalletAlertEmail({
        orgName: org?.name || "OmniRelay Clinic",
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
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://omnirelay.in";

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
