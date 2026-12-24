"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  PhoneCall,
  ShieldCheck,
  Star,
  TrendingUp,
} from "lucide-react";

type RegionTab = "india" | "global";

interface PracticePreset {
  id: string;
  label: string;
  tag: string;
  dailyAppointments: number;
  missedCallsPerDay: number;
  consultValueInr: number;
  consultValueUsd: number;
  noShowRate: number;
  monthlyProfileViews: number;
}

const PRACTICE_PRESETS: PracticePreset[] = [
  {
    id: "clinic",
    label: "Multi-Specialty Clinic",
    tag: "20 OPD/day baseline",
    dailyAppointments: 20,
    missedCallsPerDay: 4,
    consultValueInr: 1200,
    consultValueUsd: 180,
    noShowRate: 19,
    monthlyProfileViews: 3000,
  },
  {
    id: "hospital",
    label: "30–500 Bed Hospital",
    tag: "90 OPD/day baseline",
    dailyAppointments: 90,
    missedCallsPerDay: 18,
    consultValueInr: 2200,
    consultValueUsd: 260,
    noShowRate: 21,
    monthlyProfileViews: 9500,
  },
  {
    id: "dental-ivf",
    label: "Dental / IVF Centre",
    tag: "20 chairs/cycles baseline",
    dailyAppointments: 20,
    missedCallsPerDay: 6,
    consultValueInr: 2800,
    consultValueUsd: 420,
    noShowRate: 22,
    monthlyProfileViews: 4200,
  },
  {
    id: "diagnostics",
    label: "MRI / Diagnostic Lab",
    tag: "35 scans/day baseline",
    dailyAppointments: 35,
    missedCallsPerDay: 10,
    consultValueInr: 1800,
    consultValueUsd: 210,
    noShowRate: 16,
    monthlyProfileViews: 6000,
  },
];

const REGIONAL_STATS: Record<
  RegionTab,
  Array<{ metric: string; label: string; detail: string; kind: "bleed" | "recovery" }>
> = {
  india: [
    {
      metric: "18–27%",
      label: "Working-Hour Call Misses",
      detail: "Published audits (40 Indian clinics & NASSCOM): rises to 35% at peak OPD.",
      kind: "bleed",
    },
    {
      metric: "19.4% → 7.1%",
      label: "No-Show Drop via T-3h Loop",
      detail: "47-clinic India cohort study recovered ₹1.62L–₹3.81L/mo per centre.",
      kind: "recovery",
    },
    {
      metric: "87% vs 13%",
      label: "WhatsApp vs SMS Open Rate",
      detail: "Meta / India cohort studies: 87% read WhatsApp in 4m; 48h recall 63% → 86%.",
      kind: "recovery",
    },
    {
      metric: "5.9% vs 2.8%",
      label: "Google Profile Call Rate",
      detail: "2026 India GBP study (328 clinics): 4.5★+ profiles convert 2.1× more views.",
      kind: "recovery",
    },
  ],
  global: [
    {
      metric: "~29%",
      label: "Inbound Calls Unanswered",
      detail: "Invoca benchmark: 85% hitting after-hours voicemail never call back.",
      kind: "bleed",
    },
    {
      metric: "~1 in 3",
      label: "Booked Visits Disrupted",
      detail: "Missed visits, cancellations, and 10% patient attrition drain clinic schedules.",
      kind: "bleed",
    },
    {
      metric: "87% / 84%",
      label: "Expect Confirmations & Alerts",
      detail: "Cochrane review (n=5,841, RR 1.14) + post-visit quotes lift treatment bookings.",
      kind: "recovery",
    },
    {
      metric: "4.5–4.9★",
      label: "Peak Google Maps Trust Zone",
      detail: "Yext study of 692,855 profiles: 4.5–4.9★ beats 5.0★; replies 2× map visibility.",
      kind: "recovery",
    },
  ],
};

const RESEARCH_SOURCES: Record<
  RegionTab,
  {
    caveat: string;
    citations: Array<{ title: string; summary: string }>;
  }
