import type { SupabaseClient } from "@supabase/supabase-js";
import { getCashfreeBaseUrl } from "@/lib/billing/cashfree";
import { dispatchWhatsAppMessageForOrg } from "@/lib/billing/booking-payment-link";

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
  appointmentId: string
): Promise<RefundExecutionResult> {
  const { data: payRow } = await admin
    .from("booking_payments")
    .select("id, organization_id, appointment_id, provider, settlement_mode, settled_to_account, provider_order_id, provider_payment_id, amount_paise, status")
    .eq("appointment_id", appointmentId)
    .in("status", ["paid", "refund_pending"])
    .maybeSingle();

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
        admin.from("booking_payments").update({ status: "refunded", updated_at: new Date().toISOString() }).eq("id", payRow.id),
        admin.from("appointments").update({ payment_status: "refunded", updated_at: new Date().toISOString() }).eq("id", appointmentId),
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
    const { data: appt } = await admin
      .from("appointments")
      .select("id, resource_id, location_id, starts_at, ends_at, resource:booking_resources(name, timezone)")
      .eq("id", params.appointmentId)
      .maybeSingle();

    if (!appt || new Date(appt.starts_at).getTime() <= Date.now() + 30 * 60_000) {
      return { notified: 0 };
    }

    // If formal waitlist already sent an exclusive offer for this slot, do not race with broadcast
    const { data: pendingWaitOffer } = await admin
      .from("waitlist_offers")
      .select("id")
      .eq("organization_id", params.organizationId)
      .eq("resource_id", appt.resource_id)
      .eq("starts_at", appt.starts_at)
      .eq("status", "pending")
      .limit(1)
      .maybeSingle();

    if (pendingWaitOffer?.id) {
      return { notified: 0 };
    }

    const cutoffIso = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const { data: unbookedSessions } = await admin
      .from("whatsapp_booking_sessions")
      .select("id, conversation_id, state, abandoned_followup_stage, updated_at, conversation:conversations(contact_address)")
      .eq("organization_id", params.organizationId)
      .in("state", ["location", "express_date", "solo_date", "department", "express_doctor", "quick_name", "payment"])
      .gte("updated_at", cutoffIso)
      .is("abandoned_recovered_at", null)
      .order("updated_at", { ascending: false })
      .limit(15);

    if (!unbookedSessions?.length) {
      return { notified: 0 };
    }

    const resObj = Array.isArray(appt.resource) ? appt.resource[0] : appt.resource;
    const docLabel = String(resObj?.name || "Doctor").replace(/^dr\.?\s*/i, "Dr. ");
    const slotLabel = new Intl.DateTimeFormat("en-IN", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZone: String(resObj?.timezone || "Asia/Kolkata"),
    }).format(new Date(appt.starts_at));

    const { data: optOuts } = await admin
      .from("communication_opt_outs")
      .select("address")
      .eq("organization_id", params.organizationId)
      .eq("channel", "whatsapp")
      .in("scope", ["all", "care"]);

    const optedOutLast10 = new Set((optOuts ?? []).map((o) => String(o.address || "").replace(/\D/g, "").slice(-10)));
    const seenPhones = new Set<string>();
    let notified = 0;

    for (const s of unbookedSessions as Array<Record<string, any>>) {
      if (notified >= 5) break;
      const convObj = Array.isArray(s.conversation) ? s.conversation[0] : s.conversation;
      const rawPhone = String(convObj?.contact_address || "");
      const digits = rawPhone.replace(/\D/g, "");
      const last10 = digits.slice(-10);
      if (last10.length < 10 || seenPhones.has(last10) || optedOutLast10.has(last10)) continue;
      seenPhones.add(last10);

      // Skip if this patient already booked another active upcoming visit
      const { data: activeVisit } = await admin
        .from("appointments")
        .select("id")
        .eq("organization_id", params.organizationId)
        .in("status", ["pending", "payment_pending", "confirmed", "arrived"])
        .gte("starts_at", new Date().toISOString())
        .ilike("customer_phone", `%${last10}`)
        .limit(1)
        .maybeSingle();

      if (activeVisit?.id) continue;

      const sent = await dispatchWhatsAppMessageForOrg(admin, {
        organizationId: params.organizationId,
        recipientPhone: digits,
        bodyText: `Good news! An earlier consultation slot just opened up with *${docLabel}* on *${slotLabel}*.\n\nTap below to lock it immediately:`,
        buttons: [
          { id: "quick_booking", title: "⚡ Express Book" },
          { id: "main_menu", title: "Main Menu" },
        ],
        footer: "Reply STOP anytime to pause notifications",
        source: "waitlist_released_slot_nudge",
      }).catch(() => null);

      if (sent) {
        notified++;
      }
    }

    return { notified };
  } catch (err) {
    console.warn("[Waitlist Abandoned Reachout] Non-blocking error:", err);
    return { notified: 0 };
  }
}
