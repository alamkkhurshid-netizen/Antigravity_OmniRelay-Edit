"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgePercent,
  CheckCircle2,
  FileText,
  MessageCircle,
  PhoneCall,
  SlidersHorizontal,
  Sparkles,
  Star,
  Users,
} from "lucide-react";

type TierDef = {
  id: string;
  name: string;
  monthlyInr: number;
  includedMins: number;
  overagePerMin: number;
  includesReviews: boolean;
  includesVoice: boolean;
  summary: string;
};

const TIERS: TierDef[] = [
  {
    id: "starter",
    name: "Clinic Core",
    monthlyInr: 999,
    includedMins: 0,
    overagePerMin: 0,
    includesReviews: false,
    includesVoice: false,
    summary: "Unlimited doctors, Quick Actions, Live Queue, Digital Rx, Vaccines, Care Pass & 0% WABA CRM",
  },
  {
    id: "payg",
    name: "Voice Flex (PAYG)",
    monthlyInr: 1499,
    includedMins: 0,
    overagePerMin: 6.5,
    includesReviews: false,
    includesVoice: true,
    summary: "Everything in Clinic Core + 24/7 Voice AI & Missed-Call Recovery via PAYG slabs (₹6.50 / ₹5.99 / ₹5.49 per min)",
  },
  {
    id: "voice_starter",
    name: "Voice Starter",
    monthlyInr: 2999,
    includedMins: 150,
    overagePerMin: 6,
    includesReviews: false,
    includesVoice: true,
    summary: "150 Voice AI mins/mo + Day-Before Follow-Ups, 8 AM Brief, Capped Copilot/Scribe & 0% WABA",
  },
  {
    id: "pro_growth",
    name: "Pro Growth Suite",
    monthlyInr: 4999,
    includedMins: 300,
    overagePerMin: 6,
    includesReviews: true,
    includesVoice: true,
    summary: "300 Voice AI mins/mo + Full 13-Lang Scribe, Admin & Growth Agents, 5★ Google Review Engine & Broadcasts",
  },
  {
    id: "hospital",
    name: "Hospital & Multi-Branch",
    monthlyInr: 14999,
    includedMins: 1000,
    overagePerMin: 5.5,
    includesReviews: true,
    includesVoice: true,
    summary: "1,000 Voice AI mins/mo + Up to 25 Branches, 50+ Rosters, Executive Rollups & Dedicated Onboarding",
  },
];

// Official Meta India pass-through reference rates (0% Synthycon markup)
const META_UTILITY_INR = 0.12;
const META_MARKETING_INR = 0.78;