> = {
  india: {
    caveat:
      "Calibration note: Peer-reviewed multi-hospital Indian OPD no-show baselines remain limited; 18–27% missed-call and 19.4% specialist no-show figures come from India industry/deployment cohorts, while attendance and recall effect sizes come from South Asian RCTs and clinical cohorts, and Google review conversion comes from the 328-profile India GBP dataset (Jan–Aug 2026).",
    citations: [
      {
        title: "Missed & Peak-Hour Inbound Calls (40 Clinics & NASSCOM)",
        summary:
          "40 mid-sized Indian clinics averaged 18–27% missed calls during working hours; 4 missed calls/day at 50% conversion (₹1,200 consult) equals ₹7,48,800/year from one phone line. NASSCOM reports hospital front desks handle 300–1,000 calls/day with 20–35% unanswered. An IJLTEMAS 3-practice Indian dental AI+WhatsApp deployment cut inquiry abandonment 47% and response latency 89% (2.1h to 7s).",
      },
      {
        title: "No-Shows, Recall & Reminder RCTs (South Asia & 47 Clinics)",
        summary:
          "47 Indian specialist clinics averaged 19.4% no-shows (worst quartile 26%); deploying T-3h WhatsApp reminders + one-tap rescheduling cut no-shows to 7.1% in Pune dermatology (₹2.14L/mo), 8.4% in Bengaluru dental (₹3.81L/mo), and 5.6% in Hyderabad IVF (₹1.62L/mo). RCTs in India (mental health) and Bangladesh (hypertension, RR 1.05) prove reminders lift follow-up; Nagaland ART 48h callback lifted return rates from 63% to 86%.",
      },
      {
        title: "Google Reviews & Map Conversion (328 Indian Profiles & Noida Study)",
        summary:
          "84.7% of Noida patients search online reviews before choosing care and 85.2% avoid negative ratings. Across 328 Indian healthcare Google profiles, >4.5★ converted 5.9% of views into calls vs 2.8% under 3.5★ (dental 9.1%, hospital 1.8%), adding ~93 calls/mo per 3,000 profile views.",
      },
    ],
  },
  global: {
    caveat:
      "Calibration note: Cochrane text-reminder attendance (RR 1.14, n=5,841) and Yext 692,855-profile Google Maps visibility findings represent strong empirical benchmarks; missed-call annual revenue projections ($150B sector-wide, $144K/yr practice models) are directional benchmarks from Invoca and specialty practice studies.",
    citations: [
      {
        title: "Inbound Abandonment & Voicemail Dead Ends (Invoca / Healthcare)",
        summary:
          "25–29% of healthcare inbound calls go missed; 80% of bookings occur by phone and 85% of non-urgent voicemail callers never call back. Recovering 20 missed $600 new-patient calls/mo equates to $144,000/yr.",
      },
      {
        title: "No-Shows, Patient Attrition & Cochrane Evidence",
        summary:
          "Cochrane pooled 7 RCTs (n=5,841) confirming reminder messages significantly boost attendance (RR 1.14). Post-visit follow-up captures the 45% of recommended purchases happening outside the clinic and re-engages lapsed patients.",
      },
      {
        title: "Google Reputation Score & 4.5–4.9★ Authenticity (Yext & Reputation.com)",
        summary:
          "77% search Google before booking; 50+ reviews triple calls vs 10 reviews. Yext (692,855 profiles) proved 4.5–4.9★ outperforms a perfect 5.0★, and clinics replying to reviews rank 2× higher while 80% never reply.",
      },
    ],
  },
};

