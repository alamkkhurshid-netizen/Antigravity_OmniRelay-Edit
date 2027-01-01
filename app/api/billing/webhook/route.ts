import { NextResponse } from "next/server";
import crypto from "crypto";
import { creditWallet } from "@/lib/billing/wallet";
import { verifyCashfreeWebhookSignature } from "@/lib/billing/cashfree";
import { sendGstInvoiceEmailIfNeeded } from "@/lib/billing/alerts";
import { handleSubscriptionTransition } from "@/lib/billing/subscription";
import { notifyPaidSubscriptionInvoiceIfNeeded, revokeReplacedMandateIfNeeded } from "@/lib/billing/mandate-cleanup";
import { dispatchWhatsAppMessageForOrg } from "@/lib/billing/booking-payment-link";
import {
  createShortCarePassLink,
  formatCompactBranchAddress,
  formatWhatsappFeeLine,
} from "@/lib/whatsapp/short-links";
import {
  notifyStaffAndDoctorBookingEmail,
  recordOnlineBookingPaymentAlerts,
} from "@/lib/email/booking-notifications";
import {
  notifyRefundAdmins,
  processBookingRefundForAppointment,
} from "@/lib/billing/cashfree-refunds";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const rzpSignature = request.headers.get("x-razorpay-signature");
    const cfSignature = request.headers.get("x-webhook-signature");
    const cfTimestamp = request.headers.get("x-webhook-timestamp");

    if (!cfSignature && !rzpSignature) {
      return NextResponse.json({ error: "Missing webhook signature" }, { status: 400 });
    }

    const { createAdminClient } = await import("@/lib/supabase/admin");
    const adminSupabase = createAdminClient();

    let isCashfree = false;
    let isRazorpay = false;
    let verifiedViaByo = false;
    let byoOrgId: string | null = null;
    let byoOrderId: string | null = null;
    let payload: ReturnType<typeof JSON.parse> | null = null;

    // 1. Authenticate signature BEFORE trusting payload (supporting BYO clinic Cashfree booking webhooks)
    if (cfSignature) {
      let verified = verifyCashfreeWebhookSignature(rawBody, cfTimestamp, cfSignature);
      if (!verified) {
        let parsedCandidate: ReturnType<typeof JSON.parse> | null = null;
        try {
          parsedCandidate = JSON.parse(rawBody);
        } catch {
          return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
        }
        const candidateOrderId = String(
          parsedCandidate?.data?.order?.order_id ||
            parsedCandidate?.data?.refund?.order_id ||
            parsedCandidate?.data?.link_id ||
            ""
        ).trim();
        if (candidateOrderId && cfTimestamp) {
          const tsNum = Number(cfTimestamp);
          const tsMs = tsNum > 1e12 ? tsNum : tsNum * 1000;
          if (Number.isFinite(tsNum) && tsNum > 0 && Math.abs(Date.now() - tsMs) <= 300_000) {
            const { data: bookingPay } = await adminSupabase
              .from("booking_payments")
              .select("organization_id, settlement_mode")
              .eq("provider_order_id", candidateOrderId)
              .maybeSingle();
            if (bookingPay?.organization_id && bookingPay.settlement_mode === "direct_byo") {
              const { data: runtimeRaw } = await adminSupabase.rpc("get_clinic_payment_runtime_config", {
                p_organization_id: bookingPay.organization_id,
              });
              const byoSecret = String((runtimeRaw as Record<string, unknown> | null)?.secret_key || "");
              if (byoSecret) {
                const expectedSig = crypto
                  .createHmac("sha256", byoSecret)
                  .update(`${cfTimestamp}${rawBody}`)
                  .digest("base64");
                const sigBuf = Buffer.from(cfSignature);
                const expBuf = Buffer.from(expectedSig);
                verified = sigBuf.length === expBuf.length && crypto.timingSafeEqual(sigBuf, expBuf);
                if (verified) {
                  verifiedViaByo = true;
                  byoOrgId = String(bookingPay.organization_id);
                  byoOrderId = candidateOrderId;
                }
              }
            }
          }
        }
        payload = parsedCandidate;
      }
      if (!verified) {
        console.warn("[Billing Webhook] Invalid Cashfree webhook signature detected.");
        return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
      }
      isCashfree = true;
    } else if (rzpSignature) {
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
      if (!secret) {
        console.error("[Billing Webhook] RAZORPAY_WEBHOOK_SECRET is not configured on server.");
        return NextResponse.json({ error: "Webhook verification not configured" }, { status: 500 });
      }
      const expectedSignature = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
      const sigBuf = Buffer.from(rzpSignature);
      const expBuf = Buffer.from(expectedSignature);
      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        console.warn("[Billing Webhook] Invalid Razorpay webhook signature detected.");
        return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
      }
      isRazorpay = true;
    }

    if (!payload) {
      try {
        payload = JSON.parse(rawBody);
      } catch {
        return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
      }
    }

    let paymentId = "";
    let orderId = "";
    let totalPaise = 0;
    let notesOrgId: string | undefined = undefined;

    // 1b. Idempotent webhook event deduplication & audit ledger (billing_webhook_events)
    const payloadDigest = crypto.createHash("sha256").update(rawBody).digest("hex");
    const rawEventType = String(
      isCashfree ? payload.type || payload.event || "cashfree.event" : payload.event || "razorpay.event"
    );
    const cfSubMeta = String(
      payload.data?.subscription_details?.subscription_id ||
        payload.data?.subscriptionDetails?.subscription_id ||
        payload.data?.subscription_id ||
        ""
    );
    const cfPayMeta = String(
      payload.data?.payment?.cf_payment_id ||
        payload.data?.payment_details?.cf_payment_id ||
        payload.data?.payment_details?.payment_id ||
        payload.data?.cf_payment_id ||
        ""
    );
    const cfOrderMeta = String(
      payload.data?.order?.order_id ||
        payload.data?.refund?.order_id ||
        payload.data?.link_id ||
        cfSubMeta ||
        ""
    );
    const cfRefundIdMeta = String(payload.data?.refund?.cf_refund_id || payload.data?.refund?.refund_id || "");
    const cfRefundStatusMeta = String(payload.data?.refund?.refund_status || "").toUpperCase();
    const cfRefundMeta = cfRefundIdMeta ? `${cfRefundIdMeta}:${cfRefundStatusMeta || "na"}` : "";
    const rzpHeaderId = request.headers.get("x-razorpay-event-id");
    const rzpEntityPayId = String(payload.payload?.payment?.entity?.id || "");
    const rzpEntityOrderId = String(
      payload.payload?.payment?.entity?.order_id || payload.payload?.subscription?.entity?.id || ""
    );

    const providerEventId = isCashfree
      ? `cf:${rawEventType}:${cfOrderMeta || "none"}:${cfRefundMeta || cfPayMeta || String(payload.event_time || "") || payloadDigest.slice(0, 16)}`
      : rzpHeaderId || `rzp:${rawEventType}:${rzpEntityOrderId || "none"}:${rzpEntityPayId || payloadDigest.slice(0, 16)}`;

    const { data: existingWh } = await adminSupabase
      .from("billing_webhook_events")
      .select("id, status")
      .eq("provider_event_id", providerEventId)
      .maybeSingle();

    if (existingWh?.status === "processed") {
      return NextResponse.json({ received: true, duplicate: true, provider_event_id: providerEventId });
    }

    if (!existingWh) {
      const { error: whInsertErr } = await adminSupabase.from("billing_webhook_events").insert({
        provider: isCashfree ? "cashfree" : "razorpay",
        provider_event_id: providerEventId,
        event_type: rawEventType,
        provider_order_id: (isCashfree ? cfOrderMeta : rzpEntityOrderId) || null,
        provider_payment_id: (isCashfree ? cfPayMeta : rzpEntityPayId) || null,
        payload_digest: payloadDigest,
        status: "received",
      });
      if (whInsertErr && (whInsertErr as { code?: string }).code === "23505") {
        return NextResponse.json({ received: true, duplicate: true, provider_event_id: providerEventId });
      }
    }

    const markWebhookStatus = async (status: "processed" | "ignored" | "failed", failureReason?: string) => {
      await adminSupabase
        .from("billing_webhook_events")
        .update({
          status,
          failure_reason: failureReason || null,
          processed_at: new Date().toISOString(),
        })
        .eq("provider_event_id", providerEventId);
    };

    // --- CASE A: CASHFREE WEBHOOK ---
    if (isCashfree) {
      const type = String(payload.type || payload.event || "");

      // Subscription lifecycle & mandate renewal events (Cashfree API v2023-08-01 nests details under data.subscription_details)
      if (type.startsWith("SUBSCRIPTION_")) {
        if (verifiedViaByo) {
          await markWebhookStatus("failed", "BYO signature not permitted for subscription events");
          return NextResponse.json({ error: "Forbidden webhook scope" }, { status: 403 });
        }
        const subDetails = (payload.data?.subscription_details || payload.data?.subscriptionDetails || payload.data || {}) as Record<string, unknown>;
        const payDetails = (payload.data?.payment_details || payload.data?.payment || payload.data || {}) as Record<string, unknown>;
        const subId = String(subDetails.subscription_id || payload.data?.subscription_id || "");
        const subStatus = String(subDetails.subscription_status || payload.data?.subscription_status || payload.data?.status || "").toUpperCase();
        const subOrder = subId
          ? await adminSupabase
              .from("saas_billing_orders")
              .select("id, organization_id, plan_id, metadata")
              .eq("provider_order_id", subId)
              .maybeSingle()
          : { data: null };

        const orgIdForSub = subOrder.data?.organization_id;
        if (orgIdForSub) {
          const orderMeta = (subOrder.data?.metadata || {}) as Record<string, unknown>;
          const isAuthEvent =
            type === "SUBSCRIPTION_AUTH_STATUS" ||
            type === "SUBSCRIPTION_ACTIVATED" ||
            type === "SUBSCRIPTION_STATUS_CHANGE" ||
            type === "SUBSCRIPTION_STATUS_CHANGED";

          if (isAuthEvent && (["ACTIVE", "AUTHENTICATED", "SUCCESS"].includes(subStatus) || type === "SUBSCRIPTION_ACTIVATED")) {
            if (orderMeta.trial_mandate === true) {
              const { error: trialErr } = await adminSupabase.rpc("set_initial_trial_plan", {
                p_organization_id: orgIdForSub,
                p_plan_id: subOrder.data?.plan_id || "starter",
                p_mandate_gateway: "cashfree",
                p_mandate_subscription_id: subId,
                p_branch_count: Number(orderMeta.branch_count || 1),
                p_include_geo_addon: Boolean(orderMeta.include_geo_addon),
              });
              if (trialErr) {
                await markWebhookStatus("failed", trialErr.message);
                return NextResponse.json({ error: "Trial mandate activation failed" }, { status: 500 });
              }
              await revokeReplacedMandateIfNeeded(adminSupabase, orgIdForSub, subId);
              await markWebhookStatus("processed");
              return NextResponse.json({ success: true, event: type, trial_mandate_authorized: true });
            }
            if (subStatus === "ACTIVE") {
              const cfAuthPayId = String(payDetails.cf_payment_id || payDetails.payment_id || payload.data?.cf_payment_id || `cf_sub_${subId}`);
              const { error: actErr } = await adminSupabase.rpc("activate_saas_subscription", {
                p_provider_order_id: subId,
                p_provider_payment_id: cfAuthPayId,
              });
              if (actErr) {
                await markWebhookStatus("failed", actErr.message);
                return NextResponse.json({ error: "Subscription activation failed" }, { status: 500 });
              }
              await revokeReplacedMandateIfNeeded(adminSupabase, orgIdForSub, subId);
              await notifyPaidSubscriptionInvoiceIfNeeded(adminSupabase, {
                organizationId: orgIdForSub,
                providerOrderId: subId,
                providerPaymentId: cfAuthPayId,
              });
              await markWebhookStatus("processed");
              return NextResponse.json({ success: true, event: type, organization_id: orgIdForSub });
            }
          }
          if (type === "SUBSCRIPTION_PAYMENT_SUCCESS") {
            const cfCycleKey = String(payload.data?.cycle_details?.cycle || payload.event_time || "cycle");
            const cfPayId = String(payDetails.cf_payment_id || payDetails.payment_id || payload.data?.payment_id || payload.data?.cf_payment_id || `${subId}_${cfCycleKey}`);
            const paymentType = String(payDetails.payment_type || payload.data?.payment_type || "").toUpperCase();
            const paymentAmountInr = Number(payDetails.payment_amount ?? payload.data?.payment_amount ?? 0);
            const firstChargeAtMs = Date.parse(String(orderMeta.first_charge_at || ""));
            const isTrialAuthPayment =
              orderMeta.trial_mandate === true &&
              (paymentType === "AUTH" ||
                (Number.isFinite(paymentAmountInr) && paymentAmountInr > 0 && paymentAmountInr <= 5) ||
                (Number.isFinite(firstChargeAtMs) &&
                  Date.now() < firstChargeAtMs - 12 * 3600_000 &&
                  (!Number.isFinite(paymentAmountInr) || paymentAmountInr <= 0 || paymentAmountInr < 50)));

            if (isTrialAuthPayment) {
              const { error: trialErr } = await adminSupabase.rpc("set_initial_trial_plan", {
                p_organization_id: orgIdForSub,
                p_plan_id: subOrder.data?.plan_id || "starter",
                p_mandate_gateway: "cashfree",
                p_mandate_subscription_id: subId,
                p_branch_count: Number(orderMeta.branch_count || 1),
                p_include_geo_addon: Boolean(orderMeta.include_geo_addon),
              });
              if (trialErr) {
                await markWebhookStatus("failed", trialErr.message);
                return NextResponse.json({ error: "Trial mandate activation failed" }, { status: 500 });
              }
              await revokeReplacedMandateIfNeeded(adminSupabase, orgIdForSub, subId);
              await markWebhookStatus("processed");
              return NextResponse.json({
                success: true,
                event: type,
                trial_mandate_authorized: true,
                auth_charge_ignored: true,
              });
            }

            const { error: renewErr } = await adminSupabase.rpc("activate_saas_subscription", {
              p_provider_order_id: subId,
              p_provider_payment_id: cfPayId,
            });
            if (renewErr) {
              console.error("[Billing Webhook] Renewal RPC failed:", renewErr);
              await markWebhookStatus("failed", renewErr.message);
              await adminSupabase.from("operational_events").insert({
                organization_id: orgIdForSub,
                event_source: "billing_webhook",
                severity: "critical",
                error_code: "RENEWAL_ACTIVATION_FAILED",
                safe_message: `Cashfree renewal ${subId} (${cfPayId}) failed activation RPC: ${renewErr.message}`,
              });
              return NextResponse.json({ error: renewErr.message }, { status: 500 });
            }
            await revokeReplacedMandateIfNeeded(adminSupabase, orgIdForSub, subId);
            await notifyPaidSubscriptionInvoiceIfNeeded(adminSupabase, {
              organizationId: orgIdForSub,
              providerOrderId: subId,
              providerPaymentId: cfPayId,
            });
            await markWebhookStatus("processed");
            return NextResponse.json({ success: true, event: type, organization_id: orgIdForSub });
          }
          if (type === "SUBSCRIPTION_PAYMENT_FAILED") {
            const { data: currentEnt } = await adminSupabase
              .from("entitlements")
              .select("mandate_subscription_id")
              .eq("organization_id", orgIdForSub)
              .maybeSingle();
            if (currentEnt?.mandate_subscription_id && currentEnt.mandate_subscription_id !== subId) {
              await markWebhookStatus("ignored", "Superseded mandate subscription event");
              return NextResponse.json({ received: true, ignored_superseded_mandate: true });
            }
            const failReason = String(
              payDetails.failure_reason ||
                payload.data?.failure_details?.failure_reason ||
                "Cashfree recurring charge failed"
            );
            const dunning = await handleSubscriptionTransition(orgIdForSub, "payment_failed", {
              failureReason: failReason,
            });
            await adminSupabase.from("billing_notice_events").insert({
              organization_id: orgIdForSub,
              notice_type: "payment_failed",
              channel: "in_app",
              status: "queued",
              scheduled_for: new Date().toISOString(),
              metadata: { subscription_id: subId, failure_reason: failReason },
            });
            await markWebhookStatus("processed");
            return NextResponse.json({ success: true, event: type, dunning });
          }
          if (
            type === "SUBSCRIPTION_CANCELLED" ||
            type === "SUBSCRIPTION_STATUS_CHANGE" ||
            type === "SUBSCRIPTION_STATUS_CHANGED"
          ) {
            if (["CANCELLED", "CUSTOMER_CANCELLED", "EXPIRED", "PAUSED", "ON_HOLD"].includes(subStatus) || type === "SUBSCRIPTION_CANCELLED") {
              const { data: currentEnt } = await adminSupabase
                .from("entitlements")
                .select("mandate_subscription_id")
                .eq("organization_id", orgIdForSub)
                .maybeSingle();
              if (currentEnt?.mandate_subscription_id && currentEnt.mandate_subscription_id !== subId) {
                await markWebhookStatus("ignored", "Superseded mandate subscription event");
                return NextResponse.json({ received: true, ignored_superseded_mandate: true });
              }
              const transition = subStatus === "ON_HOLD" ? "payment_failed" : "cancelled";
              const dunning = await handleSubscriptionTransition(orgIdForSub, transition, {
                preserveUntilPeriodEnd: transition === "cancelled",
              });
              await markWebhookStatus("processed");
              return NextResponse.json({ success: true, event: type, dunning });
            }
          }
        }
        await markWebhookStatus("ignored");
        return NextResponse.json({ received: true, event: type });
      }

      if (type === "REFUND_STATUS_WEBHOOK" || type === "refund.processed" || type === "refund.failed") {
        const refundData = payload.data?.refund || payload.data || {};
        const cfRefundId = String(refundData.cf_refund_id || refundData.refund_id || "").trim();
        const cfOrderId = String(refundData.order_id || payload.data?.order?.order_id || "").trim();
        if (verifiedViaByo && (!byoOrderId || cfOrderId !== byoOrderId)) {
          await markWebhookStatus("failed", "BYO refund order mismatch");
          return NextResponse.json({ error: "Forbidden webhook scope" }, { status: 403 });
        }
        const cfRefundStatus = String(refundData.refund_status || (type === "refund.processed" ? "SUCCESS" : "FAILED")).toUpperCase();
        const cfReason = String(refundData.status_description || refundData.refund_note || "");
        const { data: refRes, error: refErr } = await adminSupabase.rpc("process_booking_refund_webhook_v2", {
          p_provider_refund_id: cfRefundId || null,
          p_provider_order_id: cfOrderId || null,
          p_status: cfRefundStatus,
          p_failure_reason: cfReason || null,
          p_expected_organization_id: verifiedViaByo ? byoOrgId : null,
        });
        if (refErr) {
          await markWebhookStatus("failed", refErr.message);
          return NextResponse.json({ error: "Refund webhook processing failed" }, { status: 500 });
        }
        const rr = (refRes || {}) as Record<string, any>;
        if (rr.org_mismatch || (verifiedViaByo && rr.organization_id && String(rr.organization_id) !== byoOrgId)) {
          await markWebhookStatus("failed", "BYO refund organization mismatch");
          return NextResponse.json({ error: "Forbidden webhook scope" }, { status: 403 });
        }
        if (
          rr.found &&
          !rr.already_succeeded &&
          rr.customer_phone &&
          ["SUCCESS", "PROCESSED", "COMPLETED"].includes(cfRefundStatus)
        ) {
          const rs = Math.max(0, Math.round(Number(rr.amount_paise || 0) / 100));
          await dispatchWhatsAppMessageForOrg(adminSupabase, {
            organizationId: String(rr.organization_id),
            recipientPhone: String(rr.customer_phone),
            bodyText: `✅ *Refund Processed* — ${rr.customer_name || "Patient"}\nBooking Ref: ${rr.booking_reference}\nAmount Refunded: ${rs}/-\n\nCredited back to your original UPI/card account within 3–5 bank days.`,
            source: "booking_refund_confirmed",
          }).catch(() => {});
        }
        await markWebhookStatus("processed");
        return NextResponse.json({ received: true, refund: rr });
      }

      if (type !== "PAYMENT_SUCCESS_WEBHOOK" && type !== "payment.success" && type !== "PAYMENT_LINK_EVENT") {
        await markWebhookStatus("ignored");
        return NextResponse.json({ received: true, ignored_type: type });
      }
      const orderData = payload.data?.order || {};
      const paymentData = payload.data?.payment || {};

      if (type === "PAYMENT_LINK_EVENT") {
        const linkStatus = String(payload.data?.link_status || payload.data?.order?.transaction_status || "").toUpperCase();
        if (!["PAID", "SUCCESS"].includes(linkStatus)) {
          await markWebhookStatus("ignored");
          return NextResponse.json({ received: true, ignored_link_status: linkStatus });
        }
      }

      orderId = String(orderData.order_id || payload.data?.link_id || "");
      if (verifiedViaByo && (!byoOrderId || orderId !== byoOrderId)) {
        await markWebhookStatus("failed", "BYO payment order mismatch");
        return NextResponse.json({ error: "Forbidden webhook scope" }, { status: 403 });
      }
      paymentId = String(paymentData.cf_payment_id || orderData.transaction_id || orderData.cf_order_id || orderId);
      const cfCurrency = String(orderData.order_currency || paymentData.payment_currency || payload.data?.link_currency || "INR").toUpperCase();
      if (cfCurrency !== "INR") {
        await markWebhookStatus("failed", `Unsupported currency: ${cfCurrency}`);
        return NextResponse.json({ error: "Unsupported currency" }, { status: 400 });
      }
      const amountInr =
        type === "PAYMENT_LINK_EVENT"
          ? Number(payload.data?.link_amount_paid ?? paymentData.payment_amount ?? orderData.order_amount ?? payload.data?.link_amount ?? 0)
          : Number(orderData.order_amount ?? paymentData.payment_amount ?? payload.data?.link_amount_paid ?? payload.data?.link_amount ?? 0);
      totalPaise = Math.round(amountInr * 100);
      notesOrgId = orderData.order_tags?.organization_id;
    }

    // --- CASE B: RAZORPAY WEBHOOK ---
    if (isRazorpay) {
      const rzpEvent = String(payload.event || "");
      if (rzpEvent === "subscription.authenticated" || rzpEvent === "subscription.activated" || rzpEvent === "subscription.charged") {
        const subEntity = payload.payload?.subscription?.entity || {};
        const subId = String(subEntity.id || "");
        if (subId) {
          const { data: subOrder } = await adminSupabase
            .from("saas_billing_orders")
            .select("id, organization_id, plan_id, metadata")
            .eq("provider_order_id", subId)
            .maybeSingle();

          const orgIdForSub = subOrder?.organization_id || (subEntity.notes?.organization_id ? String(subEntity.notes.organization_id) : null);
          const orderMeta = (subOrder?.metadata || {}) as Record<string, unknown>;
          if (orgIdForSub && orderMeta.trial_mandate === true && (rzpEvent === "subscription.authenticated" || rzpEvent === "subscription.activated")) {
            const { error: trialErr } = await adminSupabase.rpc("set_initial_trial_plan", {
              p_organization_id: orgIdForSub,
              p_plan_id: subOrder?.plan_id || String(subEntity.notes?.plan_id || "starter"),
              p_mandate_gateway: "razorpay",
              p_mandate_subscription_id: subId,
              p_branch_count: Number(orderMeta.branch_count || 1),
              p_include_geo_addon: Boolean(orderMeta.include_geo_addon),
            });
            if (trialErr) {
              await markWebhookStatus("failed", trialErr.message);
              return NextResponse.json({ error: "Trial mandate activation failed" }, { status: 500 });
            }
            await revokeReplacedMandateIfNeeded(adminSupabase, orgIdForSub, subId);
            await markWebhookStatus("processed");
            return NextResponse.json({ success: true, event: rzpEvent, trial_mandate_authorized: true });
          }

          if (orgIdForSub && rzpEvent === "subscription.charged") {
            const rzpPayEntity = payload.payload?.payment?.entity || {};
            const rzpAmountPaise = Number(rzpPayEntity.amount ?? 0);
            const firstChargeAtMs = Date.parse(String(orderMeta.first_charge_at || ""));
            const isRzpTrialAuth =
              orderMeta.trial_mandate === true &&
              ((Number.isFinite(rzpAmountPaise) && rzpAmountPaise > 0 && rzpAmountPaise <= 500) ||
                (Number.isFinite(firstChargeAtMs) && Date.now() < firstChargeAtMs - 12 * 3600_000 && rzpAmountPaise < 5000));
            if (isRzpTrialAuth) {
              const { error: trialErr } = await adminSupabase.rpc("set_initial_trial_plan", {
                p_organization_id: orgIdForSub,
                p_plan_id: subOrder?.plan_id || String(subEntity.notes?.plan_id || "starter"),
                p_mandate_gateway: "razorpay",
                p_mandate_subscription_id: subId,
                p_branch_count: Number(orderMeta.branch_count || 1),
                p_include_geo_addon: Boolean(orderMeta.include_geo_addon),
              });
              if (trialErr) {
                await markWebhookStatus("failed", trialErr.message);
                return NextResponse.json({ error: "Trial mandate activation failed" }, { status: 500 });
              }
              await revokeReplacedMandateIfNeeded(adminSupabase, orgIdForSub, subId);
              await markWebhookStatus("processed");
              return NextResponse.json({ success: true, event: rzpEvent, trial_mandate_authorized: true, auth_charge_ignored: true });
            }
            const payId = String(rzpPayEntity.id || `rzp_sub_${subId}_${subEntity.current_start || subEntity.paid_count || "cycle"}`);
            const { error: actErr } = await adminSupabase.rpc("activate_saas_subscription", {
              p_provider_order_id: subId,
              p_provider_payment_id: payId,
            });
            if (actErr) {
              console.error("[Billing Webhook] Razorpay renewal RPC failed:", actErr);
              await markWebhookStatus("failed", actErr.message);
              return NextResponse.json({ error: actErr.message }, { status: 500 });
            }
            await revokeReplacedMandateIfNeeded(adminSupabase, orgIdForSub, subId);
            await notifyPaidSubscriptionInvoiceIfNeeded(adminSupabase, {
              organizationId: orgIdForSub,
              providerOrderId: subId,
              providerPaymentId: payId,
            });
            await markWebhookStatus("processed");
            return NextResponse.json({ success: true, event: rzpEvent, organization_id: orgIdForSub });
          }
        }
        await markWebhookStatus("ignored");
        return NextResponse.json({ received: true, event: rzpEvent });
      }
      if (rzpEvent === "payment.failed" || rzpEvent === "subscription.halted" || rzpEvent === "subscription.cancelled") {
        const entity = payload.payload?.payment?.entity || payload.payload?.subscription?.entity || {};
        const rzpSubId = String(payload.payload?.subscription?.entity?.id || entity.subscription_id || "");
        const rzpOrgId = entity.notes?.organization_id;
        const noteKind = String(entity.notes?.kind || "");
        const noteSource = String(entity.notes?.source || "");
        if (noteKind === "wallet_topup" || (rzpEvent === "payment.failed" && noteSource !== "Synthycon SaaS")) {
          await markWebhookStatus("ignored");
          return NextResponse.json({ received: true, ignored_non_saas_failure: true });
        }
        if (rzpOrgId) {
          if (rzpSubId) {
            const { data: currentEnt } = await adminSupabase
              .from("entitlements")
              .select("mandate_subscription_id")
              .eq("organization_id", String(rzpOrgId))
              .maybeSingle();
            if (currentEnt?.mandate_subscription_id && currentEnt.mandate_subscription_id !== rzpSubId) {
              await markWebhookStatus("ignored", "Superseded Razorpay mandate event");
              return NextResponse.json({ received: true, ignored_superseded_mandate: true });
            }
          }
          const transition = rzpEvent === "subscription.cancelled" ? "cancelled" : "payment_failed";
          const dunning = await handleSubscriptionTransition(String(rzpOrgId), transition, {
            failureReason: String(entity.error_description || rzpEvent),
            preserveUntilPeriodEnd: transition === "cancelled",
          });
          await markWebhookStatus("processed");
          return NextResponse.json({ success: true, event: rzpEvent, dunning });
        }
        await markWebhookStatus("ignored");
        return NextResponse.json({ received: true, ignored_event: rzpEvent });
      }
      if (rzpEvent !== "payment.captured") {
        await markWebhookStatus("ignored");
        return NextResponse.json({ received: true, ignored_event: rzpEvent });
      }
      const payment = payload.payload?.payment?.entity;
      if (!payment) {
        await markWebhookStatus("failed", "Missing payment entity");
        return NextResponse.json({ error: "Missing payment entity" }, { status: 400 });
      }

      paymentId = payment.id;
      orderId = payment.order_id;
      totalPaise = payment.amount;
      notesOrgId = payment.notes?.organization_id;

      const currency = (payment.currency || "INR").toUpperCase();
      if (currency !== "INR") {
        console.error(`[Billing Webhook] Currency mismatch: Received ${currency}, expected INR`);
        await markWebhookStatus("failed", `Unsupported currency: ${currency}`);
        return NextResponse.json({ error: "Unsupported currency" }, { status: 400 });
      }
    }

    if (!paymentId || !orderId) {
      await markWebhookStatus("failed", "Missing payment or order identifier");
      return NextResponse.json({ error: "Missing payment or order identifier" }, { status: 400 });
    }

    // Check if this payment is for a SaaS Subscription (never reachable via BYO clinic signature)
    const { data: saasOrder } = verifiedViaByo
      ? { data: null }
      : await adminSupabase
      .from("saas_billing_orders")
      .select("id, organization_id, amount_paise, status")
      .eq("provider_order_id", orderId)
      .maybeSingle();

    if (saasOrder) {
      // Exact paise equality verification (prevents <= 0 bypass or tolerance tampering)
      if (!Number.isFinite(totalPaise) || totalPaise <= 0 || totalPaise !== saasOrder.amount_paise) {
        console.error(`[Billing Webhook] SaaS Amount mismatch: Expected ${saasOrder.amount_paise}, received ${totalPaise}`);
        await markWebhookStatus("failed", "PAYMENT_AMOUNT_MISMATCH");
        return NextResponse.json({ error: "PAYMENT_AMOUNT_MISMATCH" }, { status: 400 });
      }

      // Idempotency short-circuit: If order already active/paid, acknowledge webhook safely
      if (saasOrder.status === "paid") {
        await markWebhookStatus("processed");
        return NextResponse.json({ success: true, message: "Order already fulfilled (idempotent)" });
      }

      const { data: activation, error: actError } = await adminSupabase.rpc("activate_saas_subscription", {
        p_provider_order_id: orderId,
        p_provider_payment_id: paymentId,
      });
      if (actError) {
        console.error("[Billing Webhook] SaaS activation failed:", actError);
        await markWebhookStatus("failed", actError.message);
        return NextResponse.json({ error: actError.message }, { status: 400 });
      }
      await revokeReplacedMandateIfNeeded(adminSupabase, saasOrder.organization_id, orderId);
      await notifyPaidSubscriptionInvoiceIfNeeded(adminSupabase, {
        organizationId: saasOrder.organization_id,
        providerOrderId: orderId,
        providerPaymentId: paymentId,
      });
      await markWebhookStatus("processed");
      return NextResponse.json({ success: true, saas_subscription: activation });
    }

    // Check if this payment is for a Patient AI Voice Wallet Top-Up (never reachable via BYO clinic signature)
    const { data: patientWalletTx } = verifiedViaByo
      ? { data: null }
      : await adminSupabase
          .from("patient_voice_wallet_transactions")
          .select("id, account_id, total_paid_paise, status")
          .eq("provider_order_id", orderId)
          .maybeSingle();

    if (patientWalletTx) {
      if (!Number.isFinite(totalPaise) || totalPaise <= 0 || totalPaise !== patientWalletTx.total_paid_paise) {
        console.error(`[Billing Webhook] Patient Wallet Amount mismatch: Expected ${patientWalletTx.total_paid_paise}, received ${totalPaise}`);
        await markWebhookStatus("failed", "PAYMENT_AMOUNT_MISMATCH");
        return NextResponse.json({ error: "PAYMENT_AMOUNT_MISMATCH" }, { status: 400 });
      }
      if (patientWalletTx.status === "completed") {
        await markWebhookStatus("processed");
        return NextResponse.json({ success: true, message: "Patient wallet recharge already credited (idempotent)" });
      }
      const { data: creditedWallet, error: creditErr } = await adminSupabase.rpc("credit_patient_voice_wallet", {
        p_provider_order_id: orderId,
        p_provider_payment_id: paymentId,
      });
      if (creditErr) {
        console.error("[Billing Webhook] Patient wallet credit failed:", creditErr);
        await markWebhookStatus("failed", creditErr.message);
        return NextResponse.json({ error: creditErr.message }, { status: 400 });
      }
      await markWebhookStatus("processed");
      return NextResponse.json({ success: true, patient_wallet: creditedWallet });
    }

    // Check if this payment is for a Patient Appointment Booking (booking_payments)
    const { data: bookingPayOrder } = await adminSupabase
      .from("booking_payments")
      .select("id, organization_id, appointment_id, amount_paise, status")
      .eq("provider_order_id", orderId)
      .maybeSingle();

    if (bookingPayOrder) {
      if (verifiedViaByo && String(bookingPayOrder.organization_id) !== byoOrgId) {
        await markWebhookStatus("failed", "BYO booking organization mismatch");
        return NextResponse.json({ error: "Forbidden webhook scope" }, { status: 403 });
      }
      if (!Number.isFinite(totalPaise) || totalPaise <= 0 || totalPaise !== bookingPayOrder.amount_paise) {
        console.error(`[Billing Webhook] Booking Payment mismatch: Expected ${bookingPayOrder.amount_paise}, received ${totalPaise}`);
        await markWebhookStatus("failed", "PAYMENT_AMOUNT_MISMATCH");
        return NextResponse.json({ error: "PAYMENT_AMOUNT_MISMATCH" }, { status: 400 });
      }
      if (bookingPayOrder.status === "paid") {
        await markWebhookStatus("processed");
        return NextResponse.json({ success: true, message: "Booking payment already confirmed (idempotent)" });
      }
      const { data: bpConfirm, error: bpErr } = await adminSupabase.rpc("confirm_public_payment_by_webhook", {
        p_provider_order_id: orderId,
        p_provider_payment_id: paymentId,
        p_provider: isCashfree ? "cashfree" : "razorpay",
      });
      if (bpErr) {
        console.error("[Billing Webhook] Booking payment confirmation failed:", bpErr);
        await markWebhookStatus("failed", bpErr.message);
        return NextResponse.json({ error: bpErr.message }, { status: 400 });
      }

      const bp = (bpConfirm || {}) as Record<string, any>;
      if (bp.refund_required === true) {
        const refundOutcome = await processBookingRefundForAppointment(adminSupabase, String(bp.appointment_id));
        const { error: lateOpErr } = await adminSupabase.from("operational_events").insert({
          organization_id: bookingPayOrder.organization_id,
          event_source: "booking_payment_webhook",
          severity: "critical",
          error_code: "LATE_PAYMENT_SLOT_CONFLICT_REFUND",
          safe_message: `Patient payment ${paymentId} arrived after 15-min hold expired and all near-term slots for ${bp.doctor_name || "doctor"} were booked. Refund status: ${refundOutcome.status}.`,
          metadata: { booking_reference: bp.booking_reference, payment_id: paymentId, order_id: orderId, refund: refundOutcome },
        });
        if (lateOpErr) {
          console.error("[Billing Webhook] Failed to log late-payment operational_events:", lateOpErr.message);
        }
        await notifyRefundAdmins(adminSupabase, {
          organizationId: bookingPayOrder.organization_id,
          appointmentId: String(bookingPayOrder.appointment_id),
          title: `Refund ${refundOutcome.status === "manual_desk_required" ? "Action" : "Initiated"} (${bp.booking_reference || orderId})`,
          body: `Online payment arrived after hold expiry for ${bp.customer_name || "patient"} (${bp.customer_phone || ""}) with no open slot remaining. Status: ${refundOutcome.status}.`,
        });
        if (bp.customer_phone) {
          await dispatchWhatsAppMessageForOrg(adminSupabase, {
            organizationId: bookingPayOrder.organization_id,
            recipientPhone: String(bp.customer_phone),
            bodyText: `We received your payment for Ref ${bp.booking_reference || orderId}, however the reserved 15-minute slot hold had already expired and the doctor's schedule filled up.\n\nOur clinic desk has been alerted for immediate refund/rescheduling. Reply MENU anytime to pick a new time.`,
            source: "late_payment_conflict_notice",
          }).catch(() => {});
        }
      } else if (bp.found && !bp.already_paid && bp.customer_phone) {
        const siteOrigin = (process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/+$/, "");
        const tz = String(bp.timezone || "Asia/Kolkata");
        const slotFmt = bp.starts_at
          ? new Intl.DateTimeFormat("en-IN", {
              weekday: "long",
              day: "numeric",
              month: "long",
              hour: "numeric",
              minute: "2-digit",
              hour12: true,
              timeZone: tz,
            }).format(new Date(String(bp.starts_at)))
          : "";
        const docLabel = String(bp.doctor_name || "Doctor").replace(/^dr\.?\s*/i, "Dr. ");
        const branchLine = bp.branch_name ? `\nBranch: ${bp.branch_name}` : "";
        const compactAddr = formatCompactBranchAddress(bp.branch_address);
        const addrLine = compactAddr ? `\nAddress: ${compactAddr}` : "";
        const mapsLine = bp.google_maps_url && bp.branch_id ? `\nGoogle Directions: ${siteOrigin}/m/${bp.branch_id}` : "";
        const shortCareUrl = bp.care_pass_short_code
          ? `${siteOrigin}/p/${encodeURIComponent(String(bp.care_pass_short_code))}`
          : await createShortCarePassLink(adminSupabase, {
              organizationId: bookingPayOrder.organization_id,
              phone: String(bp.customer_phone),
              scope: "bookings",
            });
        const careLine = shortCareUrl ? `\nYour Booking Card: ${shortCareUrl}` : "";
        const reassignedNote = bp.reassigned
          ? "\n_(Your original 15-min hold expired before payment completed, so we auto-assigned the next free slot with the same doctor.)_"
          : "";
        const feeLine = formatWhatsappFeeLine({
          feePaise: Number(bp.amount_paise || bookingPayOrder.amount_paise || 0),
          status: "paid",
          paymentMode: String(bp.payment_mode || "full_online"),
        });

        await dispatchWhatsAppMessageForOrg(adminSupabase, {
          organizationId: bookingPayOrder.organization_id,
          recipientPhone: String(bp.customer_phone),
          bodyText: `✅ *Booking Confirmed* — ${bp.customer_name || "Patient"}\n${slotFmt}\n${docLabel}${branchLine}${addrLine}${mapsLine}\n\nBooking Ref: ${bp.booking_reference}\n${feeLine}${reassignedNote}${careLine}\n\nPlease arrive 10 minutes early.`,
          buttons: [
            { id: "2", title: "My bookings" },
            { id: "main_menu", title: "Main menu" },
          ],
          source: "booking_payment_confirmed",
        }).catch(() => {});

        await Promise.all([
          notifyStaffAndDoctorBookingEmail(adminSupabase, {
            organizationId: bookingPayOrder.organization_id,
            appointmentId: String(bp.appointment_id),
            action: "paid",
          }),
          recordOnlineBookingPaymentAlerts(adminSupabase, {
            organizationId: bookingPayOrder.organization_id,
            appointmentId: String(bp.appointment_id),
            paymentId: paymentId || orderId,
            orderId,
            amountPaise: Number(bp.amount_paise || bookingPayOrder.amount_paise || 0),
            bookingReference: String(bp.booking_reference || ""),
            patientName: String(bp.customer_name || "Patient"),
            doctorName: docLabel,
          }),
        ]).catch(() => {});
      }

      await markWebhookStatus("processed");
      return NextResponse.json({ success: true, booking_payment: bpConfirm });
    }

    if (verifiedViaByo) {
      await markWebhookStatus("failed", "BYO signature restricted to booking_payments");
      return NextResponse.json({ error: "Forbidden webhook scope" }, { status: 403 });
    }

    // Otherwise, check if this payment is for Workspace Wallet Top-up (wallet_transactions)
    let organizationId = notesOrgId;
    let basePaise = Math.round(totalPaise / 1.18);
    let gstPaise = totalPaise - basePaise;

    if (orderId) {
      const { data: pendingOrder } = await adminSupabase
        .schema("billing")
        .from("wallet_transactions")
        .select("id, organization_id, amount_paise, gst_amount_paise, status, metadata")
        .eq("razorpay_order_id", orderId)
        .maybeSingle();

      if (pendingOrder) {
        if (pendingOrder.status === "completed") {
          await markWebhookStatus("processed");
          return NextResponse.json({ success: true, message: "Wallet top-up already processed (idempotent)" });
        }
        if (pendingOrder.status !== "pending") {
          await markWebhookStatus("failed", `Wallet order not payable: ${pendingOrder.status}`);
          return NextResponse.json({ error: `Wallet order is not payable (${pendingOrder.status})` }, { status: 409 });
        }
        organizationId = pendingOrder.organization_id;
        const expectedTotalPaise = pendingOrder.metadata?.expected_total_paise || (pendingOrder.amount_paise + (pendingOrder.gst_amount_paise || 0));

        if (totalPaise !== expectedTotalPaise) {
          console.error(`[Billing Webhook] Amount tampering alert: Received ${totalPaise} paise, expected ${expectedTotalPaise} paise`);
          await adminSupabase.from("operational_events").insert({
            organization_id: organizationId,
            event_source: "billing_webhook",
            severity: "critical",
            error_code: "PAYMENT_AMOUNT_MISMATCH",
            safe_message: `Captured payment (${totalPaise} paise) does not match order (${expectedTotalPaise} paise)`,
            metadata: { payment_id: paymentId, order_id: orderId, total_paise: totalPaise, expected: expectedTotalPaise }
          });
          return NextResponse.json({ error: "Payment amount does not match order" }, { status: 400 });
        }
        basePaise = Number(pendingOrder.amount_paise);
        gstPaise = Number(pendingOrder.gst_amount_paise ?? (totalPaise - basePaise));
      } else {
        const isMockAllowed = process.env.ALLOW_MOCK_PAYMENTS === "true" && process.env.NODE_ENV !== "production";
        if (!isMockAllowed) {
          console.error(`[Billing Webhook] Received webhook for unverified order ID: ${orderId}`);
          await adminSupabase.from("operational_events").insert({
            event_source: "billing_webhook",
            severity: "critical",
            error_code: "UNKNOWN_PAYMENT_ORDER",
            safe_message: `Attempted wallet credit for unknown order ${orderId}`,
            metadata: { payment_id: paymentId, order_id: orderId, amount: totalPaise, notes_org_id: notesOrgId }
          });
          return NextResponse.json({ error: "Order not registered or unverified" }, { status: 400 });
        }
      }
    }

    if (!organizationId) {
      console.error("[Billing Webhook] Could not determine tenant organization for payment:", paymentId);
      return NextResponse.json({ error: "Unmapped tenant organization" }, { status: 400 });
    }

    const invoiceNumber = `INV-${new Date().getFullYear()}-${paymentId.slice(-8).toUpperCase()}`;

    const creditResult = await creditWallet(
      organizationId,
      basePaise,
      paymentId,
      orderId,
      gstPaise,
      {
        provider_payment_id: paymentId,
        provider_order_id: orderId,
        gateway: isCashfree ? "cashfree" : "razorpay",
        raw_amount_paise: totalPaise,
        invoice_number: invoiceNumber,
      }
    );

    if (creditResult.transactionId) {
      await adminSupabase
        .schema("billing")
        .from("wallet_transactions")
        .update({ invoice_number: invoiceNumber, status: "completed" })
        .eq("id", creditResult.transactionId);

      await sendGstInvoiceEmailIfNeeded({
        organizationId,
        referenceId: creditResult.transactionId,
        invoiceNumber,
        baseAmountPaise: basePaise,
        gstAmountPaise: gstPaise,
        paymentId,
        orderId,
      }).catch(() => {});
    }

    await markWebhookStatus("processed");
    return NextResponse.json({
      success: true,
      credited: !creditResult.alreadyProcessed,
      balance_inr: creditResult.balanceInr,
      organization_id: organizationId,
      invoice_number: invoiceNumber,
      invoice_url: `/api/billing/invoices/${creditResult.transactionId || invoiceNumber}`,
    });

  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : "Internal server error";
    console.error("[Billing Webhook] Webhook processing exception:", error);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
