"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown, Sparkles } from "lucide-react";

const CARE_PASS_HIGHLIGHTS = [
  {
    title: "Active-Clinic CRM Sync & Swipe Bookings",
    desc: "DigiYatra-style booking cards with 1-tap Call, WhatsApp Booking, Reschedule & Cancel synced instantly to the exact clinic CRM.",
    benefit: "Zero reception phone tag",
  },
  {
    title: "Patient Report Uploads → CRM Doctor Remarks",
    desc: "Patients upload blood tests & scans to a chronological Reports tab; doctors review in CRM and push remarks back to the patient portal.",
    benefit: "Eliminates WhatsApp photo clutter",
  },
  {
    title: "Daily Care Ring, Health Coins & 6 AM Mission",
    desc: "Streak multipliers (1.5x/2x), 0–1000 Care Score, BP/Sugar sparklines & 60-sec Doctor Tips turn patients into daily active users.",
    benefit: "365-day clinic brand recall",
  },
  {
    title: "AI Handwritten Rx Scanner & Offline Alarms",
    desc: "Gemini scans handwritten prescriptions into structured schedules and downloads offline .ics calendar alarms that work without internet.",
    benefit: "Higher treatment adherence",
  },
  {
    title: "Task-Gated Exclusive Share Pass",
    desc: "Locked by default to protect exclusivity — patients complete 5 clinic referrals or 5 morning missions to unlock 2 weekly share invites.",
    benefit: "Earned word-of-mouth growth",
  },
  {
    title: "MedGemma AI Pop-Up & 108 Emergency Map",
    desc: "Live PIN-code AQI alerts, safe AI health Q&A that routes to clinic booking, and an embedded 1-tap hospital/ambulance map.",
    benefit: "Indispensable daily utility",
  },
];

export function CarePassShowcaseSection() {
  const [expanded, setExpanded] = useState(false);

  return (
    <section className="bg-white border-y border-slate-200 py-16 px-6">
      <div className="max-w-6xl mx-auto space-y-10">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#087fb9]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#087fb9]">
              <Sparkles className="h-3.5 w-3.5" />
              Complimentary Patient Retention Service
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
              Gift Every Patient a{" "}
              <span className="text-[#087fb9]">₹2,988/Year Care Pass</span> — Free for 12 Months.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
              Instead of sending patients home with a paper slip, gift them an exclusive,
              clinic-invited <strong className="text-slate-900">₹2,988/year digital Care Pass</strong>{" "}
              at zero cost to them — syncing prescriptions, lab reports, doctor remarks, daily
              habits, and bookings directly with your CRM.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/patient?demo=1"
                className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-[#087fb9] hover:bg-[#06699a] text-white text-xs font-extrabold shadow-md shadow-[#087fb9]/20 transition"
              >
                Preview Interactive Care Pass
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/clinics#pricing"
                className="inline-flex items-center gap-2 px-5 h-11 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition"
              >
                Included on Selected Plans
              </Link>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl border border-[#087fb9]/30 bg-[#087fb9]/5 hover:bg-[#087fb9]/10 text-[#087fb9] text-xs font-extrabold transition"
              >
                {expanded ? "Hide Details" : "Know More"}
                <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-3xl bg-gradient-to-br from-[#071426] to-[#0B2A4A] text-white border border-[#18bfc5]/30 p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#18bfc5]">
                    Synthycon Care Pass · Clinic VIP Privilege
                  </div>
                  <div className="text-lg font-black text-white mt-0.5">
                    12-Month Complimentary Patient Membership
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs text-slate-400 line-through">₹2,988 / yr</div>
                  <div className="text-base font-black text-[#4ADE80]">₹0 · 12 Months</div>
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-white/10 border border-white/10 p-3">
                  <div className="font-extrabold text-[#4ADE80]">For Patients</div>
                  <p className="text-[11px] text-slate-200 mt-1">
                    Daily Care Ring, Health Coins, Family Hub, Rx Scanner &amp; Instant Doctor Remarks.
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/10 p-3">
                  <div className="font-extrabold text-[#18bfc5]">For Doctors</div>
                  <p className="text-[11px] text-slate-200 mt-1">
                    Organized Follow-Up Reports queue in CRM with 1-click remark &amp; push message.
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/10 p-3">
                  <div className="font-extrabold text-[#FB923C]">For Clinics</div>
                  <p className="text-[11px] text-slate-200 mt-1">
                    Higher repeat visits, task-gated viral referrals, zero-cost camp pop-up alerts, and in-app broadcasts &amp; clinic promotions.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {expanded && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {CARE_PASS_HIGHLIGHTS.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl bg-slate-50 border border-slate-200 p-5 flex flex-col justify-between space-y-3 hover:border-[#087fb9]/50 transition"
              >
                <div className="space-y-1.5">
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#087fb9]/10 text-[#087fb9] text-[10px] font-extrabold uppercase tracking-wider">
                    {item.benefit}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
