import { NextResponse } from "next/server";
import { createClient as createAdminClient } from "@supabase/supabase-js";
import { getWorkspace } from "@/lib/workspace";
import { supabaseUrl } from "@/lib/supabase/config";
import { getCashfreeOrder, getCashfreeOrderPayments, getCashfreeSubscription } from "@/lib/billing/cashfree";
import { getRazorpaySubscription } from "@/lib/billing/razorpay";
import { notifyPaidSubscriptionInvoiceIfNeeded, revokeReplacedMandateIfNeeded } from "@/lib/billing/mandate-cleanup";

async function hmac(message: string, secret: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
  return Array.from(bytes).map(v => v.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function POST(request: Request) {
  const serviceKey = process.env.SUPABASE_SECRET_KEY;
  if (!serviceKey) return NextResponse.json({ error: "Payment verification service is not configured." }, { status: 503 });

  const { supabase, organization } = await getWorkspace();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  if (!organization) return NextResponse.json({ error: "Workspace not found." }, { status: 409 });

  const body = await request.json().catch(() => ({})) as Record<string, unknown>;
  const admin = createAdminClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // --- BRANCH 0A: CASHFREE SUBSCRIPTION / TRIAL MANDATE ---
  const cfSubId = String(body.subscription_id ?? "");
  if (cfSubId && !body.razorpay_subscription_id) {
    const { data: order } = await admin
      .from("saas_billing_orders")
      .select("id,organization_id,plan_id,metadata")
      .eq("provider_order_id", cfSubId)
      .maybeSingle();

    if (!order || order.organization_id !== organization.id) {
      return NextResponse.json({ error: "This subscription mandate does not belong to your workspace." }, { status: 403 });
    }

    try {
      const cfSub = await getCashfreeSubscription(cfSubId);
      const subDetails = (cfSub.subscription_details || {}) as Record<string, unknown>;
      const st = String(
        subDetails.subscription_status || cfSub.subscription_status || cfSub.status || ""
      ).toUpperCase();
      if (!["ACTIVE", "AUTHENTICATED"].includes(st)) {
        const msg = st === "BANK_APPROVAL_PENDING"
          ? "Bank AutoPay approval is still pending. Please wait a few seconds and tap Retry Verification."
          : `Mandate authorization is not complete yet (status: ${st || "PENDING"}).`;
        return NextResponse.json({ error: msg }, { status: 409 });
      }

      const meta = (order.metadata || {}) as Record<string, unknown>;
      if (meta.trial_mandate === true) {
        const { data: trialData, error: trialErr } = await admin.rpc("set_initial_trial_plan", {
          p_organization_id: organization.id,
          p_plan_id: order.plan_id,
          p_mandate_gateway: "cashfree",
          p_mandate_subscription_id: cfSubId,
          p_branch_count: Number(meta.branch_count || 1),
          p_include_geo_addon: Boolean(meta.include_geo_addon),
        });
        if (trialErr) return NextResponse.json({ error: trialErr.message }, { status: 400 });
        await revokeReplacedMandateIfNeeded(admin, organization.id, cfSubId);
        return NextResponse.json({ ok: true, trial: trialData, mandate_status: "authorized" }, { headers: { "Cache-Control": "no-store" } });
      }

      // Direct Paid subscription requires an active (first cycle captured) status, not merely AUTHENTICATED
      if (st !== "ACTIVE") {
        return NextResponse.json(
          { error: "Subscription mandate authorized; awaiting initial payment capture confirmation from Cashfree." },
          { status: 409 }
        );
      }

      const { data: actData, error: actErr } = await admin.rpc("activate_saas_subscription", {
        p_provider_order_id: cfSubId,
        p_provider_payment_id: `cf_sub_${cfSubId}`,
      });
      if (actErr) return NextResponse.json({ error: actErr.message }, { status: 400 });
      await revokeReplacedMandateIfNeeded(admin, organization.id, cfSubId);
      await notifyPaidSubscriptionInvoiceIfNeeded(admin, {
        organizationId: organization.id,
        providerOrderId: cfSubId,
        providerPaymentId: `cf_sub_${cfSubId}`,
      });
      return NextResponse.json(actData, { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : "Could not verify Cashfree mandate." }, { status: 502 });
    }
  }

  // --- BRANCH 0B: RAZORPAY SUBSCRIPTION / TRIAL MANDATE ---
  const rzpSubId = String(body.razorpay_subscription_id ?? "");
  if (rzpSubId) {
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keySecret) return NextResponse.json({ error: "Razorpay subscription verification is not configured." }, { status: 503 });
    const paymentId = String(body.razorpay_payment_id ?? "");
    const signature = String(body.razorpay_signature ?? "");
    if (!paymentId || !signature) return NextResponse.json({ error: "Incomplete subscription confirmation." }, { status: 400 });
    if (!safeEqual(await hmac(`${paymentId}|${rzpSubId}`, keySecret), signature)) {
      return NextResponse.json({ error: "Subscription signature verification failed." }, { status: 400 });
    }

    const { data: order } = await admin
      .from("saas_billing_orders")
      .select("id,organization_id,plan_id,metadata")
      .eq("provider_order_id", rzpSubId)
      .maybeSingle();

    if (!order || order.organization_id !== organization.id) {
      return NextResponse.json({ error: "This subscription mandate does not belong to your workspace." }, { status: 403 });
    }

    try {
      const rzpSub = await getRazorpaySubscription(rzpSubId);
      const st = String(rzpSub.status || "").toLowerCase();
      if (!["authenticated", "active"].includes(st)) {
        return NextResponse.json({ error: `Razorpay subscription is not authorized yet (status: ${st || "created"}).` }, { status: 409 });
      }

      const meta = (order.metadata || {}) as Record<string, unknown>;
      if (meta.trial_mandate === true) {
        const { data: trialData, error: trialErr } = await admin.rpc("set_initial_trial_plan", {
          p_organization_id: organization.id,
          p_plan_id: order.plan_id,
          p_mandate_gateway: "razorpay",
          p_mandate_subscription_id: rzpSubId,
          p_branch_count: Number(meta.branch_count || 1),
          p_include_geo_addon: Boolean(meta.include_geo_addon),
        });
        if (trialErr) return NextResponse.json({ error: trialErr.message }, { status: 400 });
        await revokeReplacedMandateIfNeeded(admin, organization.id, rzpSubId);
        return NextResponse.json({ ok: true, trial: trialData, mandate_status: "authorized" }, { headers: { "Cache-Control": "no-store" } });
      }

      const keyId = process.env.RAZORPAY_KEY_ID;
      const keySec = process.env.RAZORPAY_KEY_SECRET;
      if (keyId && keySec) {
        const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
          headers: { Authorization: `Basic ${btoa(`${keyId}:${keySec}`)}` },
        });
        const payJson = (await payRes.json().catch(() => ({}))) as { status?: string };
        if (!payRes.ok || payJson.status !== "captured") {
          return NextResponse.json({ error: "Razorpay subscription payment is not captured yet." }, { status: 409 });
        }
      }

      const { data: actData, error: actErr } = await admin.rpc("activate_saas_subscription", {
        p_provider_order_id: rzpSubId,
        p_provider_payment_id: paymentId,
      });
      if (actErr) return NextResponse.json({ error: actErr.message }, { status: 400 });
      await revokeReplacedMandateIfNeeded(admin, organization.id, rzpSubId);
      await notifyPaidSubscriptionInvoiceIfNeeded(admin, {
        organizationId: organization.id,
        providerOrderId: rzpSubId,
        providerPaymentId: paymentId,
      });
      return NextResponse.json(actData, { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      return NextResponse.json({ error: err instanceof Error ? err.message : "Could not verify Razorpay subscription." }, { status: 502 });
    }
  }

  // --- BRANCH A: CASHFREE VERIFICATION ---
  const cfOrderId = String(body.order_id ?? "");
  if (cfOrderId && !body.razorpay_signature) {
    const { data: order } = await admin.from("saas_billing_orders").select("id,organization_id,amount_paise,currency").eq("provider_order_id", cfOrderId).maybeSingle();
    if (!order || order.organization_id !== organization.id) {
      return NextResponse.json({ error: "This order does not belong to your workspace." }, { status: 403 });
    }

    try {
      const cfOrder = await getCashfreeOrder(cfOrderId) as { order_status?: string; order_amount?: number; cf_order_id?: string };
      if (cfOrder.order_status !== "PAID") {
        return NextResponse.json({ error: `Cashfree order is not paid (current status: ${cfOrder.order_status || "UNKNOWN"})` }, { status: 409 });
      }

      const expectedAmount = order.amount_paise / 100;
      if (Math.abs(Number(cfOrder.order_amount ?? 0) - expectedAmount) > 0.01) {
        return NextResponse.json({ error: "Payment amount mismatch." }, { status: 400 });
      }

      // Resolve canonical payment ID from successful payments or order fallback (F-15 alignment)
      const payments = await getCashfreeOrderPayments(cfOrderId);
      const successPayment = payments.find(p => p.payment_status === "SUCCESS");
      const paymentId = String(successPayment?.cf_payment_id || cfOrder.cf_order_id || cfOrderId);

      const { data, error } = await admin.rpc("activate_saas_subscription", {
        p_provider_order_id: cfOrderId,
        p_provider_payment_id: paymentId,
      });

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      await revokeReplacedMandateIfNeeded(admin, organization.id, cfOrderId);
      await notifyPaidSubscriptionInvoiceIfNeeded(admin, {
        organizationId: organization.id,
        providerOrderId: cfOrderId,
        providerPaymentId: paymentId,
      });
      return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
    } catch (cfErr) {
      const msg = cfErr instanceof Error ? cfErr.message : "Failed to verify Cashfree order";
      return NextResponse.json({ error: msg }, { status: 502 });
    }
  }

  // --- BRANCH B: RAZORPAY VERIFICATION (FALLBACK) ---
  const keyId = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !secret) return NextResponse.json({ error: "Razorpay payment verification is not configured." }, { status: 503 });

  const orderId = String(body.razorpay_order_id ?? "");
  const paymentId = String(body.razorpay_payment_id ?? "");
  const signature = String(body.razorpay_signature ?? "");

  if (!orderId || !paymentId || !signature) return NextResponse.json({ error: "Incomplete payment confirmation." }, { status: 400 });
  if (!safeEqual(await hmac(`${orderId}|${paymentId}`, secret), signature)) return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400 });

  const { data: order } = await admin.from("saas_billing_orders").select("organization_id,amount_paise,currency").eq("provider_order_id", orderId).maybeSingle();
  if (!order || order.organization_id !== organization.id) return NextResponse.json({ error: "This payment does not belong to your workspace." }, { status: 403 });

  const auth = `Basic ${btoa(`${keyId}:${secret}`)}`;
  const [orderResponse, paymentResponse] = await Promise.all([
    fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, { headers: { Authorization: auth } }),
    fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, { headers: { Authorization: auth } }),
  ]);
  const [providerOrder, providerPayment] = await Promise.all([orderResponse.json(), paymentResponse.json()]);
  if (!orderResponse.ok || !paymentResponse.ok || providerOrder.status !== "paid" || providerPayment.status !== "captured") {
    return NextResponse.json({ error: "Razorpay has not confirmed a captured payment yet." }, { status: 409 });
  }
  if (Number(providerOrder.amount_paid) !== order.amount_paise || String(providerOrder.currency) !== order.currency) {
    return NextResponse.json({ error: "Payment amount or currency mismatch." }, { status: 400 });
  }
  const { data, error } = await admin.rpc("activate_saas_subscription", { p_provider_order_id: orderId, p_provider_payment_id: paymentId });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await revokeReplacedMandateIfNeeded(admin, organization.id, orderId);
  await notifyPaidSubscriptionInvoiceIfNeeded(admin, {
    organizationId: organization.id,
    providerOrderId: orderId,
    providerPaymentId: paymentId,
  });
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
