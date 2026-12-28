import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { sendEmail } from "@/lib/email";

export const dynamic = "force-dynamic";

export async function runTrialLifecycleSweep(admin = createAdminClient()) {
  const rpcRes = await admin.rpc("run_trial_and_billing_lifecycle");
  if (rpcRes.error) {
    console.error("[TrialLifecycle] RPC error:", rpcRes.error);
    throw new Error(`Trial lifecycle RPC failed: ${rpcRes.error.message}`);
  }
  const lifecycle: unknown = rpcRes.data ?? null;

  const nowIso = new Date().toISOString();
  const { data: pendingNotices } = await admin
    .from("billing_notice_events")
    .select("id, organization_id, notice_type, metadata, scheduled_for")
    .in("notice_type", ["trial_3_days", "trial_1_day", "trial_expired", "renewal_due", "payment_failed"])
    .eq("status", "queued")
    .lte("scheduled_for", nowIso)
    .order("scheduled_for", { ascending: true })
    .limit(40);

  let dispatched = 0;
  for (const notice of pendingNotices ?? []) {
    try {
      const orgId = String(notice.organization_id);
      const [{ data: org }, { data: profile }, { data: admins }] = await Promise.all([
        admin.from("organizations").select("name, extra").eq("id", orgId).maybeSingle(),
        admin.from("onboarding_profiles").select("email").eq("organization_id", orgId).maybeSingle(),
        admin
          .from("agents")
          .select("user_id, extra")
          .eq("organization_id", orgId)
          .eq("ai", false)
          .not("user_id", "is", null),
      ]);

      const orgName = String(org?.name || "Synthycon Clinic");
      const extra = (org?.extra || {}) as Record<string, Record<string, unknown>>;
      const billingEmail = String(extra?.billing?.email || profile?.email || "");
      const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/+$/, "");

      const titleMap: Record<string, string> = {
        trial_3_days: "3 Days Left in Your 7-Day Free Trial",
        trial_1_day: "Final 24 Hours of Your 7-Day Free Trial",
        trial_expired: "Your 7-Day Free Trial Has Ended",
        renewal_due: "Subscription Renewal Due Soon",
        payment_failed: "Action Required: Subscription Renewal Payment Failed",
      };
      const title = titleMap[notice.notice_type] || "Synthycon Billing Update";
      const isUrgent =
        notice.notice_type === "trial_1_day" ||
        notice.notice_type === "trial_expired" ||
        notice.notice_type === "payment_failed";
      const message =
        notice.notice_type === "payment_failed"
          ? `${orgName}'s automatic subscription payment failed. Please update your payment method or clear dues within the grace window in Billing to avoid service interruption.`
          : notice.notice_type === "renewal_due"
            ? `${orgName}'s monthly Synthycon subscription renews in 3 days. Ensure your UPI AutoPay / card mandate or billing details are up to date in Billing.`
            : notice.notice_type === "trial_expired"
              ? `${orgName}'s 7-day trial has ended. Choose a monthly plan in Billing to keep patient bookings, WhatsApp reminders & AI workflows running.`
              : notice.notice_type === "trial_1_day"
                ? `Your 7-day free trial for ${orgName} ends in 24 hours. Activate your plan now to prevent any service pause.`
                : `3 days remaining in ${orgName}'s 7-day free trial. Review your plan & top up your wallet anytime in Billing.`;

      let emailOk = true;
      if (billingEmail.includes("@")) {
        const emailRes = await sendEmail({
          to: billingEmail,
          subject: `[Synthycon] ${title}`,
          html: `<p>Hello ${orgName} Team,</p><p>${message}</p><p><a href="${appUrl}/app/billing">Open Billing &amp; Plans</a></p>`,
          text: `${message} Manage plan at ${appUrl}/app/billing`,
          organizationId: orgId,
          templateId: "low_wallet_alert",
        });
        emailOk = Boolean((emailRes as { ok?: boolean } | null)?.ok ?? true);
      }

      const recipients = (admins ?? [])
        .filter((a) => {
          const ex = (a.extra || {}) as Record<string, unknown>;
          return ["owner", "admin"].includes(String(ex.role ?? "member").toLowerCase());
        })
        .map((a) => a.user_id)
        .filter((id): id is string => Boolean(id));

      if (recipients.length > 0) {
        const { error: notifErr } = await admin.from("app_notifications").insert(
          recipients.map((userId) => ({
            organization_id: orgId,
            recipient_user_id: userId,
            notification_type: isUrgent ? "serious_action" : "system",
            title,
            body: message,
            href: "/app/billing",
            entity_type: `billing_notice_${notice.notice_type}`,
            entity_id: notice.id,
            priority: isUrgent ? "high" : "normal",
            escalation_level: isUrgent ? 2 : 0,
          }))
        );
        if (notifErr) console.warn("[TrialLifecycle] app_notifications insert error:", notifErr.message);
      }

      if (!emailOk && recipients.length === 0) {
        throw new Error("No billing email or admin recipient delivered notice");
      }

      await admin
        .from("billing_notice_events")
        .update({ status: "sent", sent_at: new Date().toISOString() })
        .eq("id", notice.id);
      dispatched += 1;
    } catch (err) {
      await admin
        .from("billing_notice_events")
        .update({
          status: "failed",
          metadata: { error: err instanceof Error ? err.message : String(err) },
        })
        .eq("id", notice.id);
    }
  }

  // Soft 7-day KYC document reminders (Day 1, 3, 5, 6) — non-blocking & deduplicated
  let kycRemindersSent = 0;
  try {
    const { data: pendingKycs } = await admin
      .from("organization_kyc_verifications")
      .select("organization_id, status, created_at, due_at, reminder_days_sent")
      .in("status", ["not_submitted", "rejected"])
      .limit(50);

    const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/+$/, "");
    for (const kyc of pendingKycs ?? []) {
      const createdMs = new Date(kyc.created_at).getTime();
      if (!Number.isFinite(createdMs)) continue;
      const daysElapsed = Math.floor((Date.now() - createdMs) / 86_400_000);
      const sentDays = Array.isArray(kyc.reminder_days_sent) ? (kyc.reminder_days_sent as number[]) : [];
      const dueMilestones = [1, 3, 5, 6].filter((d) => daysElapsed >= d && !sentDays.includes(d));
      if (dueMilestones.length === 0) continue;
      const milestone = dueMilestones[dueMilestones.length - 1];

      const { data: profile } = await admin
        .from("onboarding_profiles")
        .select("business_name, email")
        .eq("organization_id", kyc.organization_id)
        .maybeSingle();

      if (profile?.email) {
        const clinicName = profile.business_name || "Your Clinic";
        const daysLeft = Math.max(0, Math.ceil((new Date(kyc.due_at).getTime() - Date.now()) / 86_400_000));
        await sendEmail({
          to: profile.email,
          from: process.env.BOOKINGS_FROM_EMAIL || "Synthycon Compliance <bookings@synthycon.com>",
          subject:
            daysLeft <= 1
              ? `${clinicName}: Final Day to Submit Clinic KYC Documents`
              : `${clinicName}: Complete Clinic Verification (${daysLeft} days left)`,
          html: `<p>Hello ${clinicName} team,</p><p>Your inbound AI Voice and WhatsApp bookings remain active. To unlock Bulk WhatsApp Campaigns &amp; Outbound Voice sweeps and stay Meta/TRAI compliant, please upload your clinic verification documents (PAN, Medical Council Registration, Clinical License, and Address Proof) within <strong>${daysLeft} day(s)</strong>.</p><p><a href="${appUrl}/app/settings/kyc">Upload Verification Documents →</a></p>`,
        }).catch(() => null);
        kycRemindersSent += 1;
      }

      const nextSent = Array.from(new Set([...sentDays, ...dueMilestones]));
      await admin
        .from("organization_kyc_verifications")
        .update({ reminder_days_sent: nextSent, updated_at: new Date().toISOString() })
        .eq("organization_id", kyc.organization_id);
    }
  } catch (kycErr) {
    console.warn("[TrialLifecycle] KYC reminder sweep error:", kycErr);
  }

  return { lifecycle, notices_dispatched: dispatched, kyc_reminders_sent: kycRemindersSent };
}

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!cronSecret || !timingSafeTokenEqual(token, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const summary = await runTrialLifecycleSweep();
  return NextResponse.json({ ok: true, ...summary });
}
