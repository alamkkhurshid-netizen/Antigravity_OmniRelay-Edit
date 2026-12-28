"use client";

import { useState } from "react";
import { CheckCircle2, Lock, ShieldCheck, Sparkles } from "lucide-react";
import {
  ONBOARDING_PLAN_CARDS,
  planIncludesPayments,
  planIncludesVoice,
  planIncludesWhatsapp,
  type OnboardingBillingChoice,
} from "@/lib/onboarding/plan-steps";
import { calculateGeoBundleQuote, type SubscriptionPlanId } from "@/lib/billing/subscription";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

export function ActivationStep({
  planId,
  billingChoice,
  includeGeoAddon,
  branchCount,
  clinicName,
  doctorCount,
  paymentSummary,
  whatsappConnected,
  whatsappSkipped,
  voiceReady,
  draftVoice,
  onChangeBillingChoice,
  onActivated,
  onBack,
}: {
  planId: SubscriptionPlanId;
  billingChoice: OnboardingBillingChoice;
  includeGeoAddon: boolean;
  branchCount: number;
  clinicName: string;
  doctorCount: number;
  paymentSummary: string;
  whatsappConnected: boolean;
  whatsappSkipped: boolean;
  voiceReady: boolean;
  draftVoice?: Record<string, unknown>;
  onChangeBillingChoice: (mode: OnboardingBillingChoice) => void;
  onActivated: (meta: { subscriptionId?: string | null; status: "trialing" | "active" }) => void;
  onBack?: () => void;
}) {
  const [gstin, setGstin] = useState("");
  const [showGstin, setShowGstin] = useState(false);
  const [dpaAccepted, setDpaAccepted] = useState(true);
  const [showDpaTerms, setShowDpaTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [autopayInactive, setAutopayInactive] = useState(false);
  const [statusNote, setStatusNote] = useState("");

  const planCard = ONBOARDING_PLAN_CARDS.find((p) => p.id === planId) ?? ONBOARDING_PLAN_CARDS[0];
  const quote = calculateGeoBundleQuote({ planId, includeGeoAddon, branchCount });
  const baseInr = quote.totalBasePaise / 100;
  const gstInr = Math.round(quote.totalBasePaise * 0.18) / 100;
  const totalInr = Math.round((quote.totalBasePaise * 1.18) / 100);
  const [chargeDateLabel] = useState(() =>
    new Intl.DateTimeFormat("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(Date.now() + 7 * 86_400_000))
  );

  async function loadRazorpay(): Promise<void> {
    if (window.Razorpay) return;
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Razorpay checkout could not load."));
      document.head.appendChild(s);
    });
  }

  async function handleActivate() {
    setError("");
    setAutopayInactive(false);
    setStatusNote("");
    if (!dpaAccepted) {
      setError("Please accept the Data Processing Agreement (DPDP Act) & Transactional Messaging Pledge to activate.");
      return;
    }
    setBusy(true);
    const isTrial = billingChoice === "trial_7d";

    try {
      void fetch("/api/kyc", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "accept_dpa" }),
      }).catch(() => null);
      setStatusNote(isTrial ? "Initializing ₹1 refundable UPI / Card AutoPay mandate…" : "Creating secure checkout order…");
      const orderRes = await fetch("/api/billing/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan_id: planId,
          billing_mode: "autopay",
          is_trial: isTrial,
          return_url: "/onboarding?mandate_return=1&subscription_id={subscription_id}",
          gstin: gstin.trim() || undefined,
          include_geo_addon: includeGeoAddon,
          branch_count: branchCount,
        }),
      });
      const order = (await orderRes.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        gateway?: string;
        subscription_session_id?: string;
        auth_link?: string;
        subscription_id?: string;
        key_id?: string;
        order_id?: string;
        amount?: number;
        currency?: string;
        plan_name?: string;
        payment_session_id?: string;
        mode?: string;
        free_activated?: boolean;
      };

      if (!orderRes.ok) {
        setError(order.error || "Could not start billing mandate. Please retry.");
        setAutopayInactive(
          order.code === "AUTOPAY_PROFILE_INACTIVE" ||
            /profile is inactive/i.test(order.error || "")
        );
        setBusy(false);
        setStatusNote("");
        return;
      }

      if (order.free_activated) {
        onActivated({ status: "active" });
        return;
      }

      // Cashfree Subscription checkout via SDK subscriptionsCheckout(subsSessionId) or auth_link redirect
      if (order.gateway === "cashfree_subscription" && (order.subscription_session_id || order.auth_link)) {
        if (order.subscription_session_id) {
          if (!(window as unknown as { Cashfree?: unknown }).Cashfree) {
            await new Promise<void>((resolve, reject) => {
              const s = document.createElement("script");
              s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
              s.async = true;
              s.onload = () => resolve();
              s.onerror = () => reject(new Error("Cashfree checkout SDK could not load."));
              document.head.appendChild(s);
            });
          }
          const CashfreeInit = (
            window as unknown as {
              Cashfree?: (opts: { mode: string }) => {
                subscriptionsCheckout?: (opts: Record<string, unknown>) => Promise<{ error?: { message?: string } }>;
              };
            }
          ).Cashfree;
          if (CashfreeInit) {
            const cf = CashfreeInit({ mode: order.mode === "sandbox" ? "sandbox" : "production" });
            if (typeof cf.subscriptionsCheckout === "function") {
              setStatusNote("Opening secure Cashfree Bank / UPI AutoPay authorization…");
              const res = await cf.subscriptionsCheckout({
                subsSessionId: order.subscription_session_id,
                redirectTarget: "_self",
              });
              if (res?.error) {
                setError(res.error.message || "AutoPay authorization was cancelled or failed.");
                setBusy(false);
                setStatusNote("");
              }
              return;
            }
          }
        }
        if (order.auth_link) {
          setStatusNote("Redirecting to secure Bank / UPI AutoPay authorization…");
          window.location.assign(order.auth_link);
          return;
        }
      }

      // Cashfree Direct Order Modal (Non-trial fallback if Subscriptions unavailable on Cashfree profile)
      if (order.gateway === "cashfree" && order.payment_session_id) {
        if (!(window as unknown as { Cashfree?: unknown }).Cashfree) {
          await new Promise<void>((resolve, reject) => {
            const s = document.createElement("script");
            s.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
            s.async = true;
            s.onload = () => resolve();
            s.onerror = () => reject(new Error("Cashfree checkout could not load."));
            document.head.appendChild(s);
          });
        }
        const CashfreeInit = (
          window as unknown as {
            Cashfree?: (opts: { mode: string }) => {
              checkout: (opts: Record<string, unknown>) => Promise<{ error?: unknown }>;
            };
          }
        ).Cashfree;
        if (!CashfreeInit) throw new Error("Cashfree SDK is unavailable.");
        const cf = CashfreeInit({ mode: order.mode || "production" });
        const result = await cf.checkout({
          paymentSessionId: order.payment_session_id,
          redirectTarget: "_modal",
        });
        if (result.error) {
          setBusy(false);
          setStatusNote("");
          setError("Payment window closed before completion.");
          return;
        }
        const verifyRes = await fetch("/api/billing/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ order_id: order.order_id }),
        });
        const confirmed = (await verifyRes.json().catch(() => ({}))) as { error?: string };
        if (!verifyRes.ok) {
          setError(confirmed.error || "Payment verification failed.");
          setBusy(false);
          return;
        }
        const trialRes = await fetch("/api/onboarding/trial-plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ planId, branchCount, includeGeoAddon, draftVoice }),
        });
        if (!trialRes.ok) {
          const tErr = (await trialRes.json().catch(() => ({}))) as { error?: string };
          setError(tErr.error || "Payment verified, but workspace config save failed. Please retry.");
          setBusy(false);
          return;
        }
        onActivated({ status: "active" });
        return;
      }

      // Razorpay Subscription Mandate OR Order Modal
      if (order.gateway === "razorpay_subscription" || order.gateway === "razorpay") {
        await loadRazorpay();
        if (!window.Razorpay) throw new Error("Razorpay checkout is unavailable.");
        const rzp = new window.Razorpay({
          key: order.key_id,
          ...(order.subscription_id
            ? { subscription_id: order.subscription_id }
            : { order_id: order.order_id, amount: order.amount, currency: order.currency }),
          name: "SynthyCon",
          description: isTrial
            ? `${order.plan_name} · 7-Day Free Trial (₹1 refundable AutoPay auth)`
            : `${order.plan_name} · Monthly Auto-Debit`,
          theme: { color: "#2E37A4" },
          handler: async (rsp: Record<string, unknown>) => {
            try {
              setStatusNote("Confirming mandate & flipping clinic live…");
              const verifyRes = await fetch("/api/billing/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(rsp),
              });
              const confirmed = (await verifyRes.json().catch(() => ({}))) as { error?: string };
              if (!verifyRes.ok) {
                setError(confirmed.error || "Mandate verification failed.");
                setBusy(false);
                setStatusNote("");
                return;
              }
              const trialRes = await fetch("/api/onboarding/trial-plan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  planId,
                  branchCount,
                  includeGeoAddon,
                  draftVoice,
                }),
              });
              if (!trialRes.ok) {
                const tErr = (await trialRes.json().catch(() => ({}))) as { error?: string };
                setError(tErr.error || "Mandate verified, but activating clinic config failed.");
                setBusy(false);
                setStatusNote("");
                return;
              }
              onActivated({
                subscriptionId: order.subscription_id || null,
                status: isTrial ? "trialing" : "active",
              });
            } catch (handlerErr) {
              setError(handlerErr instanceof Error ? handlerErr.message : "Network error confirming mandate.");
              setBusy(false);
              setStatusNote("");
            }
          },
          modal: {
            ondismiss: () => {
              setBusy(false);
              setStatusNote("");
            },
          },
        });
        (rzp as { open: () => void; on?: (event: string, cb: (res: unknown) => void) => void }).on?.("payment.failed", (failRsp: unknown) => {
          const desc = (failRsp as { error?: { description?: string } } | null)?.error?.description;
          setError(desc || "Payment or AutoPay mandate authorization failed.");
          setBusy(false);
          setStatusNote("");
        });
        rzp.open();
        return;
      }

      setError("Unsupported checkout configuration returned by billing gateway.");
      setBusy(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not launch payment verification.");
      setBusy(false);
      setStatusNote("");
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          <Sparkles className="size-3.5" /> Final Step · Go Live
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          {clinicName ? `${clinicName} is ready to launch` : "Your clinic suite is built & ready"}
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          Confirm Card or UPI AutoPay below so zero patient calls or reminders stop when your clinic opens.
        </p>
      </div>

      {/* Built Suite Readiness Summary */}
      <div className="grid gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 text-xs sm:grid-cols-2">
        {planId !== "geo_standalone" && (
          <div className="flex items-center gap-2 text-emerald-950 font-medium">
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
            <span>{doctorCount > 0 ? `${doctorCount} OPD Doctor${doctorCount === 1 ? "" : "s"} Ready` : "Doctors Profile Synced"}</span>
          </div>
        )}
        {planIncludesPayments(planId) && (
          <div className="flex items-center gap-2 text-emerald-950 font-medium">
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
            <span>Patient Pay: {paymentSummary || "Pay at Clinic"}</span>
          </div>
        )}
        {planIncludesVoice(planId) && (
          <div className="flex items-center gap-2 text-emerald-950 font-medium">
            <CheckCircle2 className="size-4 text-emerald-600 shrink-0" />
            <span>{voiceReady ? "Maya Voice AI Configured" : "Maya Voice AI Pre-Scripted"}</span>
          </div>
        )}
        {planIncludesWhatsapp(planId) && (
          <div className="flex items-center gap-2 text-emerald-950 font-medium">
            <CheckCircle2 className={`size-4 shrink-0 ${whatsappConnected ? "text-emerald-600" : "text-amber-600"}`} />
            <span>
              {whatsappConnected
                ? "Official WhatsApp Connected"
                : whatsappSkipped
                  ? "WhatsApp Saved for Next Visit"
                  : "WhatsApp Templates Mapped"}
            </span>
          </div>
        )}
      </div>

      {/* Trial vs Direct Switch */}
      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 border border-slate-200/80">
        <button
          type="button"
          onClick={() => {
            setError("");
            setAutopayInactive(false);
            onChangeBillingChoice("trial_7d");
          }}
          className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
            billingChoice === "trial_7d" ? "bg-white text-slate-950 shadow-xs" : "text-slate-600"
          }`}
        >
          7-Day Free Trial (₹0 today)
        </button>
        <button
          type="button"
          onClick={() => {
            setError("");
            setAutopayInactive(false);
            onChangeBillingChoice("direct_paid");
          }}
          className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
            billingChoice === "direct_paid" ? "bg-white text-slate-950 shadow-xs" : "text-slate-600"
          }`}
        >
          Direct Plan (Start Cycle Today)
        </button>
      </div>

      {/* Pricing + RBI e-Mandate Card */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2.5 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-800">{planCard.name} {includeGeoAddon ? "+ GEO/AEO" : ""}</span>
          <span className="text-slate-600">₹{baseInr.toLocaleString("en-IN")} + ₹{gstInr.toLocaleString("en-IN")} GST</span>
        </div>
        <div className="flex items-center justify-between border-t border-slate-200 pt-2">
          <span className="font-bold text-slate-950">
            {billingChoice === "trial_7d" ? "Due Today (Refundable ₹1 Auth)" : "Total Payable Today (incl. GST)"}
          </span>
          <b className="text-lg font-bold text-[#2E37A4] tabular-nums">
            {billingChoice === "trial_7d" ? "₹0 today" : `₹${totalInr.toLocaleString("en-IN")}`}
          </b>
        </div>
        <p className="text-[11px] text-slate-600 flex items-start gap-1.5">
          <ShieldCheck className="size-3.5 text-[#0F766E] shrink-0 mt-0.5" />
          <span>
            {billingChoice === "trial_7d"
              ? `RBI ₹1 refundable Card / UPI AutoPay verification. Auto-debit of ₹${totalInr.toLocaleString("en-IN")}/mo starts on ${chargeDateLabel} — cancel free anytime in 1 click from Billing.`
              : `Auto-debit of ₹${totalInr.toLocaleString("en-IN")}/mo via UPI AutoPay or Card keeps Voice & WhatsApp live without interruption. Cancel anytime.`}
            {totalInr >= 15000 &&
              " Note: Plans at or above ₹15,000/mo exceed RBI's standard UPI AutoPay ceiling — please use a Debit/Credit Card or eNACH inside checkout."}
          </span>
        </p>

        {!showGstin ? (
          <button
            type="button"
            onClick={() => setShowGstin(true)}
            className="text-[11px] font-semibold text-[#2E37A4] hover:underline cursor-pointer"
          >
            + Add Clinic GSTIN for Tax Invoice
          </button>
        ) : (
          <input
            type="text"
            value={gstin}
            onChange={(e) => setGstin(e.target.value.toUpperCase())}
            placeholder="Optional GSTIN (e.g. 19AABCU9603R1ZM)"
            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs uppercase"
          />
        )}
      </div>

      {/* B2B Clickwrap DPA & Anti-Spam Pledge (Zero Day-1 Friction) */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-2">
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={dpaAccepted}
            onChange={(e) => {
              setDpaAccepted(e.target.checked);
              if (e.target.checked) setError("");
            }}
            className="mt-0.5 size-4 rounded border-slate-300 text-[#2E37A4] focus:ring-[#2E37A4]"
          />
          <span className="text-[11px] leading-relaxed text-slate-700">
            I accept the <b className="text-slate-900">Synthycon Data Processing Agreement (DPDP Act)</b> &amp; confirm transactional/utility WhatsApp &amp; Voice use only (no unsolicited spam). I&apos;ll upload Clinic KYC docs within 7 days to unlock bulk campaigns.{" "}
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                setShowDpaTerms((v) => !v);
              }}
              className="font-semibold text-[#2E37A4] hover:underline cursor-pointer"
            >
              {showDpaTerms ? "Hide Summary" : "View DPA Summary"}
            </button>
          </span>
        </label>
        {showDpaTerms && (
          <div className="rounded-lg bg-slate-50 p-2.5 text-[10.5px] text-slate-600 space-y-1 border border-slate-200/80">
            <p>• <b>Roles (DPDP Act, India):</b> Your clinic is the Data Fiduciary; Synthycon acts strictly as Data Processor.</p>
            <p>• <b>Zero Data Ownership/Trading:</b> Synthycon never sells, shares, or trains public models on your patient records.</p>
            <p>• <b>7-Day KYC Window:</b> Bookings go live immediately; PAN, Medical Council Reg, License &amp; Address Proof unlock bulk outreach.</p>
          </div>
        )}
      </div>

      {statusNote && (
        <p className="rounded-lg bg-[#EEF0FA] px-3 py-2 text-xs font-medium text-[#2E37A4]">{statusNote}</p>
      )}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 space-y-2">
          <p className="font-medium">{error}</p>
          {autopayInactive && billingChoice === "trial_7d" && (
            <button
              type="button"
              onClick={() => {
                setError("");
                setAutopayInactive(false);
                onChangeBillingChoice("direct_paid");
              }}
              className="inline-flex items-center rounded-md bg-white px-2.5 py-1 text-[11px] font-semibold text-[#2E37A4] border border-rose-200 hover:bg-slate-50 cursor-pointer"
            >
              Switch to Direct Plan (Live Cashfree PG Checkout) →
            </button>
          )}
        </div>
      )}

      <div className="flex items-center justify-between pt-1">
        {onBack ? (
          <button type="button" onClick={onBack} disabled={busy} className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
            ← Back
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() => void handleActivate()}
          disabled={busy}
          className="inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-[#2E37A4] px-6 text-sm font-semibold text-white shadow-md shadow-[#2E37A4]/20 hover:bg-[#242c8a] transition cursor-pointer disabled:opacity-60"
        >
          <Lock className="size-4" />
          {busy
            ? "Connecting Gateway…"
            : billingChoice === "trial_7d"
              ? "Verify Card / UPI & Launch Clinic →"
              : `Pay ₹${totalInr.toLocaleString("en-IN")} & Launch Clinic →`}
        </button>
      </div>
    </div>
  );
}
