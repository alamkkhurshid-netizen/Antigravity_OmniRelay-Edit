import type { SupabaseClient } from "@supabase/supabase-js";
import { getCashfreeBaseUrl } from "@/lib/billing/cashfree";
import { triggerSlotOpenedBackfill } from "@/lib/whatsapp/slot-backfill";

export interface RefundExecutionResult {
  handled: boolean;
  status: "succeeded" | "processing" | "manual_desk_required" | "failed" | "skipped";
  refundId?: string;
  amountPaise?: number;
  message?: string;
}

export async function notifyRefundAdmins(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    appointmentId: string;
    title: string;
    body: string;
  }
): Promise<void> {
  const { data: agents, error } = await admin
    .from("agents")
    .select("user_id, extra")
    .eq("organization_id", params.organizationId)
    .eq("ai", false)
    .not("user_id", "is", null)
    .limit(25);

  if (error) {
    console.error("[Refund Alert] Failed to query public.agents:", error.message);
    return;
  }

  const recipientIds = Array.from(
    new Set(
      (agents ?? [])
        .filter((a) => {
          const extra = (a.extra as Record<string, unknown> | null) ?? {};
          const role = String(extra.role || "member").toLowerCase();
          const status = String(extra.status || "active").toLowerCase();
          return (role === "owner" || role === "admin") && status !== "inactive" && Boolean(a.user_id);
        })
        .map((a) => String(a.user_id))
    )
  ).slice(0, 10);

  if (recipientIds.length === 0) return;

  const notifRows = recipientIds.map((uid) => ({
    organization_id: params.organizationId,
    recipient_user_id: uid,
    notification_type: "serious_action",
    priority: "high",
    title: params.title,
    body: params.body,
    href: "/app/appointments",
    entity_type: "appointment",
    entity_id: params.appointmentId,
  }));

  const { error: insErr } = await admin.from("app_notifications").insert(notifRows);
  if (insErr) {
    console.error("[Refund Alert] Failed to insert app_notifications:", insErr.message);
  }
}

/**
 * Executes idempotent Cashfree PG / EasySplit refund (or creates manual desk alert for Direct UPI / zero-key)
 * after an online-paid appointment is cancelled >= 4 hours ahead or hit a late-payment slot conflict.
 */
