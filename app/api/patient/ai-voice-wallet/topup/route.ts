import { NextResponse } from "next/server";
import {
  createServiceAdminClient,
  NO_STORE_HEADERS,
  normalizeCanonicalPhone,
  verifyPatientPortalSession,
} from "@/lib/patient/security";
import { getWalletPackById } from "@/lib/patient/ai-voice-reminders";
import { isCashfreeConfigured, createCashfreeOrder } from "@/lib/billing/cashfree";

const SCOPES = new Set(["bookings", "all", "records"]);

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

  const body = (await request.json().catch(() => ({}))) as { pack_id?: string; return_path?: string };
  const pack = getWalletPackById(body.pack_id);
  if (!pack) {
    return NextResponse.json({ error: "Select a valid wallet recharge pack (starter_99, habit_249, power_499)." }, { status: 400, headers: NO_STORE_HEADERS });
  }
  const safeReturnPath =
    body.return_path === "/patient/v3" || body.return_path === "/patient/v2"
      ? body.return_path
      : "/patient";

  const phone = normalizeCanonicalPhone(session.patient.phone);
  if (!phone.e164) {
    return NextResponse.json({ error: "Verified phone number required." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  let { data: account } = await admin
    .from("patient_accounts")
    .select("id, full_name, phone_e164, email")
    .eq("phone_e164", phone.e164)
    .maybeSingle();

  if (!account) {
    const { data: created } = await admin
      .from("patient_accounts")
      .insert({ phone_e164: phone.e164, full_name: String(session.patient.full_name || "") })
      .select("id, full_name, phone_e164, email")
      .single();
    account = created;
  }
  if (!account) {
    return NextResponse.json({ error: "Patient account unavailable." }, { status: 500, headers: NO_STORE_HEADERS });
  }

  const gstPaise = Math.round(pack.baseAmountPaise * 0.18);
  const totalPayablePaise = pack.baseAmountPaise + gstPaise;
  const gateway = (process.env.PAYMENT_GATEWAY || (isCashfreeConfigured() ? "cashfree" : "razorpay")).toLowerCase();

  let providerOrderId = "";
  let paymentSessionId = "";

  if (gateway === "cashfree") {
    try {
      let appOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/+$/, "");
      try {
        const reqOrigin = new URL(request.url).origin;
        const reqHost = new URL(reqOrigin).hostname.toLowerCase();
        if (
          reqHost === "synthycon.com" ||
          reqHost === "www.synthycon.com" ||
          reqHost === "care.synthycon.com" ||
          reqHost === "localhost" ||
          reqHost === "127.0.0.1" ||
          reqHost.endsWith(".vercel.app")
        ) {
          appOrigin = reqOrigin;
        }
      } catch {
        // keep default
      }
      const orderId = `pw_${account.id.replace(/-/g, "").slice(0, 12)}_${Date.now().toString(36)}`;
      const cfOrder = await createCashfreeOrder({
        orderId,
        amountInr: totalPayablePaise / 100,
        customerId: account.id,
        customerEmail: account.email || "care@synthycon.com",
        customerName: account.full_name || "Care Pass User",
        customerPhone: phone.last10,
        returnUrl: `${appOrigin}${safeReturnPath}?wallet_order_id=${encodeURIComponent(orderId)}`,
        notifyUrl: `${appOrigin}/api/billing/webhook`,
        notes: {
          purpose: "patient_voice_wallet_topup",
          account_id: account.id,
          pack_id: pack.id,
        },
      });
      providerOrderId = cfOrder.orderId;
      paymentSessionId = cfOrder.paymentSessionId;
    } catch (cfErr) {
      return NextResponse.json(
        { error: cfErr instanceof Error ? cfErr.message : "Cashfree order creation failed." },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }
  } else {
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) {
      return NextResponse.json({ error: "Payment gateway is not configured." }, { status: 503, headers: NO_STORE_HEADERS });
    }
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
    const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: totalPayablePaise,
        currency: "INR",
        receipt: `pw_${account.id.slice(0, 8)}_${Date.now().toString(36)}`,
        notes: { purpose: "patient_voice_wallet_topup", account_id: account.id, pack_id: pack.id },
      }),
    });
    const rzpData = (await rzpRes.json().catch(() => null)) as { id?: string; error?: { description?: string } } | null;
    if (!rzpRes.ok || !rzpData?.id) {
      return NextResponse.json(
        { error: rzpData?.error?.description || "Razorpay order failed." },
        { status: 502, headers: NO_STORE_HEADERS }
      );
    }
    providerOrderId = rzpData.id;
  }

  const { error: txErr } = await admin.from("patient_voice_wallet_transactions").insert({
    account_id: account.id,
    tx_type: "recharge",
    amount_paise: pack.baseAmountPaise,
    gst_amount_paise: gstPaise,
    total_paid_paise: totalPayablePaise,
    pack_id: pack.id,
    provider_order_id: providerOrderId,
    status: "pending",
    metadata: { gateway, rate_per_min_paise: pack.ratePerMinPaise },
  });

  if (txErr) {
    return NextResponse.json({ error: txErr.message }, { status: 500, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json(
    {
      gateway,
      mode: (process.env.CASHFREE_MODE || "production").toLowerCase(),
      order_id: providerOrderId,
      payment_session_id: paymentSessionId || undefined,
      key_id: gateway === "razorpay" ? process.env.RAZORPAY_KEY_ID : undefined,
      amount_paise: totalPayablePaise,
      pack_name: pack.name,
    },
    { headers: NO_STORE_HEADERS }
  );
}
