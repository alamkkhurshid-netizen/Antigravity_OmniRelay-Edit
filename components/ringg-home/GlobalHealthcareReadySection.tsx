"use client";

import Link from "next/link";
import {
  Building2,
  Stethoscope,
  ScanLine,
  Globe2,
  ArrowUpRight,
  CheckCircle2,
} from "lucide-react";
import { CountryFlagSvg } from "./CountryFlagSvg";

const HEALTHCARE_FORMATS = [
  {
    id: "clinics",
    title: "Multi-Specialty Clinics",
    tag: "OPD & Specialist Practices",
    summary:
      "Never miss a walk-in or tele-enquiry. Maya books verified doctor slots, issues 2-page Digital Rx with QR verification, and routes 5-star Google reviews.",
    highlights: [
      "Bilingual voice & instant slot sync",
      "Specialty-mapped Digital Rx templates",
      "Automated follow-up & no-show recovery",
    ],
    icon: Stethoscope,
    accent: "bg-teal-100/80 text-teal-800 border-teal-200",
    cardBg: "bg-gradient-to-br from-teal-50/60 via-white to-white border-teal-200/80 hover:border-teal-300",
    checkColor: "text-teal-600",
  },
  {
    id: "hospitals",
    title: "30–500 Bed Hospitals",
    tag: "Multi-Department Access",
    summary:
      "Unify central reception queues, doctor roster lookups, discharge follow-ups, and department handoffs on one auditable Clinic Cloud.",
    highlights: [
      "Department-wise routing & callbacks",
      "Live OPD reconciliation & revenue audit",
      "DoctorConnect clinical control windows",
    ],
    icon: Building2,
    accent: "bg-sky-100/80 text-sky-800 border-sky-200",
    cardBg: "bg-gradient-to-br from-sky-50/60 via-white to-white border-sky-200/80 hover:border-sky-300",
    checkColor: "text-sky-600",
  },
  {
    id: "diagnostics",
    title: "MRI / CT & Diagnostic Chains",
    tag: "High-Volume Lab & Scan Ops",
    summary:
      "Automate pre-scan prep checklists, home sample slot rescheduling, and WhatsApp PDF report delivery with zero per-message markup.",
    highlights: [
      "0% markup Meta Cloud API alerts",
      "Fasting & prep instructions pre-visit",
      "Automated repeat test & family reminders",
    ],
    icon: ScanLine,
    accent: "bg-indigo-100/80 text-indigo-800 border-indigo-200",
    cardBg: "bg-gradient-to-br from-indigo-50/60 via-white to-white border-indigo-200/80 hover:border-indigo-300",
    checkColor: "text-indigo-600",
  },
  {
    id: "dental-ivf-global",
    title: "Dental, IVF & Cross-Border Centres",
    tag: "Procedure & Global Continuity",
    summary:
      "Automate dental chair follow-ups, aligner/implant stage recalls, IVF treatment check-ins, and multilingual Care Pass guidance globally.",
    highlights: [
      "Dental chair & implant stage recall flows",
      "Multi-country dialing & regional packs",
      "Verified mobile Care Passport vault",
    ],
    icon: Globe2,
    accent: "bg-emerald-100/80 text-emerald-800 border-emerald-200",
    cardBg: "bg-gradient-to-br from-emerald-50/60 via-white to-white border-emerald-200/80 hover:border-emerald-300",
    checkColor: "text-emerald-600",
  },
];

const GLOBAL_MARKETS = [
  {
    code: "+91",
    label: "India Primary · +91",
    pillTone: "border-orange-200/90 bg-gradient-to-r from-orange-50/70 via-white to-emerald-50/70 text-gray-800",
  },
  {
    code: "+971",
    label: "UAE · +971",
    pillTone: "border-emerald-200/90 bg-gradient-to-r from-rose-50/60 via-white to-emerald-50/60 text-gray-800",
  },
  {
    code: "+44",
    label: "UK · +44",
    pillTone: "border-blue-200/90 bg-gradient-to-r from-blue-50/65 via-white to-rose-50/55 text-gray-800",
  },
  {
    code: "+1",
    label: "North America · +1",
    pillTone: "border-indigo-200/90 bg-gradient-to-r from-rose-50/60 via-white to-indigo-50/65 text-gray-800",
  },
  {
    code: "+65",
    label: "Singapore · +65",
    pillTone: "border-rose-200/90 bg-gradient-to-r from-rose-50/70 via-white to-gray-50 text-gray-800",
  },
];

