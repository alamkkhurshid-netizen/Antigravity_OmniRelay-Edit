"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { MedicalIcon } from "@/components/icons/medical";

const STAGES = [
  {
    id: "access",
    label: "1. Call & Care Pass",
    badge: "8:40 PM · Before Visit",
    title: "After-hours call becomes a confirmed booking + free Care Pass",
    gap: "Reception closed & paper prescriptions scattered",
    action: "AI voice books Tue 9:30 AM and gifts Meera a free Synthycon family diary with OCR scanning",
    reaches: "Patient + Doctor · Confirmed slot & organized family history",
  },
  {
    id: "operations",
    label: "2. Roster & Rebooking",
    badge: "8:00 AM · Live OPD",
    title: "Visiting doctor gets morning briefing & cancellations auto-refill",
    gap: "Chamber 03 cancels evening session or afternoon chair opens up",
    action: "Outbound AI voice calls affected patients with replacement slots and fills gaps from the waitlist",
    reaches: "Clinic + Patients · Zero silent no-shows or wasted slots",
  },
  {
    id: "consultation",
    label: "3. OPD, MoM & Rx",
    badge: "During & After OPD",
    title: "Spoken instructions turn into approved MoM, digital Rx & reminders",
    gap: "Patients forget spoken advice and medication timings after leaving",
    action: "Doctor approves structured MoM + digital Rx, syncing daily medicine reminders in Care Pass",
    reaches: "Patient · Clear instructions & daily adherence alarms",
  },
  {
    id: "continuity",
    label: "4. Labs & Home Vitals",
    badge: "Between Visits",
    title: "Lab PDFs & home BP readings flow to Doctor Easy View",
    gap: "Reports sit in WhatsApp chats and BP stays in a home notebook",
    action: "Meera uploads her report & logs 126/82 mmHg; doctor reviews in Easy View and sends next steps",
    reaches: "Doctor + Patient · Full clinical context on return visit",
  },
  {
    id: "growth",
    label: "5. Campaigns & GEO",
    badge: "Growth Loop",
    title: "Saturday OPD broadcasts, honest reviews & AI search discovery",
    gap: "New OPD hours stay on a noticeboard and happy visits go unshared",
    action: "Broadcasts across Synthycon Care Pass, WhatsApp & voice, post-visit Google review nudges, and SEO/GEO tracking",
    reaches: "Clinic · Repeat visits & next local family inquiry",
  },
];

export function CareJourneyPreview({ variant = "home" }: { variant?: "home" | "clinic" }) {
  const [activeId, setActiveId] = useState(STAGES[0].id);
  const current = STAGES.find((s) => s.id === activeId) ?? STAGES[0];
  const isClinic = variant === "clinic";

  return (
    <section
      aria-label="Interactive 22-step outpatient care journey preview"
      className={
        isClinic
          ? "w-[min(1280px,calc(100%-80px))] max-md:w-[calc(100%-32px)] mx-auto my-12 rounded-2xl border border-[#e4e4eb] bg-[#faf9f6] p-6 sm:p-8"
          : "py-16 bg-[#FAF9F6] border-y border-slate-200/80"
      }
    >
      <div className={isClinic ? "" : "max-w-6xl mx-auto px-4 sm:px-6"}>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-700">
              <MedicalIcon name="medical-history" size={14} />
              Meera’s 22-Step Outpatient Journey
            </span>
            <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
              One call. A connected course of care.
            </h2>
          </div>
          <Link
            href="/journey"
            className="inline-flex items-center gap-2 self-start md:self-auto rounded-full bg-indigo-700 hover:bg-indigo-800 text-white px-5 py-2.5 text-xs font-semibold transition"
          >
            Explore All 22 Steps <ArrowRight className="size-3.5" />
          </Link>
        </div>

        <div className="flex flex-wrap gap-2 mb-5">
          {STAGES.map((stage) => {
            const active = stage.id === current.id;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => setActiveId(stage.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                  active
                    ? "bg-[#312e81] text-white border-[#312e81]"
                    : "bg-white text-slate-700 border-slate-200 hover:border-indigo-300"
                }`}
              >
                {stage.label}
              </button>
            );
          })}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <span className="text-[11px] font-bold uppercase tracking-widest text-indigo-700">
              {current.badge}
            </span>
            <Link
              href="/journey"
              className="text-xs font-semibold text-indigo-700 hover:underline inline-flex items-center gap-1"
            >
              See full timeline <ArrowRight className="size-3" />
            </Link>
          </div>
          <h3 className="text-lg sm:text-xl font-semibold text-slate-900 mb-4">{current.title}</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl border border-orange-200/80 bg-orange-50/70 p-3.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-orange-800 mb-1">
                Connection Break
              </span>
              <p className="text-xs sm:text-sm font-medium text-slate-800">{current.gap}</p>
            </div>
            <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/70 p-3.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-indigo-800 mb-1">
                Synthycon Action
              </span>
              <p className="text-xs sm:text-sm font-medium text-slate-800">{current.action}</p>
            </div>
            <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-3.5">
              <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-800 mb-1">
                Reaches Destination
              </span>
              <p className="text-xs sm:text-sm font-medium text-slate-800">{current.reaches}</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
