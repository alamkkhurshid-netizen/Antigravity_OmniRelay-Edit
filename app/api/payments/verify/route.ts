import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { renderPaymentReceiptEmail, resolveEmailSender, sendEmail } from "@/lib/email";
import { resolveClinicWhatsAppCredentials } from "@/lib/whatsapp/meta-template-sync";

type ClinicPaymentRuntime = {
  configured?: boolean;
  provider?: "razorpay" | "cashfree" | "upi_direct";
  settlement_mode?: "direct_byo" | "platform_split" | "direct_upi";
  status?: "test" | "live";
  public_key_id?: string | null;
  secret_key?: string | null;
};

async function signature(message: string, secret: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message)));
  return Array.from(bytes)
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left.charCodeAt(i) ^ right.charCodeAt(i);
  return difference === 0;
}

export async function POST(request: Request) {
  try {
    const input = (await request.json()) as Record<string, unknown>;
    const bookingReference = String(input.booking_reference ?? "").trim();
    const manageToken = String(input.manage_token ?? "").trim();
    const gatewayHint = String(input.gateway ?? "").trim().toLowerCase();

    const admin = createAdminClient();

    // --- DIRECT CLINIC UPI UTR CONFIRMATION ---
    if (gatewayHint === "upi_direct" || typeof input.upi_utr === "string") {
      const utr = String(input.upi_utr ?? "").trim();
      const { data: upiData, error: upiErr } = await admin.rpc("confirm_public_upi_payment", {
        p_booking_reference: bookingReference,
        p_manage_token: manageToken,
        p_upi_utr: utr,
      });
      if (upiErr || !upiData) {
        throw new Error(upiErr?.message || "Unable to verify UPI reference.");
      }
      const invoiceUrl = `/booking/invoice/${encodeURIComponent(bookingReference)}?token=${encodeURIComponent(manageToken)}`;
      return NextResponse.json({ ...upiData, invoice_url: invoiceUrl }, { headers: { "Cache-Control": "no-store" } });
    }

    const orderId = String(input.razorpay_order_id ?? input.order_id ?? "").trim();
    if (!orderId) {
      return NextResponse.json({ error: "Payment order reference missing." }, { status: 400 });
    }
    const { data: pendingPayment } = await admin
      .from("booking_payments")
      .select("organization_id, provider, settlement_mode, amount_paise, status")
      .eq("provider_order_id", orderId)
      .maybeSingle();

    if (!pendingPayment) {
      return NextResponse.json({ error: "Payment order not found or expired." }, { status: 404 });
    }

    const { data: runtimeRaw } = pendingPayment?.organization_id
      ? await admin.rpc("get_clinic_payment_runtime_config", {
          p_organization_id: pendingPayment.organization_id,
        })
      : { data: null };
    const runtime = (runtimeRaw || {}) as ClinicPaymentRuntime;

    let providerPaymentId = "";
    const activeProvider = pendingPayment?.provider ?? (gatewayHint === "cashfree" ? "cashfree" : "razorpay");
    const activeSettlement = pendingPayment?.settlement_mode ?? runtime.settlement_mode;

    // --- CASHFREE DIRECT / SPLIT VERIFICATION ---
    if (activeProvider === "cashfree") {
      const isDirectByo = activeSettlement === "direct_byo";
      const appId = isDirectByo ? runtime.public_key_id : process.env.CASHFREE_APP_ID;
      const secret = isDirectByo ? runtime.secret_key : process.env.CASHFREE_SECRET_KEY;
      if (!appId || !secret || !orderId) {
        return NextResponse.json({ error: "Cashfree verification credentials unavailable." }, { status: 503 });
      }
      const cfBase = runtime.status === "test" ? "https://sandbox.cashfree.com/pg" : "https://api.cashfree.com/pg";
      const cfPayRes = await fetch(`${cfBase}/orders/${encodeURIComponent(orderId)}/payments`, {
        headers: {
          "x-client-id": appId,
          "x-client-secret": secret,
          "x-api-version": "2023-08-01",
        },
      });
      const cfPayments = (await cfPayRes.json().catch(() => [])) as Array<{
        cf_payment_id?: string | number;
        payment_status?: string;
        payment_amount?: number | string;
        payment_currency?: string;
      }>;
      const successPay = Array.isArray(cfPayments)
        ? cfPayments.find((p) => String(p.payment_status || "").toUpperCase() === "SUCCESS")
        : null;
      if (!cfPayRes.ok || !successPay?.cf_payment_id) {
        throw new Error("Cashfree has not confirmed this payment yet.");
      }
      if (String(successPay.payment_currency || "INR").toUpperCase() !== "INR") {
        throw new Error("Cashfree payment currency mismatch.");
      }
      const paidPaise = Math.round(Number(successPay.payment_amount ?? 0) * 100);
      if (pendingPayment?.amount_paise && paidPaise !== Number(pendingPayment.amount_paise)) {
        throw new Error("Cashfree payment amount mismatch.");
      }
      providerPaymentId = String(successPay.cf_payment_id);
    } else {
      // --- RAZORPAY DIRECT BYO / ROUTE SPLIT VERIFICATION ---
      const isDirectByo = activeSettlement === "direct_byo";
      const keyId = isDirectByo ? runtime.public_key_id : process.env.RAZORPAY_KEY_ID;
      const secret = isDirectByo ? runtime.secret_key : process.env.RAZORPAY_KEY_SECRET;
      if (!keyId || !secret) {
        return NextResponse.json({ error: "Payment verification is not configured" }, { status: 503 });
      }

      const paymentId = String(input.razorpay_payment_id ?? "");
      const received = String(input.razorpay_signature ?? "");
      if (!orderId || !paymentId || !received) throw new Error("Incomplete Razorpay confirmation");
      const expected = await signature(`${orderId}|${paymentId}`, secret);
      if (!constantTimeEqual(expected, received)) throw new Error("Payment signature verification failed");

      const rzpAuth = `Basic ${btoa(`${keyId}:${secret}`)}`;
      const [orderRes, payRes] = await Promise.all([
        fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, {
          headers: { Authorization: rzpAuth },
        }),
        fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
          headers: { Authorization: rzpAuth },
        }),
      ]);
      const [, rzpPay] = await Promise.all([
        orderRes.json().catch(() => null),
        payRes.json().catch(() => null) as Promise<{
          status?: string;
          order_id?: string;
          amount?: number;
          currency?: string;
        } | null>,
      ]);
      if (
        !orderRes.ok ||
        !payRes.ok ||
        !rzpPay ||
        rzpPay.status !== "captured" ||
        rzpPay.order_id !== orderId ||
        String(rzpPay.currency || "INR").toUpperCase() !== "INR" ||
        (pendingPayment?.amount_paise && Number(rzpPay.amount) !== Number(pendingPayment.amount_paise))
      ) {
        throw new Error("Razorpay has not captured this payment cleanly yet");
      }
      providerPaymentId = paymentId;
    }

    const { data: confirmationData, error: rpcErr } = await admin.rpc("confirm_public_payment", {
      p_booking_reference: bookingReference,
      p_manage_token: manageToken,
      p_provider_order_id: orderId,
      p_provider_payment_id: providerPaymentId,
    });
    if (rpcErr || !confirmationData) {
      throw new Error(rpcErr?.message || "Unable to confirm payment");
    }
    const confirmation = confirmationData as Record<string, unknown>;

    const appointmentId = String(confirmation.appointment_id ?? "");
    let receiptEmail = "";
    let amountPaise = 0;
    let customerName = "Customer";
    let customerPhone = "";
    let doctorName = "Clinic Doctor";
    let startsAtIso = String(confirmation.starts_at ?? "");
    let orgId = String(pendingPayment?.organization_id ?? "");
    let paymentMode = "full_online";
    let orgName = "Synthycon Clinic";
    let orgExtra: Record<string, unknown> | null = null;

    if (appointmentId) {
      const [{ data: apptRow }, { data: payRow }] = await Promise.all([
        admin
          .from("appointments")
          .select("organization_id, customer_email, customer_phone, customer_name, starts_at, resource:booking_resources(name), organization:organizations(name, extra)")
          .eq("id", appointmentId)
          .maybeSingle(),
        admin
          .from("booking_payments")
          .select("amount_paise, payment_mode")
          .eq("appointment_id", appointmentId)
          .eq("provider_payment_id", providerPaymentId)
          .maybeSingle(),
      ]);
      if (apptRow) {
        orgId = orgId || String((apptRow as any).organization_id ?? "");
        receiptEmail = String(apptRow.customer_email ?? "").trim();
        customerPhone = String((apptRow as any).customer_phone ?? "").trim();
        customerName = String(apptRow.customer_name ?? "Customer");
        if ((apptRow as any).starts_at) startsAtIso = String((apptRow as any).starts_at);
        const docObj = Array.isArray((apptRow as any).resource) ? (apptRow as any).resource[0] : (apptRow as any).resource;
        if (docObj?.name) doctorName = String(docObj.name).replace(/^Dr\.?\s+/i, "");
        const orgObj = Array.isArray((apptRow as any).organization)
          ? (apptRow as any).organization[0]
          : (apptRow as any).organization;
        if (orgObj?.name) orgName = String(orgObj.name);
        if (orgObj?.extra && typeof orgObj.extra === "object")
          orgExtra = orgObj.extra as Record<string, unknown>;
      }
      if (payRow?.amount_paise) {
        amountPaise = Number(payRow.amount_paise);
        if ((payRow as any).payment_mode) paymentMode = String((payRow as any).payment_mode);
      }
    }

    const siteBase = (process.env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/$/, "");
    const invoiceUrl = bookingReference && manageToken
      ? `${siteBase}/booking/invoice/${encodeURIComponent(bookingReference)}?token=${encodeURIComponent(manageToken)}`
      : undefined;

    const pendingDispatches: Promise<unknown>[] = [];

    if (receiptEmail.includes("@") && amountPaise > 0) {
      const sender = resolveEmailSender({ orgName, orgExtra });
      const rendered = renderPaymentReceiptEmail({
        orgName,
        customerName,
        amountInr: amountPaise / 100,
        paymentId: providerPaymentId,
        orderId,
        bookingReference,
        paidAtLabel: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        invoiceUrl,
      });
      pendingDispatches.push(
        sendEmail({
          from: sender.from,
          replyTo: sender.replyTo,
          to: receiptEmail,
          subject: rendered.subject,
          html: rendered.html,
          text: rendered.text,
          templateId: "payment_receipt",
        }).catch(() => null)
      );
    }

    // Dispatch omnirelay_payment_confirmation on WhatsApp when phone & credentials exist
    if (orgId && customerPhone && amountPaise > 0) {
      pendingDispatches.push(
        (async () => {
          try {
            const creds = await resolveClinicWhatsAppCredentials(admin, orgId);
            if (!creds?.phoneNumberId || !creds?.accessToken) return;
            let waDigits = customerPhone.replace(/\D/g, "");
            if (waDigits.length === 10) waDigits = `91${waDigits}`;
            if (waDigits.length === 11 && waDigits.startsWith("0")) waDigits = `91${waDigits.slice(1)}`;
            if (waDigits.length < 11) return;

            const amountDisplay = String(Math.round(amountPaise / 100));
            const statusDisplay = paymentMode === "deposit_online" ? "Deposit received (Verified)" : "Full payment received";
            const apptLabel = startsAtIso
              ? new Intl.DateTimeFormat("en-IN", {
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                  hour12: true,
                  timeZone: "Asia/Kolkata",
                }).format(new Date(startsAtIso))
              : "Scheduled slot";

            await fetch(`https://graph.facebook.com/${creds.graphVersion}/${creds.phoneNumberId}/messages`, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${creds.accessToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({
                messaging_product: "whatsapp",
                recipient_type: "individual",
                to: waDigits,
                type: "template",
                template: {
                  name: "omnirelay_payment_confirmation",
                  language: { code: "en" },
                  components: [
                    {
                      type: "body",
                      parameters: [
                        { type: "text", text: customerName },
                        { type: "text", text: amountDisplay },
                        { type: "text", text: doctorName },
                        { type: "text", text: statusDisplay },
                        { type: "text", text: apptLabel },
                        { type: "text", text: bookingReference || "CONFIRMED" },
                        { type: "text", text: providerPaymentId },
                      ],
                    },
                  ],
                },
              }),
              signal: AbortSignal.timeout(5000),
            });
          } catch {
            // non-blocking WhatsApp payment confirmation
          }
        })()
      );
    }

    if (pendingDispatches.length > 0) {
      await Promise.allSettled(pendingDispatches);
    }

    return NextResponse.json({ ...confirmation, invoice_url: invoiceUrl }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unable to verify payment" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
