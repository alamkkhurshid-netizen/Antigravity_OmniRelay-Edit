"use client";

import { useState } from "react";
import Link from "next/link";
import {
  PhoneMissed,
  CalendarX2,
  Repeat,
  Star,
  ArrowRight,
  PhoneCall,
  TrendingUp,
} from "lucide-react";

type RegionTab = "india" | "global";

type EvidenceCard = {
  id: string;
  headlineStat: string;
  label: string;
  detail: string;
  sourceNote: string;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
};

const EVIDENCE_DATA: Record<RegionTab, EvidenceCard[]> = {
  india: [
    {
      id: "missed-calls",
      headlineStat: "18–27%",
      label: "Working-Hour Calls Missed (35–55% Peak)",
      detail:
        "Indian hospital front desks handle 300–1,000 calls/day with 20–35% unanswered. Just 4 missed calls/day at ₹1,200 consults leaks ₹7.49L/year from one line.",
      sourceNote: "40-clinic India review & NASSCOM desk benchmarks",
      icon: PhoneMissed,
      accent: "bg-rose-50 text-rose-700 border-rose-200",
    },
    {
      id: "no-shows",
      headlineStat: "87% vs 13%",
      label: "WhatsApp 4-Min Open Rate vs SMS",
      detail:
        "47 specialist clinics averaged 19.4% no-shows. T-3h WhatsApp cascades + 1-tap reschedule cut no-shows to 7.1% — recovering ₹1.62L–₹3.81L/month.",
      sourceNote: "47-clinic India study & Bangladesh/India RCTs",
      icon: CalendarX2,
      accent: "bg-amber-50 text-amber-700 border-amber-200",
    },
    {
      id: "follow-ups",
      headlineStat: "63% -> 86%",
      label: "Return Rate via 48h Missed-Visit Recall",
      detail:
        "Active voice + WhatsApp recall recovers lapsed patients automatically, while 7-second AI response cuts enquiry abandonment by 47% (₹8.4L/year/clinic).",
      sourceNote: "Nagaland recall cohort & 3-practice Indian AI deployment",
      icon: Repeat,
      accent: "bg-teal-50 text-teal-700 border-teal-200",
    },
    {
      id: "google-reviews",
      headlineStat: "2.1x Calls",
      label: "Above 4.5 Stars on Google Business Profile",
      detail:
        "84.7% check reviews first & 85.2% avoid negative ratings. Across 328 Indian profiles, >4.5★ converted 5.9% views to calls vs 2.8% below 3.5★.",
      sourceNote: "Noida survey (n=62,319 reviews context) & 328-profile 2026 study",
      icon: Star,
      accent: "bg-indigo-50 text-indigo-700 border-indigo-200",
    },
  ],
  global: [
    {
      id: "missed-calls",
      headlineStat: "29% Missed",
      label: "85% of Voicemail Callers Never Call Back",
      detail:
        "80% of bookings happen by phone; callers abandon after ~60s on hold and move to the next Google result. Answering 20 missed new-patient calls/mo recovers $144K/yr.",
      sourceNote: "Invoca healthcare data & US dental benchmark models",
      icon: PhoneMissed,
      accent: "bg-rose-50 text-rose-700 border-rose-200",
    },
    {
      id: "no-shows",
      headlineStat: "~33% Loss",
      label: "No-Shows, Attrition & Schedule Gaps",
      detail:
        "Average dental locations lose $110K–$240K/year to unnotified no-shows plus ~10% patient attrition. Cochrane trials confirm automated reminders raise attendance (RR 1.14).",
      sourceNote: "Cochrane 7-RCT review (n=5,841) & practice economics data",
      icon: CalendarX2,
      accent: "bg-amber-50 text-amber-700 border-amber-200",
    },
    {
      id: "follow-ups",
      headlineStat: "55% vs 93%",
      label: "Treatment Demand Outside the Clinic",
      detail:
        "93% buy recommended care, yet only 55% convert on visit day and 74% want a quote afterwards. Post-visit follow-up drives 58% rebooking conversion.",
      sourceNote: "UK/Ireland/US 795-patient experience survey & narrative review",
      icon: Repeat,
      accent: "bg-teal-50 text-teal-700 border-teal-200",
    },
    {
      id: "google-reviews",
      headlineStat: "4.5–4.9 Stars",
      label: "Sweet Spot Beating Even 5.0 Profiles",
      detail:
        "77% search Google first; 50+ reviews trigger 3x more calls, and responding ranks 2x higher (yet 80% never reply). High reputation lifts hospital revenue $1.3M/bed/yr.",
      sourceNote: "Yext 692,855-profile analysis & Reputation.com benchmarks",
      icon: Star,
      accent: "bg-indigo-50 text-indigo-700 border-indigo-200",
    },
  ],
};

