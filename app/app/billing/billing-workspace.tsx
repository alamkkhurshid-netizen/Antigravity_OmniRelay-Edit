"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { calculateGeoBundleQuote } from "@/lib/billing/subscription";

type Plan = {
  id: string;
  name: string;
  monthly_price_paise: number;
  max_locations: number;
  max_seats: number;
  conversations_quota: number;
  voice_minutes_quota?: number;
  overage_rate_paise?: number | null;
  features?: Record<string, unknown> | null;
};

export function BillingWorkspace({
  plans,
  currentPlan,
  status,
  isTest,
  business,
  initialIncludeGeo = false,
  initialBranches = 1,
  highlightedPlan,
}: {
  plans: Plan[];
  currentPlan: string | null;
  status: string;
  isTest: boolean;
  business: string;
  initialIncludeGeo?: boolean;
  initialBranches?: number;
  highlightedPlan?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [billingMode, setBillingMode] = useState<"autopay" | "monthly">("autopay");
  const [includeGeoAddon, setIncludeGeoAddon] = useState<boolean>(initialIncludeGeo);
  const [branchCount, setBranchCount] = useState<number>(initialBranches);

  // Verify Cashfree redirect returns (/app/billing?subscription_id=... or ?order_id=...)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const subId = params.get("subscription_id");
    const orderId = params.get("order_id");
    if (!subId && !orderId) return;
    let cancelled = false;
    (async () => {
      setMessage("Verifying Cashfree confirmation…");
      try {
        const res = await fetch("/api/billing/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(subId ? { subscription_id: subId } : { order_id: orderId }),
        });
        const json = (await res.json().catch(() => ({}))) as { error?: string; plan_name?: string };
        if (cancelled) return;
        if (!res.ok) {
          setMessage(json.error || "Could not verify Cashfree payment/mandate yet.");
          return;
        }
        setMessage(subId ? "Cashfree AutoPay mandate verified! Refreshing your workspace…" : "Cashfree payment verified! Refreshing your workspace…");
        const cleanUrl = window.location.pathname;
        window.history.replaceState({}, "", cleanUrl);
        window.setTimeout(() => router.refresh(), 900);
      } catch (err) {
        if (!cancelled) setMessage(err instanceof Error ? err.message : "Verification check failed.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function loadRazorpay(): Promise<void> {
    if ((window as unknown as { Razorpay?: unknown }).Razorpay) return;
    await new Promise<void>((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error("Razorpay checkout could not load"));
      document.head.appendChild(s);
    });
  }

  async function loadCashfree(): Promise<void> {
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

  async function choose(plan: Plan) {
    setBusy(plan.id);
    setMessage("");

    try {
      const response = await fetch("/api/billing/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plan_id: plan.id,
          billing_mode: billingMode,
          include_geo_addon: includeGeoAddon,
          branch_count: branchCount,
        }),
      });
      const order = await response.json();
      if (!response.ok) throw new Error(order.error || "Checkout could not start");

      // --- BRANCH 0: CASHFREE RECURRING SUBSCRIPTION (AUTOPAY) ---
      if (order.gateway === "cashfree_subscription" && (order.subscription_session_id || order.auth_link)) {
        if (order.subscription_session_id) {
          await loadCashfree();
          const CashfreeInit = (window as unknown as {
            Cashfree?: (opts: { mode: string }) => {
              subscriptionsCheckout?: (opts: Record<string, unknown>) => Promise<{ error?: { message?: string } }>;
            };
          }).Cashfree;
          if (CashfreeInit) {
            const cf = CashfreeInit({ mode: order.mode === "sandbox" ? "sandbox" : "production" });
            if (typeof cf.subscriptionsCheckout === "function") {
              const res = await cf.subscriptionsCheckout({
                subsSessionId: order.subscription_session_id,
                redirectTarget: "_self",
              });
              if (res?.error) {
                setMessage(res.error.message || "AutoPay authorization cancelled.");
                setBusy(null);
              }
              return;
            }
          }
        }
        if (order.auth_link) {
          window.location.assign(order.auth_link);
          return;
        }
      }

      // --- BRANCH A: CASHFREE MODAL CHECKOUT ---
      if (order.gateway === "cashfree" || order.payment_session_id) {
        await loadCashfree();
        const CashfreeInit = (window as unknown as { Cashfree?: (opts: { mode: string }) => { checkout: (opts: Record<string, unknown>) => Promise<{ error?: unknown; paymentDetails?: unknown }> } }).Cashfree;
        if (!CashfreeInit) throw new Error("Cashfree checkout is unavailable");

        const cf = CashfreeInit({ mode: order.mode || "production" });
        cf.checkout({
          paymentSessionId: order.payment_session_id,
          redirectTarget: "_modal",
        }).then(async (result) => {
          if (result.error) {
            setBusy(null);
            setMessage("Payment window closed or cancelled.");
            return;
          }

          // Verify with backend
          setMessage("Verifying payment with Cashfree…");
          const verify = await fetch("/api/billing/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ order_id: order.order_id }),
          });
          const confirmed = await verify.json();
          if (!verify.ok) {
            setBusy(null);
            setMessage(confirmed.error || "Payment verification failed");
            return;
          }
          setMessage(`${order.plan_name} is active! Refreshing your workspace…`);
          window.setTimeout(() => router.refresh(), 1000);
        }).catch((err) => {
          setBusy(null);
          setMessage(err instanceof Error ? err.message : "Payment cancelled");
        });
        return;
      }

      // --- BRANCH B: RAZORPAY MODAL CHECKOUT (FALLBACK) ---
      await loadRazorpay();
      const RazorpayConstructor = (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { open: () => void } }).Razorpay;
      if (!RazorpayConstructor) throw new Error("Secure checkout is unavailable");

      new RazorpayConstructor({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        order_id: order.order_id,
        name: "Synthycon",
        description: `${order.plan_name} · one month`,
        theme: { color: "#2E37A4" },
        handler: async (result: unknown) => {
          const verify = await fetch("/api/billing/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(result),
          });
          const confirmed = await verify.json();
          if (!verify.ok) {
            setBusy(null);
            setMessage(confirmed.error || "Payment verification failed");
            return;
          }
          setMessage(`${confirmed.plan_name} is active. Refreshing your workspace…`);
          window.setTimeout(() => router.refresh(), 900);
        },
        modal: { ondismiss: () => setBusy(null) },
      }).open();

    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Checkout could not start");
      setBusy(null);
    }
  }

  return (
    <>
      <div className="billing-mode">
        <div>
          <b>Secure Online Checkout (UPI, Cards, NetBanking)</b>
          <span>Instant automated subscription activation.</span>
        </div>
        <i>LIVE</i>
      </div>

      {/* Dual Billing Mode Choice (Auto-Debit vs Monthly Invoice) */}
      <div className="my-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setBillingMode("autopay")}
          className={`flex flex-col items-start p-4 text-left rounded-xl border-2 transition-all cursor-pointer ${
            billingMode === "autopay"
              ? "border-[#0F766E] bg-teal-50/70 shadow-sm"
              : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">Auto-Debit Renewal</span>
            <span className="text-xs font-bold bg-teal-100 text-[#0F766E] rounded px-2 py-0.5">Recommended</span>
          </div>
          <h4 className="mt-1.5 font-bold text-slate-900">UPI Autopay &amp; Card Mandate</h4>
          <p className="mt-1 text-xs text-slate-600">
            Hassle-free 30-day recurring debit. Zero service interruption for active patient calls.
          </p>
        </button>

        <button
          type="button"
          onClick={() => setBillingMode("monthly")}
          className={`flex flex-col items-start p-4 text-left rounded-xl border-2 transition-all cursor-pointer ${
            billingMode === "monthly"
              ? "border-[#2E37A4] bg-indigo-50/60 shadow-sm"
              : "border-slate-200 bg-white hover:border-slate-300"
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">B2B Accounts</span>
            <span className="text-xs font-bold bg-slate-100 text-slate-700 rounded px-2 py-0.5">3-Day Grace</span>
          </div>
          <h4 className="mt-1.5 font-bold text-slate-900">Pay Monthly (Tax Invoice)</h4>
          <p className="mt-1 text-xs text-slate-600">
            Monthly GST invoice with 3-day grace period. Pay manually via UPI, Cards, Netbanking.
          </p>
        </button>
      </div>

      {message && <div className="billing-message" role="status">{message}</div>}

      {/* Modular AI Search (GEO/AEO) Bundle Add-On Toggle & Multi-Branch Stepper */}
      <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-indigo-200 bg-indigo-50/60 p-4">
        <label className="flex items-start sm:items-center gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={includeGeoAddon}
            onChange={(e) => setIncludeGeoAddon(e.target.checked)}
            className="mt-0.5 sm:mt-0 h-4 w-4 rounded border-slate-300 text-[#2E37A4] focus:ring-[#2E37A4]"
          />
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
              <span>Add AI Search (GEO/AEO) &amp; Google Maps Autopilot</span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                Save ₹1,000–₹1,500/mo vs ₹4,999 Standalone
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Bundled at +₹3,499/mo (Pro) or +₹3,999/mo (CRM/Voice/Hospital): unlocks Weekly ChatGPT/Gemini AI Radar, Zero-PHI GBP Replies &amp; Attribution.
            </p>
          </div>
        </label>

        <div className="flex items-center gap-2.5 shrink-0">
          <span className="text-xs font-semibold text-slate-700">Branches:</span>
          <select
            aria-label="Number of clinic branches"
            value={branchCount}
            onChange={(e) => setBranchCount(Number(e.target.value))}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
          >
            {[1, 2, 3, 4, 5, 8, 10, 15, 25].map((n) => (
              <option key={n} value={n}>
                {n} {n === 1 ? "Branch" : "Branches"}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {plans.map((plan) => {
          const quote = calculateGeoBundleQuote({
            planId: plan.id,
            planBasePaise: plan.monthly_price_paise,
            includeGeoAddon,
            branchCount,
          });
          const hasGeoFeature = Boolean(plan.features?.geo_ai_growth) || quote.includeGeoAddon;
          const isTargetHighlight = highlightedPlan ? plan.id === highlightedPlan : plan.id === currentPlan;
          return (
          <article
            className={`flex flex-col justify-between rounded-2xl border p-5 transition-all ${
              isTargetHighlight
                ? "border-[#2E37A4] bg-[#EEF0FA]/40 shadow-sm ring-1 ring-[#2E37A4]/20"
                : "border-slate-200 bg-white shadow-2xs hover:border-slate-300"
            }`}
            key={plan.id}
          >
            <div>
              <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider ${
                plan.id === currentPlan ? "bg-[#0F766E]/10 text-[#0F766E]" : "bg-slate-100 text-slate-600"
              }`}>
                {plan.id === currentPlan ? `CURRENT · ${status.toUpperCase()}` : "MONTHLY"}
              </span>
              <h3 className="mt-2.5 text-lg font-bold text-slate-900">{plan.name}</h3>
              <div className="mt-2 flex items-baseline gap-1">
                <b className="text-2xl font-extrabold tracking-tight text-slate-900">
                  ₹{(quote.totalBasePaise / 100).toLocaleString("en-IN")}
                </b>
                <small className="text-xs font-medium text-slate-500">/month</small>
              </div>
              {quote.geoAddonPaise > 0 && (
                <div className="mt-1 text-xs font-semibold text-[#2E37A4]">
                  Base ₹{(quote.planBasePaise / 100).toLocaleString("en-IN")} + GEO ₹{(quote.geoAddonPaise / 100).toLocaleString("en-IN")}
                  {quote.extraBranchPaise > 0 ? ` + ${quote.extraBranchCount} extra branch` : ""}
                </div>
              )}
              <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <li>• {Math.max(plan.max_locations, quote.branchCount)} locations · Unlimited doctors</li>
                <li>• {plan.conversations_quota.toLocaleString("en-IN")} WhatsApp convs (0% Meta markup)</li>
                <li>
                  • {(plan.voice_minutes_quota ?? 0) > 0
                    ? `${plan.voice_minutes_quota} Voice AI mins/mo${plan.overage_rate_paise ? ` (₹${(plan.overage_rate_paise / 100).toFixed(2).replace(/\.00$/, "")}/min extra)` : ""}`
                    : plan.id === "payg"
                      ? `24/7 Voice AI PAYG (₹${plan.overage_rate_paise ? (plan.overage_rate_paise / 100).toFixed(2) : "6.50"}/min slab)`
                      : "WhatsApp CRM, Quick Actions & Live Queue"}
                </li>
                <li>• Digital Rx, IAP Vaccines &amp; Complimentary Care Pass</li>
                {Boolean(plan.features?.outbound_voice_recall) && <li>• Day-Before Voice Follow-Ups &amp; 8 AM Morning Brief</li>}
                {Boolean(plan.features?.clinic_copilot) && <li>• Clinic AI Assistant (Copilot) &amp; 13-Lang Visit Notes Scribe</li>}
                {Boolean(plan.features?.admin_watchdog_agent || plan.features?.growth_officer_agent) && (
                  <li>• Admin Watchdog + Growth Officer (14/30/90/180d recalls)</li>
                )}
                {Boolean(plan.features?.google_reviews_enabled) && <li>• Zero-PHI Google Review Engine &amp; QR</li>}
                {hasGeoFeature && <li className="font-semibold text-[#2E37A4]">• AI Search (GEO/AEO) + GBP Autopilot</li>}
                {Boolean(plan.features?.email_campaigns_enabled) && <li>• Broadcasts, Meta CAPI &amp; Branded Email</li>}
              </ul>
            </div>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => choose(plan)}
              className={`mt-5 w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                isTargetHighlight
                  ? "bg-[#2E37A4] text-white hover:bg-[#232a82]"
                  : "border border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100"
              }`}
            >
              {busy === plan.id ? "Opening secure checkout…" : plan.id === currentPlan && status === "active" ? "Renew this plan" : `Choose ${plan.name}`}
            </button>
          </article>
        );
        })}
      </div>
      <p className="text-xs text-slate-500">
        {business} is charged for one month after verified payment.
      </p>
    </>
  );
}
