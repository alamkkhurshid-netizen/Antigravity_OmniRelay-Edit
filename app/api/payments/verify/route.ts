import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { renderPaymentReceiptEmail, resolveEmailSender, sendEmail } from "@/lib/email";

async function signature(message:string,secret:string) {
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const bytes=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(message)));
  return Array.from(bytes).map((value)=>value.toString(16).padStart(2,"0")).join("");
}
function constantTimeEqual(left:string,right:string) {
  if(left.length!==right.length)return false;
  let difference=0;
  for(let i=0;i<left.length;i++)difference|=left.charCodeAt(i)^right.charCodeAt(i);
  return difference===0;
}

export async function POST(request:Request) {
  const keyId=process.env.RAZORPAY_KEY_ID;
  const secret=process.env.RAZORPAY_KEY_SECRET;
  if(!keyId||!secret)return NextResponse.json({error:"Payment verification is not configured"},{status:503});
  try {
    const input=await request.json() as Record<string,unknown>;
    const orderId=String(input.razorpay_order_id??"");
    const paymentId=String(input.razorpay_payment_id??"");
    const received=String(input.razorpay_signature??"");
    if(!orderId||!paymentId||!received)throw new Error("Incomplete Razorpay confirmation");
    const expected=await signature(`${orderId}|${paymentId}`,secret);
    if(!constantTimeEqual(expected,received))throw new Error("Payment signature verification failed");

    // Verify captured payment state and currency directly with Razorpay
    const rzpAuth = `Basic ${btoa(`${keyId}:${secret}`)}`;
    const [orderRes, payRes] = await Promise.all([
      fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, { headers: { Authorization: rzpAuth } }),
      fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, { headers: { Authorization: rzpAuth } }),
    ]);
    const [rzpOrder, rzpPay] = await Promise.all([
      orderRes.json().catch(() => null) as Promise<{ status?: string; amount_paid?: number; currency?: string } | null>,
      payRes.json().catch(() => null) as Promise<{ status?: string; order_id?: string; amount?: number; currency?: string } | null>,
    ]);
    if (
      !orderRes.ok ||
      !payRes.ok ||
      !rzpPay ||
      (rzpPay.status !== "captured" && rzpPay.status !== "authorized") ||
      rzpPay.order_id !== orderId ||
      String(rzpPay.currency || "INR").toUpperCase() !== "INR"
    ) {
      throw new Error("Razorpay has not confirmed this payment yet");
    }

    const admin = createAdminClient();
    const { data: confirmationData, error: rpcErr } = await admin.rpc("confirm_public_payment",{
      p_booking_reference:String(input.booking_reference??""),
      p_manage_token:String(input.manage_token??""),
      p_provider_order_id:orderId,
      p_provider_payment_id:paymentId,
    });
    if (rpcErr || !confirmationData) {
      throw new Error(rpcErr?.message || "Unable to confirm payment");
    }
    const confirmation = confirmationData as Record<string, unknown>;

    // Resolve authoritative email, amount, and clinic directly from DB records
    const appointmentId = String(confirmation.appointment_id ?? "");
    let receiptEmail = "";
    let amountPaise = 0;
    let customerName = "Customer";
    let orgName = "Synthycon Clinic";
    let orgExtra: Record<string, unknown> | null = null;

    if (appointmentId) {
      const [{ data: apptRow }, { data: payRow }] = await Promise.all([
        admin
          .from("appointments")
          .select("customer_email, customer_name, organization:organizations(name, extra)")
          .eq("id", appointmentId)
          .maybeSingle(),
        admin
          .from("booking_payments")
          .select("amount_paise")
          .eq("appointment_id", appointmentId)
          .eq("provider_payment_id", paymentId)
          .maybeSingle(),
      ]);
      if (apptRow) {
        receiptEmail = String(apptRow.customer_email ?? "").trim();
        customerName = String(apptRow.customer_name ?? "Customer");
        const orgObj = Array.isArray((apptRow as any).organization) ? (apptRow as any).organization[0] : (apptRow as any).organization;
        if (orgObj?.name) orgName = String(orgObj.name);
        if (orgObj?.extra && typeof orgObj.extra === "object") orgExtra = orgObj.extra as Record<string, unknown>;
      }
      if (payRow?.amount_paise) {
        amountPaise = Number(payRow.amount_paise);
      }
    }

    if (receiptEmail.includes("@") && amountPaise > 0) {
      const sender = resolveEmailSender({ orgName, orgExtra });
      const rendered = renderPaymentReceiptEmail({
        orgName,
        customerName,
        amountInr: amountPaise / 100,
        paymentId,
        orderId,
        bookingReference: String(input.booking_reference ?? ""),
        paidAtLabel: new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
      });
      void sendEmail({
        from: sender.from,
        replyTo: sender.replyTo,
        to: receiptEmail,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        templateId: "payment_receipt",
      });
    }
    return NextResponse.json(confirmation,{headers:{"Cache-Control":"no-store"}});
  } catch(error) {
    return NextResponse.json({error:error instanceof Error?error.message:"Unable to verify payment"},{status:400,headers:{"Cache-Control":"no-store"}});
  }
}