export function GlobalHealthcareReadySection() {
  return (
    <section
      id="healthcare-ready"
      className="border-t border-gray-100 bg-white py-20 sm:py-24"
    >
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-800 mb-4">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-600 animate-pulse" />
              Live Today · Global Healthcare Stack
            </div>
            <h2 className="text-3xl sm:text-[42px] font-semibold tracking-tight text-gray-950 leading-[1.12]">
              Built for clinics, hospitals &amp; diagnostics worldwide.
            </h2>
            <p className="mt-4 text-[14.5px] sm:text-[15.5px] text-gray-600 leading-relaxed">
              While Synthycon Flow adapts to any service business, our healthcare stack is
              production-ready out of the box — engineered in India for medical teams
              operating locally or across borders.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/clinic"
              className="inline-flex items-center gap-1.5 rounded-full bg-gray-950 px-5 py-2.5 text-[13.5px] font-medium text-white hover:bg-gray-800 transition-colors"
            >
              Explore Clinics &amp; Hospitals
              <ArrowUpRight className="w-4 h-4" />
            </Link>
            <a
              href="#care-continuum"
              className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-4 py-2.5 text-[13.5px] font-medium text-gray-800 hover:bg-gray-50 transition-colors"
            >
              View Care Continuum
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {HEALTHCARE_FORMATS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className={`group rounded-2xl border p-6 hover:shadow-[0_12px_32px_rgba(15,23,42,0.06)] transition-all duration-300 flex flex-col justify-between ${item.cardBg}`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <div
                      className={`w-10 h-10 rounded-xl border flex items-center justify-center ${item.accent}`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="text-[11px] font-medium text-gray-500 bg-gray-50 border border-gray-200/70 rounded-full px-2.5 py-0.5">
                      {item.tag}
                    </span>
                  </div>

                  <h3 className="text-[17px] font-semibold text-gray-950 tracking-tight mb-2">
                    {item.title}
                  </h3>
                  <p className="text-[13.5px] text-gray-600 leading-relaxed mb-5">
                    {item.summary}
                  </p>
                </div>

                <ul className="space-y-2 border-t border-gray-100 pt-4">
                  {item.highlights.map((hl) => (
                    <li
                      key={hl}
                      className="flex items-start gap-2 text-[12.5px] text-gray-700"
                    >
                      <CheckCircle2 className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${item.checkColor}`} />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* Regional deployment bar with full-color inline vector SVG flags + APAC/MEA/Europe/USA strip */}
        <div className="mt-8 rounded-2xl border border-gray-200/80 bg-gray-50/75 px-5 py-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="text-[12.5px] font-medium text-gray-700">
              Ready for multi-region voice &amp; WhatsApp routing:
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {GLOBAL_MARKETS.map((mkt) => (
                <span
                  key={mkt.label}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-[12px] font-medium shadow-2xs ${mkt.pillTone}`}
                >
                  <CountryFlagSvg code={mkt.code} />
                  <span>{mkt.label}</span>
                </span>
              ))}
            </div>
          </div>

          <div className="pt-2.5 border-t border-gray-200/70 flex flex-wrap items-center justify-between gap-2 text-[12px] text-gray-600">
            <span className="font-medium text-gray-800">
              Ready and serving across <strong className="text-gray-950">APAC · MEA · Europe · USA</strong>
            </span>
            <span className="text-gray-500">
              24/7 timezone-aware voice routing &amp; regional WhatsApp templates
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