function formatMoney(amount: number, region: RegionTab): string {
  if (region === "india") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(Math.round(amount));
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

function formatLakhsTag(amountInr: number): string {
  if (amountInr >= 100000) {
    return `₹${(amountInr / 100000).toFixed(2)}L`;
  }
  return `₹${Math.round(amountInr).toLocaleString("en-IN")}`;
}

export function RevenueLeakRealitySection() {
  const [region, setRegion] = useState<RegionTab>("india");
  const [presetId, setPresetId] = useState<string>("clinic");
  const [missedCalls, setMissedCalls] = useState<number>(4);
  const [consultValueInr, setConsultValueInr] = useState<number>(1200);
  const [consultValueUsd, setConsultValueUsd] = useState<number>(180);
  const [noShowRate, setNoShowRate] = useState<number>(19);
  const [profileViews, setProfileViews] = useState<number>(3000);
  const [sourcesOpen, setSourcesOpen] = useState<boolean>(false);

  const activePreset = useMemo(
    () => PRACTICE_PRESETS.find((p) => p.id === presetId) ?? PRACTICE_PRESETS[0],
    [presetId]
  );

  function handleSelectPreset(preset: PracticePreset) {
    setPresetId(preset.id);
    setMissedCalls(preset.missedCallsPerDay);
    setConsultValueInr(preset.consultValueInr);
    setConsultValueUsd(preset.consultValueUsd);
    setNoShowRate(preset.noShowRate);
    setProfileViews(preset.monthlyProfileViews);
  }

  const metrics = useMemo(() => {
    const workingDaysPerYear = 312;
    const workingDaysPerMonth = 26;
    const unitValue = region === "india" ? consultValueInr : consultValueUsd;
    const callIntentConversion = region === "india" ? 0.5 : 0.45;
    const noShowRecoveryShare = 0.63;

    const dailyMissedCallLoss = missedCalls * callIntentConversion * unitValue;
    const dailyNoShowLoss =
      activePreset.dailyAppointments * (noShowRate / 100) * unitValue * noShowRecoveryShare;

    const dailyBleed = Math.round(dailyMissedCallLoss + dailyNoShowLoss);
    const monthlyBleed = dailyBleed * workingDaysPerMonth;
    const annualRecoverableLeakage = dailyBleed * workingDaysPerYear;
    const protectedDaily = Math.round(dailyBleed * 0.82);

    const lowRatingCallsMo = Math.round(profileViews * 0.028);
    const highRatingCallsMo = Math.round(profileViews * 0.059);
    const extraRatingCallsMo = Math.max(0, highRatingCallsMo - lowRatingCallsMo);

    return {
      dailyBleed,
      monthlyBleed,
      annualRecoverableLeakage,
      protectedDaily,
      lowRatingCallsMo,
      highRatingCallsMo,
      extraRatingCallsMo,
      unitValue,
    };
  }, [region, missedCalls, consultValueInr, consultValueUsd, noShowRate, profileViews, activePreset]);

  const regionalStats = REGIONAL_STATS[region];
  const researchNotes = RESEARCH_SOURCES[region];

  return (
    <section
      id="revenue-reality"
      className="relative border-y border-gray-200/80 bg-[#F8FAFC] py-16 text-gray-950 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Top Row: Eyebrow + Region Switcher */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-semibold uppercase tracking-[0.12em] text-rose-700">
              <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
              Practice Reality · Unanswered Revenue Audit
            </div>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-gray-950 sm:text-4xl lg:text-[2.65rem] lg:leading-[1.12]">
              The hidden cost of “we’ll call them back.”
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-gray-600 sm:text-base">
              Every missed ring, unconfirmed slot, and forgotten Google review quietly drains patient trust before your doctor ever walks in. Four numbers from your own front desk show what you{" "}
              <span className="font-semibold text-gray-950">Missed Today</span> (estimate from published studies below—verify against your billing register on Day 18).
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Evidence benchmark region"
            className="inline-flex w-fit shrink-0 rounded-full border border-gray-200 bg-white p-1 shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={region === "india"}
              onClick={() => setRegion("india")}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                region === "india"
                  ? "bg-[#071426] text-white shadow-xs"
                  : "text-gray-600 hover:text-gray-950"
              }`}
            >
              🇮🇳 India &amp; South Asia Data
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={region === "global"}
              onClick={() => setRegion("global")}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                region === "global"
                  ? "bg-[#071426] text-white shadow-xs"
                  : "text-gray-600 hover:text-gray-950"
              }`}
            >
              🌍 Global Benchmarks
            </button>
          </div>
        </div>

        {/* 1-Click Practice Presets */}
        <div className="mt-8 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-xs font-semibold uppercase tracking-[0.12em] text-gray-500">
            1-Click Preset:
          </span>
          {PRACTICE_PRESETS.map((preset) => {
            const active = preset.id === presetId;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "border-teal-500 bg-teal-50 text-teal-900 shadow-2xs"
                    : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:text-gray-950"
                }`}
              >
                <span>{preset.label}</span>
                <span className="ml-1.5 hidden text-xs text-gray-500 sm:inline">
                  · {preset.tag}
                </span>
              </button>
            );
          })}
        </div>

        {/* Main Split Container: Light Editorial Audit Left + Dark #071426 Telemetry Right */}
        <div className="mt-6 grid gap-6 rounded-3xl border border-gray-200/90 bg-white p-5 shadow-sm sm:p-7 lg:grid-cols-12">
          {/* Left: Clean Interactive Practice Audit on White */}
          <div className="space-y-5 lg:col-span-6">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#0F766E]">
                  Interactive Practice Audit
                </p>
                <p className="text-xs text-gray-500">
                  Preset: <span className="font-semibold text-gray-900">{activePreset.label}</span> ({activePreset.tag})
                </p>
              </div>
              <span className="rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600">
                26 working days/mo
              </span>
            </div>

            {/* Slider 1: Missed Calls / Day (Coral/Rose bleed driver) */}
            <div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <label htmlFor="slider-missed-calls" className="font-medium text-gray-800">
                  Unanswered calls / day
                </label>
                <span className="font-mono font-bold text-rose-500">
                  {missedCalls} calls/day
                </span>
              </div>
              <input
                id="slider-missed-calls"
                type="range"
                min={1}
                max={40}
                value={missedCalls}
                onChange={(e) => setMissedCalls(Number(e.target.value))}
                className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-rose-400"
              />
              <div className="mt-1 flex justify-between text-xs text-gray-500">
                <span>1 call</span>
                <span>
                  {region === "india"
                    ? "India avg: 4–18 missed calls/day"
                    : "Global avg: ~29% inbound calls missed"}
                </span>
                <span>40 calls</span>
              </div>
            </div>

            {/* Slider 2: Avg Consult / Booking Value (Synthycon Teal) */}
            <div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <label htmlFor="slider-consult-value" className="font-medium text-gray-800">
                  Avg consult / booking value
                </label>
                <span className="font-mono font-bold text-gray-950">
                  {formatMoney(metrics.unitValue, region)}
                </span>
              </div>
              <input
                id="slider-consult-value"
                type="range"
                min={region === "india" ? 500 : 80}
                max={region === "india" ? 6000 : 800}
                step={region === "india" ? 100 : 10}
                value={metrics.unitValue}
                onChange={(e) =>
                  region === "india"
                    ? setConsultValueInr(Number(e.target.value))
                    : setConsultValueUsd(Number(e.target.value))
                }
                className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-[#0F766E]"
              />
              <div className="mt-1 flex justify-between text-xs text-gray-500">
                <span>{region === "india" ? "₹500" : "$80"}</span>
                <span>{region === "india" ? "Consult / scan / dental" : "Visit / case production"}</span>
                <span>{region === "india" ? "₹6,000" : "$800"}</span>
              </div>
            </div>

            {/* Slider 3: No-Show Rate (Coral/Rose bleed driver) */}
            <div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <label htmlFor="slider-no-show" className="font-medium text-gray-800">
                  Current no-show rate (%)
                </label>
                <span className="font-mono font-bold text-rose-500">
                  {noShowRate}% empty slots
                </span>
              </div>
              <input
                id="slider-no-show"
                type="range"
                min={5}
                max={35}
                value={noShowRate}
                onChange={(e) => setNoShowRate(Number(e.target.value))}
                className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-rose-400"
              />
              <div className="mt-1 flex justify-between text-xs text-gray-500">
                <span>5%</span>
                <span>
                  {region === "india"
                    ? "47-clinic avg: 19.4% → 7.1% w/ T-3h WhatsApp"
                    : "Cochrane / global benchmark: ~1/3 visits disrupted"}
                </span>
                <span>35%</span>
              </div>
            </div>

            {/* Slider 4: Monthly Google Profile Views (Synthycon Teal) */}
            <div>
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <label htmlFor="slider-profile-views" className="font-medium text-gray-800">
                  Monthly Google Maps profile views
                </label>
                <span className="font-mono font-bold text-[#0F766E]">
                  {profileViews.toLocaleString("en-US")} views/mo
                </span>
              </div>
              <input
                id="slider-profile-views"
                type="range"
                min={500}
                max={15000}
                step={250}
                value={profileViews}
                onChange={(e) => setProfileViews(Number(e.target.value))}
                className="mt-2 h-2 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-[#0F766E]"
              />
              <div className="mt-1 flex justify-between text-xs text-gray-500">
                <span>500 views</span>
                <span>
                  {region === "india"
                    ? "328-clinic benchmark: 3,000+ views"
                    : "Yext 692,855-profile benchmark: 4.5–4.9★ trust"}
                </span>
                <span>15,000 views</span>
              </div>
            </div>
          </div>

          {/* Right: Dark #071426 Telemetry Readout Card (matches Hero device surface) */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-800 bg-[#071426] p-5 text-white shadow-xl lg:col-span-6">
            {/* Hero Metrics: Coral/Rose Missed Today & Teal Recoverable Upside */}
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div className="rounded-xl border border-rose-400/40 bg-rose-400/10 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-rose-300">
                  Missed Today (Estimate)
                </p>
                <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                  {formatMoney(metrics.dailyBleed, region)}
                  <span className="text-xs font-medium text-rose-400"> / day</span>
                </p>
                <p className="mt-1 text-xs text-rose-100/80">
                  {formatMoney(metrics.monthlyBleed, region)} slipping out every month
                </p>
              </div>

              <div className="rounded-xl border border-teal-400/35 bg-teal-500/10 p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.12em] text-teal-300">
                  Estimated Recoverable Leakage
                </p>
                <p className="mt-1.5 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                  {formatMoney(metrics.annualRecoverableLeakage, region)}
                  <span className="text-xs font-medium text-teal-300"> / yr</span>
                </p>
                <p className="mt-1 text-xs text-teal-100/80">
                  {region === "india"
                    ? `${formatLakhsTag(metrics.annualRecoverableLeakage)} annual upside across ${activePreset.label}`
                    : `Annual upside across ${activePreset.label}`}
                </p>
              </div>
            </div>

            {/* Bleeding Money vs Protected by Synthycon Contrast Meter */}
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-200">
                  Daily Exposure vs Protected by Synthycon
                </span>
                <span className="inline-flex items-center gap-1 font-semibold text-teal-300">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {formatMoney(metrics.protectedDaily, region)}/day recoverable (~82%)
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-400">
                    <span>Without automation (“We’ll call them back”)</span>
                    <span className="font-mono font-semibold text-rose-400">
                      -{formatMoney(metrics.dailyBleed, region)}/day
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-rose-400 to-rose-500 transition-all duration-300"
                      style={{ width: "100%" }}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1 flex justify-between text-xs text-slate-400">
                    <span>With Synthycon Attended → Satisfied → Review Loop</span>
                    <span className="font-mono font-semibold text-teal-300">
                      +{formatMoney(metrics.protectedDaily, region)}/day saved
                    </span>
                  </div>
                  <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-teal-400 to-emerald-400 transition-all duration-300"
                      style={{ width: "82%" }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Google Rating Reality Gauge */}
            <div className="rounded-xl border border-teal-400/20 bg-white/[0.04] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-100">
                  <Star className="h-3.5 w-3.5 fill-rose-400 text-rose-400" />
                  Google Maps Rating Reality ({profileViews.toLocaleString("en-US")} views/mo)
                </span>
                <span className="rounded-full bg-teal-400/15 px-2.5 py-0.5 text-xs font-bold text-teal-200">
                  +{metrics.extraRatingCallsMo} extra patient calls/mo
                </span>
              </div>

              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                <div className="rounded-lg border border-white/10 bg-slate-950/60 px-3 py-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-400">Below 3.5★ (2.8% conv.)</span>
                    <span className="font-mono font-semibold text-rose-400">
                      {metrics.lowRatingCallsMo} calls/mo
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800">
                    <div className="h-full w-[47%] rounded-full bg-rose-400" />
                  </div>
                </div>

                <div className="rounded-lg border border-teal-400/25 bg-teal-500/10 px-3 py-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-teal-200">Above 4.5★ (5.9% conv.)</span>
                    <span className="font-mono font-bold text-teal-300">
                      {metrics.highRatingCallsMo} calls/mo
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800">
                    <div className="h-full w-full rounded-full bg-teal-400" />
                  </div>
                </div>
              </div>
            </div>

            {/* Dual Action CTAs: Indigo matching Navbar + Dark Outline */}
            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
              <Link
                href="/login?mode=signup"
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#4F46E5] px-5 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:bg-[#4338CA]"
              >
                Stop the Leak — Sign Up
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#hero-try"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold text-white transition hover:border-white/40 hover:bg-white/10"
              >
                <PhoneCall className="h-4 w-4 text-teal-300" />
                Test Live Call
              </a>
            </div>
          </div>
        </div>

        {/* Punchy 4-Stat Benchmark Strip */}
        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {regionalStats.map((stat) => {
            const isBleed = stat.kind === "bleed";
            return (
              <div
                key={stat.label}
                className={`rounded-2xl border bg-white p-4 shadow-2xs ${
                  isBleed ? "border-rose-200/80" : "border-gray-200"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xl font-extrabold tracking-tight text-gray-950">
                    {stat.metric}
                  </span>
                  <TrendingUp
                    className={`h-4 w-4 ${isBleed ? "text-rose-400" : "text-[#0F766E]"}`}
                  />
                </div>
                <p
                  className={`mt-1 text-xs font-semibold ${
                    isBleed ? "text-rose-600" : "text-[#0F766E]"
                  }`}
                >
                  {stat.label}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">{stat.detail}</p>
              </div>
            );
          })}
        </div>

        {/* Collapsible Peer-Reviewed & Industry Sources Drawer */}
        <div className="mt-6 rounded-2xl border border-gray-200 bg-white shadow-2xs">
          <button
            type="button"
            aria-expanded={sourcesOpen}
            onClick={() => setSourcesOpen((prev) => !prev)}
            className="flex w-full items-center justify-between px-5 py-3.5 text-left text-xs font-semibold text-gray-800 transition hover:text-gray-950 sm:text-sm"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-[#0F766E]" />
              View Research &amp; Sources ({region === "india" ? "India & South Asia" : "Global"} Evidence + Caveats)
            </span>
            <ChevronDown
              className={`h-4 w-4 text-gray-500 transition-transform duration-200 ${
                sourcesOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {sourcesOpen && (
            <div className="border-t border-gray-100 px-5 py-4 text-xs leading-relaxed text-gray-700">
              <p className="rounded-xl border border-gray-200 bg-[#F8FAFC] p-3 text-gray-700">
                {researchNotes.caveat}
              </p>
              <div className="mt-3 grid gap-3 md:grid-cols-3">
                {researchNotes.citations.map((item) => (
                  <div
                    key={item.title}
                    className="rounded-xl border border-gray-200 bg-[#F8FAFC] p-3.5"
                  >
                    <p className="flex items-start gap-1.5 font-semibold text-gray-950">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0F766E]" />
                      <span>{item.title}</span>
                    </p>
                    <p className="mt-1.5 text-xs leading-relaxed text-gray-600">
                      {item.summary}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
