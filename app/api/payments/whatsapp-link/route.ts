import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { createExpressBookingPaymentLink } from "@/lib/billing/booking-payment-link";

function constantTimeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Internal endpoint allowing Supabase Edge Functions (whatsapp-booking-concierge)
 * to generate a direct 1-tap Cashfree Payment Link for an already-created handoff hold.
 */
export async function POST(request: Request) {
  const authHeader = request.headers.get("authorization") || "";
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  const allowedKeys = [
    process.env.SUPABASE_SECRET_KEY,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    process.env.CRON_SECRET,
  ].filter((k): k is string => Boolean(k && k.trim().length > 12));

  if (!token || !allowedKeys.some((k) => constantTimeMatch(token, k.trim()))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    organization_id?: string;
    booking_reference?: string;
    manage_token?: string;
    amount_paise?: number;
    customer_name?: string;
    customer_phone?: string;
    customer_email?: string;
    doctor_name?: string;
    payment_mode?: string;
  };

  if (!body.organization_id || !body.booking_reference || !body.manage_token) {
    return NextResponse.json({ error: "Missing booking reference payload" }, { status: 400 });
  }

  const admin = createAdminClient();
  const linkResult = await createExpressBookingPaymentLink(admin, {
    organizationId: body.organization_id,
    bookingReference: body.booking_reference,
    manageToken: body.manage_token,
    amountPaise: Number(body.amount_paise || 0),
    customerName: body.customer_name || "Patient",
    customerPhone: body.customer_phone || "9999999999",
    customerEmail: body.customer_email || null,
    doctorName: body.doctor_name || null,
    paymentMode: body.payment_mode || "full_online",
  });

  return NextResponse.json(linkResult, { headers: { "Cache-Control": "no-store" } });
}
