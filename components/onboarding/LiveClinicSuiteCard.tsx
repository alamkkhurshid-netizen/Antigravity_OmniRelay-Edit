"use client";

import Image from "next/image";
import { CheckCircle2, Clock3, CreditCard, Mic2, ShieldCheck, Sparkles, Stethoscope, MessageSquare } from "lucide-react";
import {
  ONBOARDING_PLAN_CARDS,
  planIncludesPayments,
  planIncludesVoice,
  planIncludesWhatsapp,
  type OnboardingBillingChoice,
  type OnboardingStepId,
} from "@/lib/onboarding/plan-steps";
import { calculateGeoBundleQuote, normalizePlanId } from "@/lib/billing/subscription";

export function LiveClinicSuiteCard({
  planId,
  billingChoice,
  includeGeoAddon,
  branchCount,
  clinicName,
  category,
  doctorCount,
  paymentSummary,
  whatsappConnected,
  whatsappSkipped,
  voiceBotName,
  voiceReady,
  currentStep,
}: {
  planId: string;
  billingChoice: OnboardingBillingChoice;
  includeGeoAddon: boolean;
  branchCount: number;
  clinicName: string;
  category: string;
  doctorCount: number;
  paymentSummary: string;
  whatsappConnected: boolean;
  whatsappSkipped: boolean;
  voiceBotName: string;
  voiceReady: boolean;
  currentStep: OnboardingStepId;
}) {
  const normalizedPlan = normalizePlanId(planId);
  const planCard = ONBOARDING_PLAN_CARDS.find((c) => c.id === normalizedPlan) ?? ONBOARDING_PLAN_CARDS[0];
  const quote = calculateGeoBundleQuote({
    planId: normalizedPlan,
    includeGeoAddon,
    branchCount,
  });
  const totalWithGst = Math.round((quote.totalBasePaise * 1.18) / 100);
  const displayClinic = clinicName.trim() || "Your Clinic Suite";

  return (
    <aside className="relative flex flex-col justify-between overflow-hidden bg-[#071426] p-6 sm:p-7 text-white lg:min-h-[620px]">
      {/* Subtle SynthyCon Website Brand Ambient Accents */}
      <div aria-hidden="true" className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full bg-[#18bfc5]/15 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -left-16 h-64 w-64 rounded-full bg-[#2e37a4]/25 blur-3xl" />

      <div className="relative z-10 space-y-5">
        <div className="flex items-center justify-between gap-2">
          <Image
            src="/brand/logos/synthycon-logo-reverse.svg"
            alt="SynthyCon"
            width={132}
            height={28}
            className="h-6 w-auto"
          />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#18bfc5]/30 bg-[#18bfc5]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#9decf0]">
            <Sparkles className="size-3" /> Live Preview
          </span>
        </div>

        {/* Figma-Inspired Live-Updating Digital Clinic Identity & Readiness Card */}
        <div className="rounded-2xl border border-white/15 bg-gradient-to-br from-slate-900/95 via-[#0b1c36] to-[#0a233d] p-4 shadow-xl shadow-black/30">
          <div className="flex items-start justify-between gap-2 border-b border-white/10 pb-3">
            <div className="min-w-0">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-teal-300">
                {category || "Healthcare"} · {branchCount} {branchCount === 1 ? "Location" : "Locations"}
              </span>
              <h3 className="mt-1 truncate text-lg font-semibold tracking-tight text-white">
                {displayClinic}
              </h3>
            </div>
            <span className="shrink-0 rounded-lg bg-[#2e37a4] px-2 py-1 text-[10px] font-bold text-white">
              {planCard.name}
            </span>
          </div>

          <ul className="mt-3.5 space-y-2.5 text-xs">
            {normalizedPlan !== "geo_standalone" && (
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-slate-300">
                  <Stethoscope className="size-3.5 text-teal-300 shrink-0" />
                  <span>OPD Roster</span>
                </span>
                {doctorCount > 0 ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                    <CheckCircle2 className="size-3.5" /> {doctorCount} Doctor{doctorCount === 1 ? "" : "s"}
                  </span>
                ) : (
                  <span className="text-slate-400">
                    {currentStep === "doctors" ? "Adding now…" : "Pending"}
                  </span>
                )}
              </li>
            )}

            {planIncludesPayments(normalizedPlan) && (
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-slate-300">
                  <CreditCard className="size-3.5 text-teal-300 shrink-0" />
                  <span>Patient Pay</span>
                </span>
                <span className={`font-semibold truncate max-w-[140px] ${paymentSummary ? "text-emerald-300" : "text-slate-400"}`}>
                  {paymentSummary || (currentStep === "payments" ? "Configuring…" : "Pending")}
                </span>
              </li>
            )}

            {planIncludesVoice(normalizedPlan) && (
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-slate-300">
                  <Mic2 className="size-3.5 text-teal-300 shrink-0" />
                  <span>Voice AI ({voiceBotName || "Maya"})</span>
                </span>
                <span className={`font-semibold ${voiceReady ? "text-emerald-300" : "text-slate-400"}`}>
                  {voiceReady ? "Auto-Ready" : planCard.voiceMinutes > 0 ? `${planCard.voiceMinutes} mins` : "PAYG Flex"}
                </span>
              </li>
            )}

            {planIncludesWhatsapp(normalizedPlan) && (
              <li className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-slate-300">
                  <MessageSquare className="size-3.5 text-teal-300 shrink-0" />
                  <span>WhatsApp Cloud</span>
                </span>
                {whatsappConnected ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-300">
                    <CheckCircle2 className="size-3.5" /> Connected
                  </span>
                ) : whatsappSkipped ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-300">
                    <Clock3 className="size-3" /> Next visit
                  </span>
                ) : (
                  <span className="text-slate-400">0% Markup</span>
                )}
              </li>
            )}
          </ul>

          <div className="mt-4 rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 flex items-center justify-between text-xs">
            <span className="text-slate-300">
              {normalizedPlan === "free"
                ? "Free Forever"
                : billingChoice === "trial_7d"
                  ? "Due Today (7-Day Trial)"
                  : "Monthly Plan (incl. GST)"}
            </span>
            <b className="text-sm font-bold text-white tabular-nums">
              {normalizedPlan === "free"
                ? "₹0"
                : billingChoice === "trial_7d"
                  ? "₹0 (₹1 Auth)"
                  : `₹${totalWithGst.toLocaleString("en-IN")}`}
            </b>
          </div>
        </div>
      </div>

      <div className="relative z-10 mt-6 space-y-2 border-t border-white/10 pt-4 text-xs text-slate-300">
        <div className="flex items-start gap-2">
          <ShieldCheck className="size-4 text-teal-300 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            {normalizedPlan === "free"
              ? "Zero card required. Your clinic profile stays active with full control."
              : billingChoice === "trial_7d"
                ? "Configure your entire clinic first. Verify UPI AutoPay or Card only at the end — cancel free in 1 click before Day 7."
                : "Your clinic suite activates 100% live immediately after final checkout — zero post-setup settings needed."}
          </p>
        </div>
      </div>
    </aside>
  );
}
