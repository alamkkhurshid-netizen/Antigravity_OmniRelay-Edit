"use client";

import { CheckCircle2, Sparkles } from "lucide-react";
import {
  ONBOARDING_PLAN_CARDS,
  type OnboardingBillingChoice,
} from "@/lib/onboarding/plan-steps";
import { type SubscriptionPlanId } from "@/lib/billing/subscription";

export function PlanStep({
  selectedPlan,
  billingChoice,
  includeGeoAddon,
  onSelectPlan,
  onChangeBillingChoice,
  onToggleGeoAddon,
  onContinue,
  busy,
}: {
  selectedPlan: SubscriptionPlanId;
  billingChoice: OnboardingBillingChoice;
  includeGeoAddon: boolean;
  onSelectPlan: (planId: SubscriptionPlanId) => void;
  onChangeBillingChoice: (mode: OnboardingBillingChoice) => void;
  onToggleGeoAddon: (val: boolean) => void;
  onContinue: () => void;
  busy: boolean;
}) {
  return (
    <div className="space-y-4">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Step 1 · Plan Selection
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Choose the suite built for your clinic
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          We only ask for the setup your chosen plan uses. You verify payment at the very end.
        </p>
      </div>

      {/* Billing Cycle Choice: 7-Day Trial vs Direct Paid */}
      {selectedPlan !== "free" && (
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1 border border-slate-200/80">
          <button
            type="button"
            onClick={() => onChangeBillingChoice("trial_7d")}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              billingChoice === "trial_7d"
                ? "bg-white text-slate-950 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            7-Day Free Trial (₹0 today)
          </button>
          <button
            type="button"
            onClick={() => onChangeBillingChoice("direct_paid")}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition cursor-pointer ${
              billingChoice === "direct_paid"
                ? "bg-white text-slate-950 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Activate Direct Paid Plan
          </button>
        </div>
      )}

      {/* Plan Grid */}
      <div className="grid max-h-[300px] gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
        {ONBOARDING_PLAN_CARDS.map((card) => {
          const active = selectedPlan === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onSelectPlan(card.id)}
              className={`relative flex flex-col justify-between rounded-xl border-2 p-3 text-left transition cursor-pointer ${
                active
                  ? "border-[#2E37A4] bg-[#EEF0FA]/60 shadow-xs"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <b className="text-sm font-semibold text-slate-900">{card.name}</b>
                  {card.badge ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0F766E] px-2 py-0.5 text-[10px] font-bold text-white">
                      <Sparkles className="size-2.5" /> {card.badge}
                    </span>
                  ) : active ? (
                    <CheckCircle2 className="size-4 text-[#2E37A4] shrink-0" />
                  ) : null}
                </div>
                <div className="mt-1 text-base font-bold text-slate-950 tabular-nums">
                  {card.monthlyInr === 0 ? "₹0" : `₹${card.monthlyInr.toLocaleString("en-IN")}`}
                  <span className="text-[11px] font-medium text-slate-500"> / mo + GST</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-600 leading-snug">{card.summary}</p>
              </div>
            </button>
          );
        })}
      </div>

      {selectedPlan !== "free" && !ONBOARDING_PLAN_CARDS.find((c) => c.id === selectedPlan)?.hasGeo && (
        <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs cursor-pointer hover:border-[#0F766E]/40">
          <input
            type="checkbox"
            checked={includeGeoAddon}
            onChange={(e) => onToggleGeoAddon(e.target.checked)}
            className="mt-0.5 accent-[#0F766E]"
          />
          <span>
            <b className="text-slate-900">Add AI Search (GEO/AEO) Bundle</b>
            <span className="block text-slate-500">
              Rank on ChatGPT, Gemini &amp; Google Maps (saves ₹1,000–₹1,500/mo bundled).
            </span>
          </span>
        </label>
      )}

      <div className="pt-1 flex justify-end">
        <button
          type="button"
          onClick={onContinue}
          disabled={busy}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-[#2E37A4] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#242c8a] transition cursor-pointer disabled:opacity-60"
        >
          Continue with {ONBOARDING_PLAN_CARDS.find((c) => c.id === selectedPlan)?.name} →
        </button>
      </div>
    </div>
  );
}
