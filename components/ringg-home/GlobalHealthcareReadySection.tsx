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
    accent: "bg-teal-50 text-teal-700 border-teal-200",
  },
  {
    id: "hospitals",
    title: "30–150 Bed Hospitals",
    tag: "Multi-Department Access",
    summary:
      "Unify central reception queues, doctor roster lookups, discharge follow-ups, and department handoffs on one auditable Clinic Cloud.",
    highlights: [
      "Department-wise routing & callbacks",
      "Live OPD reconciliation & revenue audit",
      "DoctorConnect clinical control windows",
    ],
    icon: Building2,
    accent: "bg-sky-50 text-sky-700 border-sky-200",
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
    accent: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  {
    id: "cross-border",
    title: "IVF & Cross-Border Centres",
    tag: "International Patient Care",
    summary:
      "Deliver timezone-aware post-procedure guidance, Care Passport vaults, and multilingual voice check-ins for local and overseas patients.",
    highlights: [
      "Multi-country dialing & regional packs",
      "Family Circle caregiver permissions",
      "Verified mobile Care Passport vault",
    ],
    icon: Globe2,
    accent: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
];

const GLOBAL_MARKETS = [
  { flag: "🇮🇳", label: "India Primary · +91" },
  { flag: "🇦🇪", label: "UAE · +971" },
  { flag: "🇬🇧", label: "UK · +44" },
  { flag: "🇺🇸", label: "North America · +1" },
  { flag: "🇸🇬", label: "Singapore · +65" },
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
            <p className="mt-4 text-[15px] sm:text-[16px] text-gray-600 leading-relaxed">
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
                className="group rounded-2xl border border-gray-200/85 bg-white p-6 hover:border-teal-300/80 hover:shadow-[0_12px_32px_rgba(15,23,42,0.06)] transition-all duration-300 flex flex-col justify-between"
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
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                      <span>{hl}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* Regional deployment bar */}
        <div className="mt-8 rounded-2xl border border-gray-200/80 bg-gray-50/70 px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="text-[12.5px] font-medium text-gray-700">
            Ready for multi-region voice &amp; WhatsApp routing:
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {GLOBAL_MARKETS.map((mkt) => (
              <span
                key={mkt.label}
                className="inline-flex items-center gap-1.5 rounded-full bg-white border border-gray-200/80 px-3 py-1 text-[12px] font-medium text-gray-700 shadow-2xs"
              >
                <span>{mkt.flag}</span>
                <span>{mkt.label}</span>
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
