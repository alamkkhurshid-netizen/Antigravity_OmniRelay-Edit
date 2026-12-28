import type { SupabaseClient } from "@supabase/supabase-js";
import { cancelCashfreeSubscription } from "@/lib/billing/cashfree";
import { cancelRazorpaySubscription } from "@/lib/billing/razorpay";
import { sendGstInvoiceEmailIfNeeded } from "@/lib/billing/alerts";

/**
 * Safely cancels any prior recurring AutoPay mandate ONLY AFTER the replacement subscription/order
 * has been verified and activated. Prevents killing an active mandate if a clinic abandons checkout.
 */
export async function revokeReplacedMandateIfNeeded(
  admin: SupabaseClient,
  organizationId: string,
  newProviderOrderId: string
): Promise<{ revokedId?: string; skipped?: boolean; warning?: string }> {
  try {
    const { data: order } = await admin
      .from("saas_billing_orders")
      .select("id, metadata")
      .eq("provider_order_id", newProviderOrderId)
      .maybeSingle();

    const meta = (order?.metadata || {}) as Record<string, unknown>;
    const oldSubId = typeof meta.replaces_subscription_id === "string" ? meta.replaces_subscription_id.trim() : "";
    const oldGateway = typeof meta.replaces_gateway === "string" ? meta.replaces_gateway.toLowerCase() : "";

    if (!oldSubId || oldSubId === newProviderOrderId) {
      return { skipped: true };
    }

    try {
      if (oldGateway === "razorpay" || oldSubId.startsWith("sub_") === false) {
        if (oldGateway === "razorpay") {
          await cancelRazorpaySubscription(oldSubId, true);
        } else {
          await cancelCashfreeSubscription(oldSubId);
        }
      } else {
        await cancelCashfreeSubscription(oldSubId);
      }
      return { revokedId: oldSubId };
    } catch (gwErr) {
      const msg = gwErr instanceof Error ? gwErr.message : String(gwErr);
      if (/already\s*cancel|cancelled|not found/i.test(msg)) {
        return { revokedId: oldSubId, skipped: true };
      }
      await admin.from("operational_events").insert({
        organization_id: organizationId,
        event_source: "mandate_switch_cleanup",
        severity: "warning",
        error_code: "OLD_MANDATE_CANCEL_DEFERRED",
        safe_message: `Could not auto-cancel prior AutoPay mandate ${oldSubId} after switching to ${newProviderOrderId}: ${msg}`,
        metadata: { old_subscription_id: oldSubId, new_provider_order_id: newProviderOrderId, gateway: oldGateway },
      });
      return { warning: msg };
    }
  } catch (err) {
    return { warning: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Finds the paid SaaS order + generated saas_invoices record and dispatches the GST Tax Invoice email
 * (deduplicated idempotently in operational_events).
 */
export async function notifyPaidSubscriptionInvoiceIfNeeded(
  admin: SupabaseClient,
  params: {
    organizationId: string;
    providerOrderId: string;
    providerPaymentId?: string | null;
  }
): Promise<{ sent: boolean }> {
  try {
    let orderQuery = admin
      .from("saas_billing_orders")
      .select("id, organization_id, plan_id, amount_paise, base_amount_paise, gst_amount_paise, customer_gstin, provider_order_id, provider_payment_id, metadata")
      .eq("organization_id", params.organizationId)
      .eq("status", "paid");

    if (params.providerPaymentId && !params.providerPaymentId.startsWith("cf_sub_")) {
      orderQuery = orderQuery.or(`provider_payment_id.eq.${params.providerPaymentId},provider_order_id.eq.${params.providerOrderId}`);
    } else {
      orderQuery = orderQuery.eq("provider_order_id", params.providerOrderId);
    }

    const { data: paidOrder } = await orderQuery.order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!paidOrder) return { sent: false };

    const meta = (paidOrder.metadata || {}) as Record<string, unknown>;
    const payId = String(paidOrder.provider_payment_id || params.providerPaymentId || "").trim();
    if (meta.trial_mandate === true && !payId) {
      // ₹0 7-day trial mandate authorization — do not emit a paid tax invoice
      return { sent: false };
    }

    const { data: inv } = await admin
      .from("saas_invoices")
      .select("id, invoice_number, subtotal_paise, tax_paise")
      .eq("billing_order_id", paidOrder.id)
      .maybeSingle();

    const basePaise = inv?.subtotal_paise ?? paidOrder.base_amount_paise ?? Math.round((paidOrder.amount_paise || 0) / 1.18);
    const gstPaise = inv?.tax_paise ?? paidOrder.gst_amount_paise ?? Math.max(0, (paidOrder.amount_paise || 0) - basePaise);
    const invoiceNumber =
      inv?.invoice_number ||
      `SYN-${new Date().toISOString().slice(0, 7).replace("-", "")}-${paidOrder.id.slice(0, 8).toUpperCase()}`;

    return await sendGstInvoiceEmailIfNeeded({
      organizationId: params.organizationId,
      referenceId: paidOrder.id,
      invoiceNumber,
      baseAmountPaise: basePaise,
      gstAmountPaise: gstPaise,
      paymentId: payId || paidOrder.id,
      orderId: paidOrder.provider_order_id,
      customerGstin: paidOrder.customer_gstin,
      description: `Synthycon SaaS Subscription — ${String(paidOrder.plan_id || "SaaS Plan").replaceAll("_", " ").toUpperCase()}`,
      sacCode: "998314",
    });
  } catch {
    return { sent: false };
  }
}