export async function processBookingRefundForAppointment(
  admin: SupabaseClient,
  appointmentId: string,
  expectedOrganizationId?: string
): Promise<RefundExecutionResult> {
  let payQuery = admin
    .from("booking_payments")
    .select("id, organization_id, appointment_id, provider, settlement_mode, settled_to_account, provider_order_id, provider_payment_id, amount_paise, status")
    .eq("appointment_id", appointmentId)
    .in("status", ["paid", "refund_pending"]);
  if (expectedOrganizationId) {
    payQuery = payQuery.eq("organization_id", expectedOrganizationId);
  }
  const { data: payRow } = await payQuery.maybeSingle();

  if (!payRow) {
    return { handled: false, status: "skipped", message: "No paid online transaction for appointment." };
  }

  // Ensure idempotent booking_refunds row exists
  let { data: refundRow } = await admin
    .from("booking_refunds")
    .select("*")
    .eq("booking_payment_id", payRow.id)
    .maybeSingle();

  if (!refundRow) {
    const { data: inserted } = await admin
      .from("booking_refunds")
      .insert({
        organization_id: payRow.organization_id,
        appointment_id: appointmentId,
        booking_payment_id: payRow.id,
        provider: payRow.provider || "cashfree",
        amount_paise: payRow.amount_paise,
        status: "pending",
        initiated_by: "system",
      })
      .select("*")
      .maybeSingle();
    refundRow = inserted ?? null;

    // Handle concurrent insert conflict gracefully
    if (!refundRow) {
      const { data: existingAfterRace } = await admin
        .from("booking_refunds")
        .select("*")
        .eq("booking_payment_id", payRow.id)
        .maybeSingle();
      refundRow = existingAfterRace ?? null;
    }
  }

  if (!refundRow) {
    return { handled: false, status: "failed", message: "Could not claim refund record." };
  }

  if (refundRow.status === "succeeded") {
    return { handled: true, status: "succeeded", refundId: refundRow.id, amountPaise: refundRow.amount_paise };
  }
  if (refundRow.status === "processing") {
    return { handled: true, status: "processing", refundId: refundRow.id, amountPaise: refundRow.amount_paise };
  }

  const rsAmount = Math.max(0, Math.round(Number(payRow.amount_paise || 0) / 100));
  const settlementMode = String(payRow.settlement_mode || "direct_byo");

  // Direct UPI P2P cannot be programmatically reversed -> create serious_action alert for clinic desk
  if (payRow.provider === "upi_direct" || settlementMode === "direct_upi" || !payRow.provider_order_id) {
    await Promise.all([
      admin
        .from("booking_refunds")
        .update({
          status: "manual_desk_required",
          failure_reason: "Direct UPI payments require manual clinic desk UPI transfer.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", refundRow.id)
        .in("status", ["pending", "failed", "manual_desk_required"]),
      notifyRefundAdmins(admin, {
        organizationId: payRow.organization_id,
        appointmentId,
        title: `Manual Refund Required (${rsAmount}/-)`,
        body: `Patient cancelled an eligible UPI-paid booking. Issue ₹${rsAmount} refund via clinic UPI app and update desk record.`,
      }),
    ]);

    return {
      handled: true,
      status: "manual_desk_required",
      refundId: refundRow.id,
      amountPaise: payRow.amount_paise,
      message: "Desk notification queued for Direct UPI refund.",
    };
  }

  // Resolve gateway credentials (Direct BYO vs Platform EasySplit)
  let appId = process.env.CASHFREE_APP_ID || "";
  let secretKey = process.env.CASHFREE_SECRET_KEY || "";
  let cashfreeBaseUrl = getCashfreeBaseUrl();

  if (settlementMode === "direct_byo") {
    // Never fall back to platform Cashfree credentials for a direct_byo clinic
    appId = "";
    secretKey = "";
    const { data: runtimeCfg, error: runtimeCfgErr } = await admin.rpc("get_clinic_payment_runtime_config", {
      p_organization_id: payRow.organization_id,
    });
    if (runtimeCfgErr) {
      console.warn("[Cashfree Refund] Failed to load direct_byo runtime config:", runtimeCfgErr.message);
    } else {
      const cfg = (runtimeCfg || {}) as Record<string, unknown>;
      if (cfg.public_key_id && cfg.secret_key) {
        appId = String(cfg.public_key_id);
        secretKey = String(cfg.secret_key);
        cashfreeBaseUrl =
          String(cfg.status || "").toLowerCase() === "test"
            ? "https://sandbox.cashfree.com/pg"
            : "https://api.cashfree.com/pg";
      }
    }
  }

  if (!appId || !secretKey) {
    await Promise.all([
      admin
        .from("booking_refunds")
        .update({
          status: "manual_desk_required",
          failure_reason: "Gateway credentials missing for automatic refund.",
          updated_at: new Date().toISOString(),
        })
        .eq("id", refundRow.id)
        .in("status", ["pending", "failed"]),
      notifyRefundAdmins(admin, {
        organizationId: payRow.organization_id,
        appointmentId,
        title: `Manual Refund Required (${rsAmount}/-)`,
        body: "Gateway credentials are missing for automatic refund. Please issue ₹" + rsAmount + " manually from the payment dashboard.",
      }),
    ]);
    return {
      handled: true,
      status: "manual_desk_required",
      refundId: refundRow.id,
      amountPaise: payRow.amount_paise,
    };
  }

  // Atomic CAS claim prevents concurrent callers from double-POSTing or clobbering status='succeeded'
  const { data: claimedRefund } = await admin
    .from("booking_refunds")
    .update({ status: "processing", updated_at: new Date().toISOString() })
    .eq("id", refundRow.id)
    .in("status", ["pending", "failed"])
    .select("id")
    .maybeSingle();

  if (!claimedRefund) {
    return {
      handled: true,
      status: "processing",
      refundId: refundRow.id,
      amountPaise: refundRow.amount_paise,
      message: "Refund already being processed by another worker.",
    };
  }

  const cfRefundId = `rf_${String(refundRow.id).replace(/-/g, "").slice(0, 28)}`;
  const refundPayload: Record<string, unknown> = {
    refund_amount: Number((Number(payRow.amount_paise) / 100).toFixed(2)),
    refund_id: cfRefundId,
    refund_note: "Patient cancelled within 4-hour free cancellation policy",
  };

  if (settlementMode === "platform_split" && payRow.settled_to_account && payRow.settled_to_account !== "clinic_direct") {
    refundPayload.refund_splits = [
      {
        merchant_vendor_id: payRow.settled_to_account,
        amount: Number((Number(payRow.amount_paise) / 100).toFixed(2)),
      },
    ];
  }

  try {
    const cfRes = await fetch(
      `${cashfreeBaseUrl}/orders/${encodeURIComponent(payRow.provider_order_id)}/refunds`,
      {
        method: "POST",
        headers: {
          "x-client-id": appId,
          "x-client-secret": secretKey,
          "x-api-version": "2023-08-01",
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(refundPayload),
        signal: AbortSignal.timeout(12000),
      }
    );

    const cfJson = (await cfRes.json().catch(() => ({}))) as Record<string, any>;
    if (!cfRes.ok) {
      const errMsg = String(cfJson.message || cfJson.error || `Cashfree refund failed (${cfRes.status})`);
      await Promise.all([
        admin
          .from("booking_refunds")
          .update({ status: "failed", failure_reason: errMsg.slice(0, 300), updated_at: new Date().toISOString() })
          .eq("id", refundRow.id)
          .eq("status", "processing"),
        notifyRefundAdmins(admin, {
          organizationId: payRow.organization_id,
          appointmentId,
          title: `Auto-Refund Retry Needed (${rsAmount}/-)`,
          body: `Cashfree refund could not execute automatically: ${errMsg.slice(0, 180)}`,
        }),
      ]);
      return { handled: true, status: "failed", refundId: refundRow.id, message: errMsg };
    }

    const cfStatus = String(cfJson.refund_status || "PENDING").toUpperCase();
    const isInstantSuccess = cfStatus === "SUCCESS" || cfStatus === "PROCESSED" || cfStatus === "COMPLETED";
    const providerRefundId = String(cfJson.cf_refund_id || cfRefundId);

    const { error: refundUpdErr } = await admin
      .from("booking_refunds")
      .update({
        provider_refund_id: providerRefundId,
        status: isInstantSuccess ? "succeeded" : "processing",
        processed_at: isInstantSuccess ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", refundRow.id)
      .eq("status", "processing");
    if (refundUpdErr) {
      console.warn("[Cashfree Refund] Post-dispatch booking_refunds update error:", refundUpdErr.message);
    }

    if (isInstantSuccess) {
      const [payUpd, apptUpd] = await Promise.all([
        admin.from("booking_payments").update({ status: "refunded", updated_at: new Date().toISOString() }).eq("id", payRow.id).eq("organization_id", payRow.organization_id),
        admin.from("appointments").update({ payment_status: "refunded", updated_at: new Date().toISOString() }).eq("id", appointmentId).eq("organization_id", payRow.organization_id),
      ]);
      if (payUpd.error) console.warn("[Cashfree Refund] booking_payments update error:", payUpd.error.message);
      if (apptUpd.error) console.warn("[Cashfree Refund] appointments update error:", apptUpd.error.message);
    }

    return {
      handled: true,
      status: isInstantSuccess ? "succeeded" : "processing",
      refundId: refundRow.id,
      amountPaise: payRow.amount_paise,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : "Refund network failure";
    await Promise.all([
      admin
        .from("booking_refunds")
        .update({ status: "failed", failure_reason: errMsg.slice(0, 300), updated_at: new Date().toISOString() })
        .eq("id", refundRow.id)
        .eq("status", "processing"),
      notifyRefundAdmins(admin, {
        organizationId: payRow.organization_id,
        appointmentId,
        title: `Auto-Refund Retry Needed (${rsAmount}/-)`,
        body: `Cashfree refund network error: ${errMsg.slice(0, 180)}`,
      }),
    ]);
    return { handled: true, status: "failed", refundId: refundRow.id, message: errMsg };
  }
}

/**
 * After a slot is cancelled, checks if an appointment_waitlist entry didn't already lock it and reaches out
 * cleanly to up to 5 recently unbooked/abandoned WhatsApp contacts (48h window, respecting opt-outs).
 */
export async function notifyUnbookedCustomersOnReleasedSlot(
  admin: SupabaseClient,
  params: { organizationId: string; appointmentId: string }
): Promise<{ notified: number }> {
  try {
    const res = await triggerSlotOpenedBackfill(admin, params);
    return { notified: res.sent };
  } catch (err) {
    console.warn("[Waitlist Abandoned Reachout] Non-blocking error:", err);
    return { notified: 0 };
  }
}