function formatCurrency(amount: number, region: RegionTab): string {
  if (region === "india") {
    if (amount >= 100000) {
      return `₹${(amount / 100000).toFixed(2)}L`;
    }
    return `₹${Math.round(amount).toLocaleString("en-IN")}`;
  }
  return `$${Math.round(amount).toLocaleString("en-US")}`;
}

export function RevenueLeakRealitySection() {
  const [region, setRegion] = useState<RegionTab>("india");
  const [missedCallsPerDay, setMissedCallsPerDay] = useState<number>(4);
  const [consultValue, setConsultValue] = useState<number>(1200);
  const [noShowPct, setNoShowPct] = useState<number>(19);

  const handleRegionChange = (next: RegionTab) => {
    setRegion(next);
    if (next === "india") {
      setMissedCallsPerDay(4);
      setConsultValue(1200);
      setNoShowPct(19);
    } else {
      setMissedCallsPerDay(6);
      setConsultValue(180);
      setNoShowPct(15);
    }
  };

  // Directional annual leakage model grounded in user's formula:
  // Working days = 312/yr (~26/mo), 50% booking conversion on missed inbound calls
  // Plus recoverable no-show reduction (half of no-shows on a 15-slot/day baseline)
  const workingDaysYear = 312;
  const missedCallAnnualLoss = missedCallsPerDay * 0.5 * consultValue * workingDaysYear;
  const recoverableNoShowFraction = Math.max(0, (noShowPct - 7) / 100);
  const noShowAnnualRecovery = 15 * recoverableNoShowFraction * consultValue * workingDaysYear * 0.6;
  const totalAnnualImpact = missedCallAnnualLoss + noShowAnnualRecovery;
  const monthlyImpact = totalAnnualImpact / 12;

  const cards = EVIDENCE_DATA[region];

  return (
    <section
      id="revenue-reality"
      className="border-t border-gray-100 bg-gradient-to-b from-white via-gray-50/60 to-white py-20 sm:py-24 px-5 sm:px-8"
    >
      <div className="max-w-6xl mx-auto space-y-12">
        {/* Provocative Header + Region Toggle */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-rose-50/80 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-800">
              <TrendingUp className="w-3.5 h-3.5 text-rose-600" />
              Why Voice + WhatsApp Automation Is Urgent Now
            </div>
            <h2 className="text-3xl sm:text-[42px] font-semibold tracking-tight text-gray-950 leading-[1.12]">
              The hidden cost of “we’ll call them back.”
            </h2>
            <p className="text-[14.5px] sm:text-[15.5px] text-gray-600 leading-relaxed">
              Independent surveys and clinic audits show most clinics and hospitals do not suffer from
              a demand problem — they suffer from silent call abandonment, empty no-show slots, and
              unanswered post-visit gaps.
            </p>
          </div>

          <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 shadow-2xs self-start lg:self-end shrink-0">
            <button
              type="button"
              onClick={() => handleRegionChange("india")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                region === "india"
                  ? "bg-gray-950 text-white shadow-2xs"
                  : "text-gray-600 hover:text-gray-950"
              }`}
            >
              India &amp; South Asia Data
            </button>
            <button
              type="button"
              onClick={() => handleRegionChange("global")}
              className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                region === "global"
                  ? "bg-gray-950 text-white shadow-2xs"
                  : "text-gray-600 hover:text-gray-950"
              }`}
            >
              Global Benchmarks
            </button>
          </div>
        </div>

        {/* 4 Research Reality Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {cards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                className="rounded-2xl border border-gray-200/90 bg-white p-6 flex flex-col justify-between space-y-5 shadow-2xs hover:border-gray-300 transition-colors"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-2xl sm:text-[28px] font-bold tracking-tight text-gray-950">
                      {card.headlineStat}
                    </span>
                    <span
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${card.accent}`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                  </div>
                  <h3 className="text-[13.5px] font-semibold text-gray-900 leading-snug">
                    {card.label}
                  </h3>
                  <p className="text-[12.5px] text-gray-600 leading-relaxed">{card.detail}</p>
                </div>

                <div className="pt-3 border-t border-gray-100 text-[10.5px] text-gray-400 leading-snug">
                  Source basis: {card.sourceNote}
                </div>
              </div>
            );
          })}
        </div>

        {/* Interactive 30-Second Revenue Leak Audit (Provokes Immediate Action) */}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-8 shadow-sm grid grid-cols-1 lg:grid-cols-[1.15fr_0.85fr] gap-8 items-center">
          <div className="space-y-5">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-indigo-600 mb-1">
                30-Second Practice Reality Audit
              </div>
              <h3 className="text-xl sm:text-2xl font-semibold text-gray-950 tracking-tight">
                See what unanswered calls &amp; no-shows cost your desk every year
              </h3>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex justify-between text-xs font-medium text-gray-700 mb-1.5">
                  <span>Missed or peak unanswered enquiries / day</span>
                  <span className="font-mono font-semibold text-gray-950">
                    {missedCallsPerDay} calls/day
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={25}
                  value={missedCallsPerDay}
                  onChange={(e) => setMissedCallsPerDay(Number(e.target.value))}
                  aria-label="Missed calls per day"
                  className="w-full accent-[#4F46E5] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-gray-700 mb-1.5">
                  <span>Average first-visit consult / booking value</span>
                  <span className="font-mono font-semibold text-gray-950">
                    {region === "india"
                      ? `₹${consultValue.toLocaleString("en-IN")}`
                      : `$${consultValue.toLocaleString("en-US")}`}
                  </span>
                </div>
                <input
                  type="range"
                  min={region === "india" ? 500 : 80}
                  max={region === "india" ? 5000 : 800}
                  step={region === "india" ? 100 : 20}
                  value={consultValue}
                  onChange={(e) => setConsultValue(Number(e.target.value))}
                  aria-label="Average booking value"
                  className="w-full accent-[#4F46E5] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs font-medium text-gray-700 mb-1.5">
                  <span>Current OPD / appointment no-show rate</span>
                  <span className="font-mono font-semibold text-gray-950">{noShowPct}%</span>
                </div>
                <input
                  type="range"
                  min={7}
                  max={30}
                  value={noShowPct}
                  onChange={(e) => setNoShowPct(Number(e.target.value))}
                  aria-label="Appointment no-show rate"
                  className="w-full accent-[#4F46E5] cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* High-Contrast Dark Telemetry Output Box */}
          <div className="rounded-2xl bg-[#071426] text-white p-6 sm:p-7 space-y-5 border border-slate-800">
            <div className="space-y-1">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-rose-300">
                Estimated Recoverable Leakage
              </div>
              <div className="text-3xl sm:text-4xl font-bold tracking-tight text-white">
                {formatCurrency(totalAnnualImpact, region)}
                <span className="text-base font-normal text-slate-400"> / year</span>
              </div>
              <div className="text-xs text-slate-300">
                ~{formatCurrency(monthlyImpact, region)} / month across missed-call capture &amp;
                WhatsApp reminder recovery
              </div>
            </div>

            <div className="rounded-xl bg-white/5 border border-white/10 p-3.5 text-xs text-slate-300 space-y-1">
              <div className="flex justify-between">
                <span>Missed call leak alone (50% convert):</span>
                <span className="font-semibold text-white">
                  {formatCurrency(missedCallAnnualLoss, region)}/yr
                </span>
              </div>
              <div className="flex justify-between">
                <span>Google &gt;4.5★ map-pack call boost:</span>
                <span className="font-semibold text-emerald-300">Up to 2.1× Calls</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <Link
                href="/login?mode=signup"
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] px-4 py-2.5 text-xs sm:text-[13px] font-semibold text-white transition-colors"
              >
                <span>Stop the Leak — Sign Up</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
              <a
                href="#hero-try"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 px-4 py-2.5 text-xs sm:text-[13px] font-medium text-white transition-colors"
              >
                <PhoneCall className="w-3.5 h-3.5 text-teal-300" />
                <span>Test Live</span>
              </a>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-gray-400 text-center max-w-4xl mx-auto leading-relaxed">
          Research note: Local clinic call-miss rates (18–27%), specialist no-show benchmarks (19.4%),
          and review conversion figures reflect India vendor audits, academic surveys (Noida,
          Nagaland ART, South Asian RCTs), and global datasets (Cochrane, Yext, Invoca); use your
          own desk logs for exact calibration.
        </p>
      </div>
    </section>
  );
}
