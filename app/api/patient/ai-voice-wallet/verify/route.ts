import crypto from "crypto";
import { NextResponse } from "next/server";
import {
  createServiceAdminClient,
  NO_STORE_HEADERS,
  normalizeCanonicalPhone,
  verifyPatientPortalSession,
} from "@/lib/patient/security";
import { getCashfreeOrder, getCashfreeOrderPayments } from "@/lib/billing/cashfree";

const SCOPES = new Set(["bookings", "all", "records"]);

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export async function POST(request: Request) {
  const admin = createServiceAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Service unavailable." }, { status: 503, headers: NO_STORE_HEADERS });
  }

  const session = await verifyPatientPortalSession(request, admin, SCOPES);
  if (!session) {
    return NextResponse.json({ error: "Unauthorized session." }, { status: 401, headers: NO_STORE_HEADERS });
  }
  if (session.forbiddenScope) {
    return NextResponse.json({ error: "Forbidden scope." }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const phone = normalizeCanonicalPhone(session.patient.phone);
  const { data: account } = await admin
    .from("patient_accounts")
    .select("id")
    .eq("phone_e164", phone.e164)
    .maybeSingle();

  if (!account) {
    return NextResponse.json({ error: "Patient account not found." }, { status: 404, headers: NO_STORE_HEADERS });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const cfOrderId = String(body.order_id ?? "").trim();

  if (cfOrderId && !body.razorpay_signature) {
    const { data: tx } = await admin
      .from("patient_voice_wallet_transactions")
      .select("account_id, total_paid_paise")
      .eq("provider_order_id", cfOrderId)
      .maybeSingle();

    if (!tx || tx.account_id !== account.id) {
      return NextResponse.json({ error: "Order does not belong to this patient account." }, { status: 403, headers: NO_STORE_HEADERS });
    }

    const cfOrder = (await getCashfreeOrder(cfOrderId)) as { order_status?: string; order_amount?: number; cf_order_id?: string };
    if (cfOrder.order_status !== "PAID") {
      return NextResponse.json({ error: `Payment not completed (${cfOrder.order_status || "PENDING"})` }, { status: 409, headers: NO_STORE_HEADERS });
    }
    if (Math.abs(Number(cfOrder.order_amount ?? 0) - tx.total_paid_paise / 100) > 0.01) {
      return NextResponse.json({ error: "Payment amount mismatch." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const payments = await getCashfreeOrderPayments(cfOrderId);
    const successPayment = payments.find((p) => p.payment_status === "SUCCESS");
    const paymentId = String(successPayment?.cf_payment_id || cfOrder.cf_order_id || cfOrderId);

    const { data, error } = await admin.rpc("credit_patient_voice_wallet", {
      p_provider_order_id: cfOrderId,
      p_provider_payment_id: paymentId,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
    return NextResponse.json({ ok: true, result: data }, { headers: NO_STORE_HEADERS });
  }

  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) {
    return NextResponse.json({ error: "Razorpay verification not configured." }, { status: 503, headers: NO_STORE_HEADERS });
  }
  const orderId = String(body.razorpay_order_id ?? "");
  const paymentId = String(body.razorpay_payment_id ?? "");
  const signature = String(body.razorpay_signature ?? "");
  const expected = crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest("hex");
  if (!orderId || !paymentId || !safeEqual(expected, signature)) {
    return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  const { data: tx } = await admin
    .from("patient_voice_wallet_transactions")
    .select("account_id, total_paid_paise")
    .eq("provider_order_id", orderId)
    .maybeSingle();

  if (!tx || tx.account_id !== account.id) {
    return NextResponse.json({ error: "Order does not belong to this patient account." }, { status: 403, headers: NO_STORE_HEADERS });
  }

  const rzpAuth = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`;
  const payRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: { Authorization: rzpAuth },
  });
  const rzpPay = (await payRes.json().catch(() => null)) as { status?: string; order_id?: string; amount?: number; currency?: string } | null;
  if (
    !payRes.ok ||
    !rzpPay ||
    rzpPay.status !== "captured" ||
    rzpPay.order_id !== orderId ||
    String(rzpPay.currency || "INR").toUpperCase() !== "INR" ||
    (tx.total_paid_paise && Number(rzpPay.amount) !== Number(tx.total_paid_paise))
  ) {
    return NextResponse.json({ error: "Razorpay has not captured this top-up cleanly yet." }, { status: 402, headers: NO_STORE_HEADERS });
  }

  const { data, error } = await admin.rpc("credit_patient_voice_wallet", {
    p_provider_order_id: orderId,
    p_provider_payment_id: paymentId,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
  return NextResponse.json({ ok: true, result: data }, { headers: NO_STORE_HEADERS });
}
