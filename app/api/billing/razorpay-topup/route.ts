import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { calculateTopUpWithGst } from "@/lib/billing/deduction-engine";
import { isCashfreeConfigured, createCashfreeOrder } from "@/lib/billing/cashfree";
import { consumeRateLimit } from "@/lib/operations";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!await consumeRateLimit(supabase, "billing_order", 15, 3600)) {
      return NextResponse.json({ error: "Too many wallet top-up attempts. Please try again later." }, { status: 429 });
    }

    const body = await request.json().catch(() => ({}));
    const rawAmount = typeof body?.amount_inr === "number" ? body.amount_inr : NaN;
    const organization_id = typeof body?.organization_id === "string" ? body.organization_id.trim() : "";

    if (!UUID_RE.test(organization_id)) {
      return NextResponse.json({ error: "Valid organization_id is required" }, { status: 400 });
    }
    const gateway = (process.env.PAYMENT_GATEWAY || (isCashfreeConfigured() ? "cashfree" : "razorpay")).toLowerCase();
    const isTestGateway =
      gateway === "cashfree"
        ? (process.env.CASHFREE_MODE || "production").toLowerCase() === "sandbox"
        : (process.env.RAZORPAY_KEY_ID ?? "").startsWith("rzp_test_");
    const minTopupInr = isTestGateway ? 10 : 1000;
    if (!Number.isFinite(rawAmount) || rawAmount < minTopupInr || rawAmount > 500000) {
      return NextResponse.json(
        { error: `Enter a valid top-up amount between ₹${minTopupInr.toLocaleString("en-IN")} and ₹5,00,000` },
        { status: 400 }
      );
    }
    const amount_inr = Math.round(rawAmount * 100) / 100;

    // Verify user is owner/admin of this organization
    const { data: isMember, error: memberError } = await supabase.rpc("is_organization_member", {
      target_organization_id: organization_id,
      minimum_role: "admin",
    });

    if (memberError) {
      console.error("[Billing Topup] Authorization check failed:", memberError);
      return NextResponse.json({ error: "Authorization service unavailable" }, { status: 503 });
    }

    if (!isMember) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    // Calculate official 18% GST breakdown
    const gstBreakdown = calculateTopUpWithGst(amount_inr);

    let providerOrderId = "";
    let paymentSessionId = "";

    // --- BRANCH A: CASHFREE GATEWAY ---
    if (gateway === "cashfree") {
      try {
        const defaultOrigin = (process.env.NEXT_PUBLIC_APP_URL || "https://synthycon.com").replace(/\/+$/, "");
        let appOrigin = defaultOrigin;
        if (process.env.NODE_ENV !== "production") {
          try {
            const reqUrl = new URL(request.url);
            const reqHost = reqUrl.hostname.toLowerCase();
            if (reqHost === "localhost" || reqHost === "127.0.0.1") {
              appOrigin = reqUrl.origin;
            }
          } catch {
            // keep configured origin
          }
        } else {
          try {
            const reqUrl = new URL(request.url);
            const reqHost = reqUrl.hostname.toLowerCase();
            const allowedHosts = new Set(["synthycon.com", "www.synthycon.com", "care.synthycon.com"]);
            try {
              allowedHosts.add(new URL(defaultOrigin).hostname.toLowerCase());
            } catch {
              // ignore malformed defaultOrigin
            }
            if (reqUrl.protocol === "https:" && allowedHosts.has(reqHost)) {
              appOrigin = reqUrl.origin;
            }
          } catch {
            // keep configured origin
          }
        }
        const rawId = `topup_${organization_id.replace(/-/g, "").slice(0, 16)}_${Date.now().toString(36)}`;
        const cfOrder = await createCashfreeOrder({
          orderId: rawId,
          amountInr: gstBreakdown.totalPayableInr,
          customerId: user.id,
          customerEmail: user.email || "billing@synthycon.com",
          returnUrl: `${appOrigin}/app/billing?topup_order_id=${encodeURIComponent(rawId)}`,
          notifyUrl: `${appOrigin}/api/billing/webhook`,
          notes: {
            organization_id,
            base_amount_inr: String(amount_inr),
            gst_amount_inr: String(gstBreakdown.gstAmountInr),
            purpose: "wallet_topup",
          },
        });
        providerOrderId = cfOrder.orderId;
        paymentSessionId = cfOrder.paymentSessionId;
      } catch (cfErr) {
        console.error("[Cashfree Top-up] Order creation failed:", cfErr);
        return NextResponse.json({ error: "Failed to create top-up order with payment gateway." }, { status: 502 });
      }
    } else {
      // --- BRANCH B: RAZORPAY GATEWAY (FALLBACK) ---
      if (process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET) {
        try {
          const auth = Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString("base64");
          const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
            method: "POST",
            headers: {
              "Authorization": `Basic ${auth}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              amount: gstBreakdown.totalPayablePaise,
              currency: "INR",
              receipt: `rcpt_${organization_id.substring(0, 8)}_${Date.now()}`,
              notes: {
                kind: "wallet_topup",
                organization_id,
                base_amount_inr: amount_inr,
                gst_amount_inr: gstBreakdown.gstAmountInr,
              },
            }),
          });

          if (rzpRes.ok) {
            const rzpData = await rzpRes.json();
            providerOrderId = rzpData.id;
          } else {
            const errText = await rzpRes.text();
            console.error("[Razorpay] API order creation failed:", errText);
            return NextResponse.json({ error: "Failed to create payment order with provider" }, { status: 502 });
          }
        } catch (err: unknown) {
          console.error("[Razorpay] Network exception during order creation:", err);
          return NextResponse.json({ error: "Payment gateway network error" }, { status: 502 });
        }
      } else {
        if (process.env.ALLOW_MOCK_PAYMENTS === "true" && process.env.NODE_ENV !== "production") {
          providerOrderId = `order_test_${Math.random().toString(36).substring(2, 15)}`;
        } else {
          return NextResponse.json({ error: "Payment gateway credentials are not configured" }, { status: 500 });
        }
      }
    }

    // Persist pre-registered order to prevent untracked webhook credits (fail closed on failure)
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const adminSupabase = createAdminClient();
    const { error: insertError } = await adminSupabase.schema("billing").from("wallet_transactions").insert({
      organization_id,
      amount_paise: gstBreakdown.baseAmountPaise,
      gst_amount_paise: gstBreakdown.gstAmountPaise,
      transaction_type: "top_up",
      razorpay_order_id: providerOrderId,
      status: "pending",
      metadata: {
        expected_total_paise: gstBreakdown.totalPayablePaise,
        base_amount_inr: amount_inr,
        created_by_user_id: user.id,
        currency: "INR",
        gateway,
      },
    });

    if (insertError) {
      console.error("[Billing Top-up] Failed to pre-register pending transaction row:", insertError);
      return NextResponse.json(
        { error: "Failed to initialize payment order. Please try again." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      gateway,
      mode: (process.env.CASHFREE_MODE || "production").toLowerCase(),
      order_id: providerOrderId,
      payment_session_id: paymentSessionId || undefined,
      amount_inr: gstBreakdown.baseAmountInr,
      gst_inr: gstBreakdown.gstAmountInr,
      total_payable_inr: gstBreakdown.totalPayableInr,
      total_payable_paise: gstBreakdown.totalPayablePaise,
      currency: "INR",
      key_id: gateway === "razorpay" ? process.env.RAZORPAY_KEY_ID : undefined,
    });

  } catch (error) {
    console.error("Top-up order creation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
