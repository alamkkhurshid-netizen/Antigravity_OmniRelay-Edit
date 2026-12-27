"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  reference: string;
  clinicName: string;
  doctorName: string;
  serviceName: string;
  slotLabel: string;
  feePaise: number;
  depositPaise: number;
  allowedModes: string[];
  customerName: string;
  customerPhone: string;
  manageToken?: string;
  handoffToken?: string;
};

export function VoicePayCheckoutClient(props: Props) {
  const router = useRouter();
  const onlineModes = props.allowedModes.filter((m) => m === "full_online" || m === "deposit_online");
  const canPayClinic = props.allowedModes.includes("pay_at_location");
  const [selectedMode, setSelectedMode] = useState<string>(onlineModes[0] || "full_online");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upiOrder, setUpiOrder] = useState<{
    upi_uri: string;
    upi_vpa: string;
    upi_merchant_name: string;
    amount: number;
    booking_reference: string;
    manage_token: string;
  } | null>(null);
  const [utr, setUtr] = useState("");
  const [paidInvoiceUrl, setPaidInvoiceUrl] = useState<string | null>(null);

  async function startOnlinePayment() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          existing_booking_reference: props.reference,
          existing_manage_token: props.manageToken || undefined,
          voice_handoff_token: props.handoffToken || undefined,
          selected_payment_mode: selectedMode,
          customer_name: props.customerName,
          customer_phone: props.customerPhone,
        }),
      });
      const order = await res.json();
      if (!res.ok) throw new Error(order?.error || "Could not start payment.");

      if (order.gateway === "upi_direct") {
        setUpiOrder(order);
        setBusy(false);
        return;
      }

      if (order.gateway === "cashfree" && order.payment_session_id && typeof window !== "undefined") {
        if (!(window as any).Cashfree) {
          await new Promise<void>((resolve, reject) => {
            const existing = document.querySelector<HTMLScriptElement>('script[data-omnirelay-cashfree]');
            if (existing) {
              existing.addEventListener("load", () => resolve(), { once: true });
              existing.addEventListener("error", () => reject(new Error("Unable to load Cashfree checkout")), { once: true });
              return;
            }
            const script = document.createElement("script");
            script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
            script.async = true;
            script.dataset.omnirelayCashfree = "true";
            script.onload = () => resolve();
            script.onerror = () => reject(new Error("Unable to load Cashfree checkout"));
            document.head.appendChild(script);
          });
        }
        const CashfreeInit = (window as any).Cashfree as
          | ((opts: { mode: string }) => { checkout: (opts: Record<string, unknown>) => Promise<{ error?: unknown; paymentDetails?: unknown }> })
          | undefined;
        if (!CashfreeInit) throw new Error("Cashfree checkout is unavailable.");
        const cf = CashfreeInit({ mode: order.mode === "sandbox" ? "sandbox" : "production" });
        const cfRes = await cf.checkout({
          paymentSessionId: order.payment_session_id,
          redirectTarget: "_modal",
        });
        if (cfRes?.error) {
          setBusy(false);
          return;
        }
        const vRes = await fetch("/api/payments/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            gateway: "cashfree",
            booking_reference: order.booking_reference,
            manage_token: order.manage_token,
            order_id: order.order_id,
          }),
        });
        const vData = await vRes.json().catch(() => ({}));
        if (!vRes.ok) {
          setError(vData?.error || "Cashfree payment verification failed.");
          setBusy(false);
          return;
        }
        setPaidInvoiceUrl(vData.invoice_url || `/booking/invoice/${order.booking_reference}?token=${order.manage_token}`);
        setBusy(false);
        return;
      }

      if (order.gateway === "razorpay" && typeof window !== "undefined") {
        const script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.onload = () => {
          const Rzp = (window as any).Razorpay;
          const rzp = new Rzp({
            key: order.key_id,
            amount: order.amount,
            currency: order.currency,
            name: props.clinicName,
            description: `${props.serviceName} · ${props.reference}`,
            order_id: order.order_id,
            prefill: { name: props.customerName, contact: props.customerPhone },
            handler: async (resp: Record<string, string>) => {
              const vRes = await fetch("/api/payments/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  booking_reference: order.booking_reference,
                  manage_token: order.manage_token,
                  razorpay_order_id: resp.razorpay_order_id,
                  razorpay_payment_id: resp.razorpay_payment_id,
                  razorpay_signature: resp.razorpay_signature,
                }),
              });
              const vData = await vRes.json();
              if (!vRes.ok) {
                setError(vData?.error || "Payment verification failed.");
                setBusy(false);
                return;
              }
              setPaidInvoiceUrl(vData.invoice_url || `/booking/invoice/${order.booking_reference}?token=${order.manage_token}`);
              setBusy(false);
            },
            modal: { ondismiss: () => setBusy(false) },
          });
          rzp.open();
        };
        document.body.appendChild(script);
        return;
      }

      throw new Error("Please continue payment using Direct UPI or Cashfree checkout.");
    } catch (e: any) {
      setError(e?.message || "Payment error.");
      setBusy(false);
    }
  }

  async function submitUpiUtr() {
    if (!upiOrder) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/payments/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gateway: "upi_direct",
          booking_reference: upiOrder.booking_reference,
          manage_token: upiOrder.manage_token,
          upi_utr: utr.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Invalid UPI UTR");
      setPaidInvoiceUrl(`/booking/invoice/${upiOrder.booking_reference}?token=${upiOrder.manage_token}`);
    } catch (e: any) {
      setError(e?.message || "Could not submit UTR");
    } finally {
      setBusy(false);
    }
  }

  async function switchPayAtClinic() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/public-booking/voice-choice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          booking_reference: props.reference,
          manage_token: props.manageToken || undefined,
          handoff_token: props.handoffToken || undefined,
          choice: "pay_at_clinic",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "Could not confirm Pay at Clinic.");
      router.refresh();
    } catch (e: any) {
      setError(e?.message || "Could not update choice.");
    } finally {
      setBusy(false);
    }
  }

  if (paidInvoiceUrl) {
    return (
      <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
        <h2 className="text-lg font-bold text-emerald-900">Payment Confirmed</h2>
        <p className="mt-1 text-sm text-emerald-800">
          Your WhatsApp confirmation, payment receipt, and Care Pass link are being delivered now.
        </p>
        <a
          href={paidInvoiceUrl}
          className="mt-4 inline-block rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-bold text-white"
        >
          View Receipt / Invoice
        </a>
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-4">
      <div className="space-y-2">
        {onlineModes.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setSelectedMode(m)}
            className={`w-full rounded-xl border p-4 text-left ${selectedMode === m ? "border-teal-600 bg-teal-50/70" : "border-slate-200 bg-white"}`}
          >
            <div className="font-bold text-slate-900">
              {m === "deposit_online"
                ? `Pay Deposit Online — ₹${Math.round(props.depositPaise / 100)}`
                : `Pay Full Online — ₹${Math.round(props.feePaise / 100)}`}
            </div>
            <div className="text-xs text-slate-600">Instant receipt on WhatsApp + priority express check-in</div>
          </button>
        ))}
      </div>

      <button
        type="button"
        disabled={busy}
        onClick={startOnlinePayment}
        className="w-full rounded-xl bg-teal-700 px-5 py-3 text-sm font-bold text-white hover:bg-teal-800 disabled:opacity-50"
      >
        {busy ? "Processing…" : "Complete Secure Payment"}
      </button>

      {upiOrder && (
        <div className="rounded-xl border border-teal-200 bg-teal-50 p-4 space-y-2 text-sm">
          <p className="font-semibold text-slate-900">Pay ₹{Math.round(upiOrder.amount / 100)} to UPI ID: {upiOrder.upi_vpa}</p>
          <a href={upiOrder.upi_uri} className="inline-block rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-bold text-white">
            Open UPI App
          </a>
          <div className="flex gap-2 pt-2">
            <input
              value={utr}
              onChange={(e) => setUtr(e.target.value)}
              placeholder="Enter 12-digit UPI UTR"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={submitUpiUtr}
              disabled={busy || utr.trim().length < 8}
              className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-bold text-white"
            >
              Submit UTR
            </button>
          </div>
        </div>
      )}

      {canPayClinic && (
        <button
          type="button"
          disabled={busy}
          onClick={switchPayAtClinic}
          className="w-full rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          Or Confirm as Pay at Clinic (Pay at desk)
        </button>
      )}

      {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">{error}</p>}
    </div>
  );
}