export function PatientJourneySimulator({
  variant = "light",
}: {
  variant?: "light" | "warm";
}) {
  const [monthlyWalkins, setMonthlyWalkins] = useState(450);
  const [enableInboundVoice, setEnableInboundVoice] = useState(true);
  const [enableFollowUpVoice, setEnableFollowUpVoice] = useState(true);
  const [enableWhatsAppRxCarePass, setEnableWhatsAppRxCarePass] = useState(true);
  const [enableReviewsGrowth, setEnableReviewsGrowth] = useState(true);
  const [enableRecallBroadcast, setEnableRecallBroadcast] = useState(false);

  const calc = useMemo(() => {
    // Per-patient voice & Meta activity breakdown aligned with shipped automations:
    // - Inbound AI receptionist: ~35% of monthly OPD flow @ ~1.15 min/call
    // - MoM follow-up, lab-prep & vaccine recall AI calls + missed-call recovery: ~40% of visits @ ~1.15 min/call
    const inboundMins = enableInboundVoice ? Math.round(monthlyWalkins * 0.35 * 1.15) : 0;
    const followUpVoiceMins = enableFollowUpVoice ? Math.round(monthlyWalkins * 0.4 * 1.15) : 0;
    const totalVoiceMins = inboundMins + followUpVoiceMins;

    // Meta pass-through WhatsApp utility templates (0% Synthycon markup):
    // - Core booking + Rx loop: Confirmation (1x) + T-24h (1x) + T-2h (1x) + Digital Rx / Care Pass (1x) = 4x/visit
    // - MoM follow-up & queue/delay nudges: ~0.4x/visit when follow-up automation is active
    // - Admin & Growth lifecycle (ADM-2/3 drop-off recovery, GRW-2 win-back, GRW-5/6 lab/vitals recall): ~0.55x/visit
    const coreBookingWaCount = enableWhatsAppRxCarePass ? monthlyWalkins * 4 : 0;
    const followUpWaCount = enableFollowUpVoice ? Math.round(monthlyWalkins * 0.4) : 0;
    const growthAdminWaCount = enableReviewsGrowth ? Math.round(monthlyWalkins * 0.55) : 0;
    const utilityTemplatesCount = coreBookingWaCount + followUpWaCount + growthAdminWaCount;

    // Longitudinal Day 14/30/90/180 check-ins (GRW-1) & consented wellness camp broadcasts
    const marketingTemplatesCount = enableRecallBroadcast ? Math.round(monthlyWalkins * 0.35) : 0;

    const directMetaInr =
      utilityTemplatesCount * META_UTILITY_INR + marketingTemplatesCount * META_MARKETING_INR;

    // Pick lowest total monthly cost Synthycon tier matching required capabilities & voice mins
    const candidateTiers = TIERS.filter((t) => {
      if (totalVoiceMins > 0 && !t.includesVoice) return false;
      return true;
    }).map((t) => {
      let synthyconMonthlyInr = t.monthlyInr;
      let overageMins = 0;
      if (t.id === "payg") {
        // Cumulative progressive PAYG voice slabs on top of ₹1,499/mo Voice Flex base
        overageMins = totalVoiceMins;
        const tier1 = Math.min(totalVoiceMins, 250) * 6.5;
        const tier2 = Math.min(Math.max(0, totalVoiceMins - 250), 250) * 5.99;
        const tier3 = Math.max(0, totalVoiceMins - 500) * 5.49;
        synthyconMonthlyInr = Math.round(t.monthlyInr + tier1 + tier2 + tier3);
      } else {
        overageMins = t.includesVoice ? Math.max(0, totalVoiceMins - t.includedMins) : 0;
        synthyconMonthlyInr = t.monthlyInr + overageMins * t.overagePerMin;
      }
      return { tier: t, overageMins, synthyconMonthlyInr };
    });

    // Enforce Pro Growth+ when Admin/Growth Agents & 5-Star Google Review Engine are selected
    const preferredPool =
      totalVoiceMins === 0 && !enableReviewsGrowth
        ? candidateTiers.filter((c) => c.tier.id === "starter")
        : enableReviewsGrowth
        ? candidateTiers.filter((c) => c.tier.includesReviews)
        : candidateTiers.filter((c) => c.tier.includesVoice);

    const pool = preferredPool.length > 0 ? preferredPool : candidateTiers;
    const recommended = pool.reduce((best, curr) =>
      curr.synthyconMonthlyInr < best.synthyconMonthlyInr ? curr : best
    );

    const totalCombinedInr = recommended.synthyconMonthlyInr + directMetaInr;
    const perPatientInr = monthlyWalkins > 0 ? totalCombinedInr / monthlyWalkins : 0;
    const perPatientMetaOnlyInr = monthlyWalkins > 0 ? directMetaInr / monthlyWalkins : 0;

    return {
      inboundMins,
      followUpVoiceMins,
      totalVoiceMins,
      coreBookingWaCount,
      followUpWaCount,
      growthAdminWaCount,
      utilityTemplatesCount,
      marketingTemplatesCount,
      directMetaInr,
      recommended,
      totalCombinedInr,
      perPatientInr,
      perPatientMetaOnlyInr,
    };
  }, [
    monthlyWalkins,
    enableInboundVoice,
    enableFollowUpVoice,
    enableWhatsAppRxCarePass,
    enableReviewsGrowth,
    enableRecallBroadcast,
  ]);

  const cardBg = variant === "warm" ? "bg-white border-[#E8E1D5]" : "bg-white border-gray-200/90";
  const accentText = variant === "warm" ? "text-[#F97316]" : "text-[#0F766E]";
  const accentBg =
    variant === "warm"
      ? "bg-[#F97316] hover:bg-[#EA580C]"
      : "bg-[#4F46E5] hover:bg-[#4338CA]";

  return (
    <div id="simulator" className={`rounded-3xl border ${cardBg} shadow-sm p-6 sm:p-8`}>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-6">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            <BadgePercent className="w-3.5 h-3.5 text-emerald-600" />
            0% WhatsApp API Markup · Charges as per Meta
          </span>
          <h3 className="mt-3 text-2xl font-extrabold text-[#0B1F3A] tracking-tight">
            Patient Journey Plan &amp; Monthly Cost Simulator
          </h3>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">
            Enter your monthly patient walk-ins and toggle which touchpoints you want to automate.
            See your exact Synthycon tier + direct Meta pass-through cost per patient.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { label: "Solo Clinic · 150/mo", value: 150 },
            { label: "Polyclinic · 450/mo", value: 450 },
            { label: "Hospital · 1,500/mo", value: 1500 },
          ].map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() => setMonthlyWalkins(preset.value)}
              className={`rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                monthlyWalkins === preset.value
                  ? "bg-[#0B1F3A] text-white border-[#0B1F3A]"
                  : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 grid lg:grid-cols-12 gap-8 items-start">
        {/* Left: Controls */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-5">
            <div className="flex items-center justify-between gap-4 mb-3">
              <label
                htmlFor="sim-walkins"
                className="flex items-center gap-2 text-sm font-bold text-[#0B1F3A]"
              >
                <Users className={`w-4 h-4 ${accentText}`} />
                Monthly Walk-in / OPD Patients
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="sim-walkins-num"
                  aria-label="Monthly Walk-in / OPD Patients count"
                  type="number"
                  min={50}
                  max={5000}
                  step={25}
                  value={monthlyWalkins}
                  onChange={(e) =>
                    setMonthlyWalkins(Math.max(25, Math.min(5000, Number(e.target.value) || 50)))
                  }
                  className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-right text-sm font-extrabold text-[#0B1F3A]"
                />
                <span className="text-xs text-slate-500 font-medium">/ month</span>
              </div>
            </div>
            <input
              id="sim-walkins"
              type="range"
              min={50}
              max={2500}
              step={25}
              value={Math.min(2500, monthlyWalkins)}
              onChange={(e) => setMonthlyWalkins(Number(e.target.value))}
              className="w-full accent-[#0F766E] cursor-pointer"
            />
            <div className="mt-1.5 flex justify-between text-[11px] text-slate-400 font-medium">
              <span>50 / mo</span>
              <span>~{Math.round(monthlyWalkins / 26)} patients / day</span>
              <span>2,500+ / mo</span>
            </div>
          </div>

          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              Patient Experience Journey Modules
            </div>
            <div className="grid sm:grid-cols-2 gap-3">
              {[
                {
                  checked: enableInboundVoice,
                  onChange: setEnableInboundVoice,
                  icon: PhoneCall,
                  title: "24/7 AI Inbound Receptionist",
                  sub: `~${calc.inboundMins} voice mins/mo (EN/HI/BN booking, reschedule & fee inquiries)`,
                },
                {
                  checked: enableFollowUpVoice,
                  onChange: setEnableFollowUpVoice,
                  icon: Sparkles,
                  title: "MoM Follow-Up AI Calls & Queue Alerts",
                  sub: `~${calc.followUpVoiceMins} voice mins/mo + ${calc.followUpWaCount.toLocaleString("en-IN")} Day N-1 / lab / live-queue msgs`,
                },
                {
                  checked: enableWhatsAppRxCarePass,
                  onChange: setEnableWhatsAppRxCarePass,
                  icon: FileText,
                  title: "Booking + T-24h/2h Reminders + Rx & Care Pass",
                  sub: `${calc.coreBookingWaCount.toLocaleString("en-IN")} utility templates (4×/visit) @ ₹0.12 Meta rate`,
                },
                {
                  checked: enableReviewsGrowth,
                  onChange: setEnableReviewsGrowth,
                  icon: Star,
                  title: "Admin/Growth Agents & 5★ Google Reviews",
                  sub: `${calc.growthAdminWaCount.toLocaleString("en-IN")} recovery/recall msgs + zero-PHI GBP review replies`,
                },
                {
                  checked: enableRecallBroadcast,
                  onChange: setEnableRecallBroadcast,
                  icon: MessageCircle,
                  title: "Longitudinal Day 14/30/90 & Camp Broadcasts",
                  sub: `${calc.marketingTemplatesCount.toLocaleString("en-IN")} opted-in recalls @ ₹0.78 Meta rate`,
                },
              ].map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.title}
                    type="button"
                    aria-pressed={mod.checked}
                    onClick={() => mod.onChange(!mod.checked)}
                    className={`text-left rounded-2xl border p-3.5 transition-all flex items-start gap-3 ${
                      mod.checked
                        ? "border-teal-500 bg-teal-50/40 shadow-sm"
                        : "border-slate-200 bg-white opacity-75 hover:opacity-100"
                    }`}
                  >
                    <div
                      className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        mod.checked ? "bg-[#0F766E] text-white" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#0B1F3A]">{mod.title}</span>
                        <input
                          type="checkbox"
                          checked={mod.checked}
                          readOnly
                          tabIndex={-1}
                          aria-hidden="true"
                          className="accent-[#0F766E] shrink-0"
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1 leading-snug">{mod.sub}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Recommendation & Direct Meta Split */}
        <div className="lg:col-span-5 rounded-2xl bg-[#071426] text-white p-6 space-y-5 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#18bfc5]">
                Best-Fit Monthly Plan
              </div>
              <div className="text-2xl font-extrabold mt-0.5">
                {calc.recommended.tier.name}
              </div>
            </div>
            <span className="rounded-full bg-[#16A34A]/20 border border-[#4ADE80]/30 px-2.5 py-1 text-[11px] font-bold text-[#4ADE80]">
              Recommended
            </span>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            {calc.recommended.tier.summary}
          </p>

          <div className="rounded-xl bg-white/[0.06] border border-white/10 p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-300">Synthycon Plan Fee</span>
              <span className="font-bold text-white">
                ₹{calc.recommended.tier.monthlyInr.toLocaleString("en-IN")}/mo
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-300">
                Estimated Voice Usage ({calc.totalVoiceMins.toLocaleString("en-IN")} mins)
              </span>
              <span className="font-semibold text-slate-200">
                {calc.recommended.overageMins > 0
                  ? `+₹${(
                      calc.recommended.overageMins * calc.recommended.tier.overagePerMin
                    ).toLocaleString("en-IN")} (${calc.recommended.overageMins} overage mins)`
                  : `Included (${calc.recommended.tier.includedMins} min quota)`}
              </span>
            </div>
            <div className="pt-2 border-t border-white/10 flex items-center justify-between">
              <span className="text-emerald-300 font-semibold">
                WhatsApp API (Meta Pass-Through · 0% Markup)
              </span>
              <span className="font-bold text-emerald-300">
                ~₹{Math.round(calc.directMetaInr).toLocaleString("en-IN")}/mo
              </span>
            </div>
            <div className="text-[11px] text-slate-400">
              {calc.utilityTemplatesCount.toLocaleString("en-IN")} utility @ ₹{META_UTILITY_INR.toFixed(2)} +{" "}
              {calc.marketingTemplatesCount.toLocaleString("en-IN")} marketing @ ₹{META_MARKETING_INR.toFixed(2)} (₹
              {calc.perPatientMetaOnlyInr.toFixed(2)}/patient). <strong>You pay directly to Meta.</strong>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-xl bg-white/[0.05] border border-white/10 p-3.5">
              <div className="text-[11px] text-slate-400">Total Monthly Est.</div>
              <div className="text-xl font-black text-white mt-0.5">
                ₹{Math.round(calc.totalCombinedInr).toLocaleString("en-IN")}
              </div>
              <div className="text-[10px] text-slate-400">SaaS + Voice + Meta actuals (excl. 18% GST)</div>
            </div>
            <div className="rounded-xl bg-[#18bfc5]/10 border border-[#18bfc5]/30 p-3.5">
              <div className="text-[11px] text-[#18bfc5] font-semibold">Cost Per Patient</div>
              <div className="text-xl font-black text-white mt-0.5">
                ₹{calc.perPatientInr.toFixed(2)}
              </div>
              <div className="text-[10px] text-slate-300">Full automated loop</div>
            </div>
          </div>

          <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 px-3.5 py-2.5 text-[11px] text-amber-100 leading-relaxed">
            <CheckCircle2 className="inline w-3.5 h-3.5 mr-1 text-amber-300 -mt-0.5" />
            <strong>Zero WhatsApp Overcharge:</strong> Unlike Wati/Gallabox resellers, Synthycon charges{" "}
            <strong>0% markup</strong> on Meta conversations — <strong>you pay directly to Meta</strong>.
          </div>

          <Link
            href={`/login?mode=signup&plan=${encodeURIComponent(calc.recommended.tier.id)}`}
            className={`w-full inline-flex items-center justify-center gap-2 h-11 rounded-xl text-white text-sm font-bold transition shadow-lg ${accentBg}`}
          >
            Start with {calc.recommended.tier.name}
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
