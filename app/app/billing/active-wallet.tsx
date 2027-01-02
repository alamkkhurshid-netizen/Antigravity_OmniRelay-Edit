"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CreditCard, Flame, MessageSquare, AlertTriangle, ShieldCheck } from "lucide-react";

type ActiveWalletProps = {
  wallet: { balance_paise: number; warning_threshold_paise: number } | null;
  tier: { tier_name: string; markup_percentage: number } | null;
  organizationId: string;
  isTest?: boolean;
  initialAmount?: number;
  highlightTopup?: boolean;
  topupSource?: string;
};

export function ActiveWallet({
  wallet,
  tier,
  organizationId,
  isTest = false,
  initialAmount,
  highlightTopup = false,
  topupSource,
}: ActiveWalletProps) {
  const router = useRouter();
  const minTopupInr = isTest ? 10 : 1000;
  const resolvedInitial =
    typeof initialAmount === "number" && Number.isFinite(initialAmount) && initialAmount >= minTopupInr && initialAmount <= 500000
      ? Math.round(initialAmount)
      : 1000;
  const [amount, setAmount] = useState<number>(resolvedInitial);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: "error" | "info" } | null>(null);
  const sectionRef = useRef<HTMLDivElement>(null);

  const balance = wallet ? wallet.balance_paise / 100 : 0;
  const isLow = balance < (wallet?.warning_threshold_paise || 50000) / 100;
  const presetAmounts = isTest ? [10, 500, 1000, 5000] : [1000, 2000, 5000, 10000];

  useEffect(() => {
    if (typeof initialAmount === "number" && Number.isFinite(initialAmount) && initialAmount >= minTopupInr && initialAmount <= 500000) {
      setAmount(Math.round(initialAmount));
    }
  }, [initialAmount, minTopupInr]);

  useEffect(() => {
    if (highlightTopup && sectionRef.current) {
      sectionRef.current.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightTopup]);

  async function loadRazorpayScript(): Promise<void> {
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) return;
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Secure checkout could not load"));
      document.head.appendChild(s);
    });
  }

  async function loadCashfreeScript(): Promise<void> {
    if ((window as unknown as { Cashfree?: unknown }).Cashfree) return;
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Cashfree checkout could not load"));
      document.head.appendChild(s);
    });
  }

  const handleTopUp = async () => {
    setLoading(true);
    setNotice(null);
    try {
      const res = await fetch("/api/billing/razorpay-topup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount_inr: amount, organization_id: organizationId }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setNotice({ text: data.error || "Failed to create top-up order.", tone: "error" });
        return;
      }

      if (data.gateway === "cashfree" || data.payment_session_id) {
        await loadCashfreeScript();
        const CashfreeInit = (
          window as unknown as {
            Cashfree?: (opts: { mode: string }) => { checkout: (opts: Record<string, unknown>) => Promise<{ error?: unknown }> };
          }
        ).Cashfree;
        if (!CashfreeInit) {
          setNotice({ text: "Cashfree checkout is unavailable. Please refresh.", tone: "error" });
          return;
        }

        const cf = CashfreeInit({ mode: data.mode || "production" });
        try {
          const result = await cf.checkout({
            paymentSessionId: data.payment_session_id,
            redirectTarget: "_modal",
          });
          if (result?.error) {
            setNotice({ text: "Payment checkout cancelled or returned an error.", tone: "error" });
            return;
          }
          setNotice({
            text: "Checkout closed: verifying payment via gateway webhook. Your wallet balance will update automatically once confirmed.",
            tone: "info",
          });
          router.refresh();
        } catch (err) {
          setNotice({ text: err instanceof Error ? err.message : "Cashfree checkout failed.", tone: "error" });
        }
        return;
      }

      await loadRazorpayScript();
      const RazorpayConstructor = (
        window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }
      ).Razorpay;
      if (!RazorpayConstructor) {
        setNotice({ text: "Secure checkout is unavailable. Please refresh and try again.", tone: "error" });
        return;
      }

      const rzp = new RazorpayConstructor({
        key: data.key_id,
        amount: data.total_payable_paise,
        currency: data.currency || "INR",
        order_id: data.order_id,
        name: "Synthycon Voice & Usage Wallet",
        description: `Prepaid Wallet Top-up (₹${amount})`,
        theme: { color: "#2E37A4" },
        handler: () => {
          setNotice({
            text: "Checkout closed: verifying payment via gateway webhook. Your wallet balance will update automatically once confirmed.",
            tone: "info",
          });
          router.refresh();
        },
        modal: {
          ondismiss: () => setLoading(false),
        },
      });
      rzp.open();
    } catch (e) {
      setNotice({ text: e instanceof Error ? e.message : "Top-up checkout failed.", tone: "error" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      id="wallet-topup-section"
      ref={sectionRef}
      className={`rounded-2xl border bg-white p-6 shadow-xs ${
        highlightTopup ? "border-[#2E37A4] ring-2 ring-[#2E37A4]/20" : "border-slate-200"
      }`}
    >
      {highlightTopup && topupSource === "copilot" && (
        <div className="mb-4 rounded-xl border border-[#2E37A4]/20 bg-[#EEF0FA] px-4 py-2.5 text-xs font-semibold text-[#2E37A4]">
          Ready for UPI recharge: ₹{amount.toLocaleString("en-IN")} is pre-selected (minimum ₹{minTopupInr.toLocaleString("en-IN")}). Click Add ₹{amount.toLocaleString("en-IN")} below to open checkout.
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
            <MessageSquare className="size-5 text-[#0F766E]" />
            AI Voice &amp; Usage Wallet
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Prepaid balance for Maya AI Voice overage minutes. Official Meta WhatsApp API runs with 0% platform markup billed directly by Meta.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
          <ShieldCheck className="size-4 text-[#2E37A4]" />
          <span className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
            {tier?.tier_name || "Starter"} Tier
          </span>
        </div>
      </div>

      {notice && (
        <div
          className={`mb-5 rounded-xl border px-4 py-2.5 text-xs font-semibold ${
            notice.tone === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-blue-200 bg-blue-50 text-blue-800"
          }`}
        >
          {notice.text}
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Balance Card */}
        <div
          className={`relative overflow-hidden rounded-xl border p-5 ${
            isLow ? "border-amber-200 bg-amber-50/60" : "border-slate-200 bg-slate-50"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-xs font-bold uppercase tracking-wider ${isLow ? "text-amber-700" : "text-slate-600"}`}>
              Available Balance
            </span>
            {isLow && <AlertTriangle className="size-4 text-amber-600" />}
          </div>

          <div className="mt-4 flex items-baseline gap-1">
            <b className={`text-2xl font-extrabold tracking-tight ${isLow ? "text-amber-900" : "text-slate-900"}`}>
              ₹{balance.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </b>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {presetAmounts.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setAmount(preset)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  amount === preset
                    ? "bg-[#0F766E] text-white"
                    : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
                }`}
              >
                + ₹{preset.toLocaleString("en-IN")}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleTopUp}
            disabled={loading}
            className="mt-4 w-full flex items-center justify-center gap-2 rounded-lg bg-[#2E37A4] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#232a82] disabled:opacity-70 cursor-pointer"
          >
            <CreditCard className="size-4" />
            {loading ? "Initializing..." : `Add ₹${amount.toLocaleString("en-IN")} to Wallet`}
          </button>
        </div>

        {/* Volume Rewards */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                <Flame className="size-4 text-rose-500" />
                Usage Volume Tier
              </div>
              <span className="text-xs font-bold text-[#0F766E]">
                {tier?.tier_name || "Starter"} ({tier?.markup_percentage ?? 0}% overage tier)
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-600 leading-relaxed">
              Automatic volume rate step-downs based on your clinic&apos;s monthly voice minutes and campaign volume.
            </p>
          </div>

          <div className="mt-4 rounded-lg bg-slate-50 p-3.5 space-y-2 border border-slate-200/70">
            <div className="flex justify-between text-xs font-semibold text-slate-600">
              <span>Starter</span>
              <span>Growth</span>
              <span>Scale</span>
              <span>Enterprise</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full bg-gradient-to-r from-[#0F766E] to-[#2E37A4] transition-all ${
                  tier?.tier_name === "Enterprise"
                    ? "w-full"
                    : tier?.tier_name === "Scale"
                      ? "w-3/4"
                      : tier?.tier_name === "Growth"
                        ? "w-1/2"
                        : "w-1/4"
                }`}
              />
            </div>
            <p className="text-xs text-slate-500 text-center">
              Reach ₹10,000/mo voice volume to unlock Growth tier per-minute savings.
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">Official 18% GST Invoices</span>
            <a
              href="/api/billing/invoices/latest"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-[#2E37A4] hover:underline"
            >
              Download Latest Tax Invoice
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
