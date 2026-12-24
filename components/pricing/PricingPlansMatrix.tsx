"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Globe2,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from "lucide-react";
import { GlareHover, MagicCard, NumberTicker } from "@/components/ui/magic-blocks";

type CurrencyCode = "INR" | "USD";
type PricingSegment = "single" | "chain";

interface CorePlanDef {
  id: string;
  group: "clinic" | "hospital";
  name: string;
  badge: string;
  priceInr: number;
  priceUsd: number;
  billingNote: {
    INR: string;
    USD: string;
  };
  description: string;
  includedLead: string;
  highlights: string[];
  ctaLabel: string;
  ctaHref: string;
  featured: boolean;
  headerTint: string;
  badgeClass: string;
  leadPillClass: string;
}

const CORE_PLANS: CorePlanDef[] = [
  {
    id: "starter",
    group: "clinic",
    name: "Clinic CRM",
    badge: "Starter OS",
    priceInr: 399,
    priceUsd: 5,
    billingNote: {
      INR: "Billed monthly · + 18% GST",
      USD: "Billed monthly · Global USD",
    },
    description:
      "OPD queue, 0% markup WhatsApp booking flow, Care Pass, and patient 360 records.",
    includedLead: "Core Clinic OS:",
    highlights: [
      "Unlimited reception & doctor logins",
      "WhatsApp confirmations & 24h/2h reminders",
      "2-Page Digital Rx & Patient Care Pass",
      "UPI/cash counter & GST billing audit",
    ],
    ctaLabel: "Start Clinic CRM",
    ctaHref: "/login?mode=signup&plan=starter",
    featured: false,
    headerTint: "bg-sky-50/70",
    badgeClass: "bg-white text-sky-900 border border-sky-200",
    leadPillClass: "bg-sky-50 text-sky-900 border border-sky-200/80",
  },
  {
    id: "voice_starter",
    group: "clinic",
    name: "Voice Starter",
    badge: "24/7 Reception",
    priceInr: 2499,
    priceUsd: 29,
    billingNote: {
      INR: "Billed monthly · + 18% GST",
      USD: "Billed monthly · Global USD",
    },
    description:
      "Everything in Clinic CRM plus Synthycon Voice — answering calls and booking slots in <1s.",
    includedLead: "Everything in Clinic CRM, plus:",
    highlights: [
      "250 included Voice AI mins/mo (EN/HI/BN)",
      "Live doctor roster & tariff booking on call",
      "Emergency triage & warm desk escalation",
      "Recordings, transcripts & DPDP auto-purge",
    ],
    ctaLabel: "Launch Voice AI",
    ctaHref: "/login?mode=signup&plan=voice_starter",
    featured: false,
    headerTint: "bg-teal-50/70",
    badgeClass: "bg-white text-teal-900 border border-teal-200",
    leadPillClass: "bg-teal-50 text-teal-900 border border-teal-200/80",
  },
  {
    id: "pro_growth",
    group: "clinic",
    name: "Pro Growth",
    badge: "Popular",
    priceInr: 3499,
    priceUsd: 42,
    billingNote: {
      INR: "Billed monthly · + 18% GST",
      USD: "Billed monthly · Global USD",
    },
    description:
      "Full revenue recovery: inbound pickup, automated recalls, and 5★ Google review growth.",
    includedLead: "Everything in Voice Starter, plus:",
    highlights: [
      "500 included Voice AI mins/mo + recall calls",
      "Post-visit check-in & one-tap Google reviews",
      "30/60/90-day overdue follow-up recovery",
      "Consent-safe WhatsApp & CSV voice campaigns",
    ],
    ctaLabel: "Scale Clinic Growth",
    ctaHref: "/login?mode=signup&plan=pro_growth",
    featured: true,
    headerTint: "bg-gradient-to-b from-indigo-100/90 via-sky-50/80 to-white",
    badgeClass: "bg-[#4F46E5] text-white border border-[#4F46E5]",
    leadPillClass: "bg-indigo-50 text-[#4F46E5] border border-indigo-200",
  },
  {
    id: "hospital",
    group: "hospital",
    name: "Hospital & Chain",
    badge: "Multi-Branch OS",
    priceInr: 7499,
    priceUsd: 89,
    billingNote: {
      INR: "Billed monthly · + 18% GST",
      USD: "Billed monthly · Global USD",
    },
    description:
      "Multi-department hospitals, 50+ doctors, central queues, and multi-branch orchestration.",
    includedLead: "Everything in Pro Growth, plus:",
    highlights: [
      "1,500 Voice AI mins/mo + multi-branch desks",
      "50+ visiting & resident doctor rosters synced",
      "Bulk CSV onboarding & shift dispatch alerts",
      "Dedicated setup engineer & private VPC option",
    ],
    ctaLabel: "Launch Hospital OS",
    ctaHref: "/login?mode=signup&plan=hospital",
    featured: false,
    headerTint: "bg-indigo-50/75",
    badgeClass: "bg-white text-indigo-900 border border-indigo-200",
    leadPillClass: "bg-indigo-50 text-indigo-900 border border-indigo-200/80",
  },
];

const CHAIN_PLANS: CorePlanDef[] = [
  {
    id: "hospital",
    group: "hospital",
    name: "Hospital & Chain Core",
    badge: "2 Branches GEO",
    priceInr: 11498,
    priceUsd: 135,
    billingNote: {
      INR: "Includes 2 GEO branches · +₹2,499/extra branch",
      USD: "Includes 2 GEO branches · +$29/extra branch",
    },
    description:
      "Hospital OS (₹7,499) + 2-Branch AI Search & Maps Autopilot (₹3,999 bundle) for multi-doctor clinics.",
    includedLead: "Includes Core OS + 2 Branches GEO:",
    highlights: [
      "1,500 Voice AI mins/mo + 50+ doctor rosters synced",
      "Full Schema.org JSON-LD, /llms.txt & Bing IndexNow",
      "Zero-PHI Google Review Inbox & Weekly AI Radar",
      "Add extra branches anytime at +₹2,499/br",
    ],
    ctaLabel: "Launch Chain Core",
    ctaHref: "/login?mode=signup&plan=hospital&geo=1&branches=2",
    featured: false,
    headerTint: "bg-sky-50/70",
    badgeClass: "bg-white text-sky-900 border border-sky-200",
    leadPillClass: "bg-sky-50 text-sky-900 border border-sky-200/80",
  },
  {
    id: "specialty_flagship",
    group: "hospital",
    name: "Specialty Flagship",
    badge: "Flagship · 3 Br",
    priceInr: 19999,
    priceUsd: 239,
    billingNote: {
      INR: "Includes 3 GEO branches · +₹2,499/extra branch",
      USD: "Includes 3 GEO branches · +$29/extra branch",
    },
    description:
      "For IVF centres, dental implant clinics, eye & ortho hospitals competing across metros & cross-border corridors.",
    includedLead: "Everything in Chain Core, plus:",
    highlights: [
      "2,000 Voice AI mins/mo + 3 full GEO/AEO branches",
      "Bilingual (EN/HI/BN) & Dhaka cross-border AI prompts",
      "Custom subdomain care.clinic.com + Patient Attribution",
      "₹0 setup fee on Quarterly / Annual billing",
    ],
    ctaLabel: "Choose Flagship",
    ctaHref: "/login?mode=signup&plan=specialty_flagship&geo=1&branches=3",
    featured: true,
    headerTint: "bg-gradient-to-b from-indigo-100/90 via-sky-50/80 to-white",
    badgeClass: "bg-[#4F46E5] text-white border border-[#4F46E5]",
    leadPillClass: "bg-indigo-50 text-[#4F46E5] border border-indigo-200",
  },
  {
    id: "network_chain",
    group: "hospital",
    name: "Diagnostic & Network",
    badge: "10 Branches",
    priceInr: 39999,
    priceUsd: 479,
    billingNote: {
      INR: "Includes 10 GEO branches · +₹2,499/extra branch",
      USD: "Includes 10 GEO branches · +$29/extra branch",
    },
    description:
      "Citywide diagnostic labs and multi-specialty hospital networks uniting central queues with AI Search dominance.",
    includedLead: "Everything in Flagship, plus:",
    highlights: [
      "4,000 Voice AI mins/mo + 10 GEO/AEO branches included",
      "Executive OEM multi-branch AI Visibility Rollup",
      "Deep competitor benchmark sweeps per locality",
      "Dedicated solutions architect & priority desk",
    ],
    ctaLabel: "Scale Network OS",
    ctaHref: "/login?mode=signup&plan=network_chain&geo=1&branches=10",
    featured: false,
    headerTint: "bg-indigo-50/75",
    badgeClass: "bg-white text-indigo-900 border border-indigo-200",
    leadPillClass: "bg-indigo-50 text-indigo-900 border border-indigo-200/80",
  },
  {
    id: "enterprise_chain",
    group: "hospital",
    name: "Enterprise Group",
    badge: "15–50+ Branches",
    priceInr: 59999,
    priceUsd: 719,
    billingNote: {
      INR: "Starting price · Custom VPC & HIS SLA",
      USD: "Starting price · Custom VPC & HIS SLA",
    },
    description:
      "Bespoke healthcare networks with custom EHR/HIS webhooks, private cloud voice, and multi-region compliance.",
    includedLead: "Everything in Network OS, plus:",
    highlights: [
      "15–50+ synced branches & 500+ DOC-ID rosters",
      "Private VPC Voice & custom specialty LLM tuning",
      "Custom HL7/FHIR, HIS, Salesforce & ERP integrations",
      "Quarterly executive growth strategy reviews",
    ],
    ctaLabel: "Talk to Enterprise Desk",
    ctaHref: "#pricing-contact",
    featured: false,
    headerTint: "bg-slate-100/90",
    badgeClass: "bg-slate-900 text-white border border-slate-900",
    leadPillClass: "bg-slate-100 text-slate-900 border border-slate-200",
  },
];

const ENTERPRISE_FEATURES = [
  "Enterprise-ready scale (unlimited branches & 500+ DOC-IDs)",
  "On-premise or private VPC Synthycon Voice deployment",
  "Custom Myna speech-to-text & specialty voice tuning",
  "Custom EHR, HIS, Salesforce & ERP webhook connectors",
  "Dedicated Solutions Architect & Account Manager",
  "Enhanced contractual SLAs & priority 24×7 desk",
] as const;

export function PricingPlansMatrix() {
  const [currency, setCurrency] = useState<CurrencyCode>("INR");
  const [segment, setSegment] = useState<PricingSegment>("single");
  const [includeGeoAddon, setIncludeGeoAddon] = useState<boolean>(false);
  const [chainBranches, setChainBranches] = useState<number>(3);

  const symbol = currency === "INR" ? "₹" : "$";
  const periodLabel = currency === "INR" ? "/ mo + GST" : "/ mo";

  const paygMonthly =
    (currency === "INR" ? 999 : 12) + (includeGeoAddon ? (currency === "INR" ? 3999 : 45) : 0);
  const slabs =
    currency === "INR"
      ? [
          { range: "0 – 250 mins / mo", rate: "₹6.49", note: "Starter PAYG slab" },
          { range: "251 – 500 mins / mo", rate: "₹5.35", note: "Drops automatically" },
          { range: "501 – 1,500+ mins / mo", rate: "₹4.35", note: "High-volume slab" },
        ]
      : [
          { range: "0 – 250 mins / mo", rate: "$0.08", note: "Starter PAYG slab" },
          { range: "251 – 500 mins / mo", rate: "$0.07", note: "Drops automatically" },
          { range: "501 – 1,500+ mins / mo", rate: "$0.05", note: "High-volume slab" },
        ];

  const activePlans = segment === "single" ? CORE_PLANS : CHAIN_PLANS;

  const getDisplayPrice = (plan: CorePlanDef): { amount: number; addonLabel: string | null } => {
    if (segment === "single") {
      if (!includeGeoAddon) return { amount: currency === "INR" ? plan.priceInr : plan.priceUsd, addonLabel: null };
      const addonInr = plan.id === "pro_growth" ? 3499 : 3999;
      const addonUsd = plan.id === "pro_growth" ? 40 : 45;
      const saveInr = plan.id === "pro_growth" ? "₹1,500" : "₹1,000";
      return {
        amount: (currency === "INR" ? plan.priceInr : plan.priceUsd) + (currency === "INR" ? addonInr : addonUsd),
        addonLabel: currency === "INR" ? `Includes +₹${addonInr.toLocaleString("en-IN")} GEO Bundle (Save ${saveInr})` : `Includes +$${addonUsd} GEO Bundle`,
      };
    }
    const base = currency === "INR" ? plan.priceInr : plan.priceUsd;
    const includedBr = plan.id === "hospital" ? 2 : plan.id === "specialty_flagship" ? 3 : plan.id === "network_chain" ? 10 : 15;
    const extraBr = Math.max(0, chainBranches - includedBr);
    const extraRate = currency === "INR" ? 2499 : 29;
    return {
      amount: base + extraBr * extraRate,
      addonLabel:
        extraBr > 0
          ? `${chainBranches} branches (${extraBr} extra × ${symbol}${extraRate.toLocaleString("en-IN")})`
          : `Includes ${includedBr} GEO/AEO + Maps branches`,
    };
  };

  return (
    <section className="bg-white py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Top Bar: Heading + Qonto-style Segmented INR / USD Currency Tabs */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
              A growth plan for every clinic &amp; hospital.
            </h2>
            <p className="text-sm sm:text-base text-gray-600">
              Choose single-clinic plans with modular AI Search (GEO/AEO) add-on, or multi-branch hospital chain packages.
            </p>
          </div>

          {/* Interactive INR / USD Currency Tab Switcher */}
          <div
            role="tablist"
            aria-label="Select pricing currency"
            className="inline-flex self-start md:self-auto items-center rounded-full border border-gray-200 bg-[#F1F5F9] p-1 shadow-2xs shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={currency === "INR"}
              onClick={() => setCurrency("INR")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                currency === "INR"
                  ? "bg-white text-gray-950 shadow-xs"
                  : "text-gray-600 hover:text-gray-950"
              }`}
            >
              <span className="font-bold text-[#0F766E]">₹</span>
              <span>INR (India)</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={currency === "USD"}
              onClick={() => setCurrency("USD")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                currency === "USD"
                  ? "bg-white text-gray-950 shadow-xs"
                  : "text-gray-600 hover:text-gray-950"
              }`}
            >
              <span className="font-bold text-[#4F46E5]">$</span>
              <span>USD (Global)</span>
            </button>
          </div>
        </div>

        {/* Segment Switcher + GEO/AEO Bundle Power Toggle + Branch Stepper */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-slate-50/90 p-3.5 sm:p-4">
          <div
            role="tablist"
            aria-label="Customer profile segment"
            className="inline-flex flex-wrap items-center rounded-xl border border-slate-200 bg-white p-1 shadow-2xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={segment === "single"}
              onClick={() => setSegment("single")}
              className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                segment === "single"
                  ? "bg-[#071426] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-950"
              }`}
            >
              Single Clinic &amp; Growth Ladder
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={segment === "chain"}
              onClick={() => setSegment("chain")}
              className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                segment === "chain"
                  ? "bg-[#4F46E5] text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-950"
              }`}
            >
              Specialty Flagship &amp; Chains (2–50+ Br)
            </button>
          </div>

          {segment === "single" ? (
            <button
              type="button"
              onClick={() => setIncludeGeoAddon((v) => !v)}
              aria-pressed={includeGeoAddon}
              className={`flex items-center justify-between sm:justify-start gap-3 rounded-xl border px-4 py-2.5 text-left transition-all cursor-pointer ${
                includeGeoAddon
                  ? "border-indigo-400 bg-indigo-50/90 shadow-xs"
                  : "border-slate-200 bg-white hover:border-slate-300"
              }`}
            >
              <span
                className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
                  includeGeoAddon ? "bg-[#4F46E5]" : "bg-slate-300"
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform mt-0.5 ${
                    includeGeoAddon ? "translate-x-4.5 ml-0" : "translate-x-0.5"
                  }`}
                />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-slate-950">
                  <Sparkles className="h-3.5 w-3.5 text-[#4F46E5]" />
                  <span>Add AI Search (GEO/AEO) &amp; Google Maps Autopilot</span>
                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                    {currency === "INR" ? "Save ₹1,000–₹1,500/mo" : "Save $14–$19/mo"}
                  </span>
                </div>
                <p className="text-[11px] text-slate-500">
                  Bundled at {currency === "INR" ? "+₹3,499–₹3,999/mo" : "+$40–$45/mo"} vs {currency === "INR" ? "₹4,999" : "$59"} standalone · Zero-PHI GBP &amp; ChatGPT/Gemini radar
                </p>
              </div>
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-indigo-200 bg-white px-4 py-2">
              <span className="text-xs font-semibold text-slate-700">Branches to cover:</span>
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setChainBranches((b) => Math.max(1, b - 1))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="Decrease branch count"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[2.5rem] text-center text-sm font-bold text-[#4F46E5]">
                  {chainBranches}
                </span>
                <button
                  type="button"
                  onClick={() => setChainBranches((b) => Math.min(25, b + 1))}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
                  aria-label="Increase branch count"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              <span className="text-[11px] text-slate-500">
                Extra branches beyond plan quota: {currency === "INR" ? "+₹2,499/mo/branch" : "+$29/mo/branch"}
              </span>
            </div>
          )}
        </div>

        {/* Webflow-Style Category Super-Headers + Joined 4-Column Comparison Grid */}
        <div className="space-y-3">
          {segment === "single" ? (
            <div className="hidden xl:grid xl:grid-cols-4 gap-0 px-1">
              <div className="xl:col-span-3 pr-6 pb-1">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-gray-950">
                  Clinic &amp; Polyclinic Plans
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Start with WhatsApp CRM, add 24/7 inbound Voice AI, or toggle on the AI Search (GEO/AEO) + Maps engine.
                </p>
              </div>
              <div className="xl:col-span-1 pl-6 pb-1">
                <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#4F46E5]">
                  Hospital Platform
                </div>
                <p className="text-xs text-gray-500 mt-0.5">
                  Multi-branch &amp; 50+ synced doctor rosters.
                </p>
              </div>
            </div>
          ) : (
            <div className="px-1">
              <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#4F46E5]">
                High-Ticket Specialty &amp; Multi-Branch Chain Plans (GEO/AEO Included)
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Built for IVF centres, dental implant clinics, diagnostics chains &amp; multi-specialty hospitals · ₹9,999 setup waived on Quarterly/Annual plans.
              </p>
            </div>
          )}

          <div className="rounded-3xl border border-gray-200/95 bg-white shadow-sm overflow-hidden grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-gray-200">
            {activePlans.map((plan) => {
              const { amount, addonLabel } = getDisplayPrice(plan);
              const billingNote = plan.billingNote[currency];
              const resolvedHref =
                plan.ctaHref.startsWith("#")
                  ? plan.ctaHref
                  : segment === "single"
                    ? `${plan.ctaHref}${includeGeoAddon ? "&geo=1" : ""}`
                    : `/login?mode=signup&plan=${plan.id}&geo=1&branches=${chainBranches}`;

              const columnContent = (
                <div className="flex flex-col h-full">
                  {/* Qonto-inspired Top Summary & Header Band */}
                  <div className={`p-6 border-b border-gray-200/80 ${plan.headerTint}`}>
                    <div className="flex items-center justify-between gap-2 min-h-[26px]">
                      <h3 className="text-lg font-semibold tracking-tight text-gray-950">
                        {plan.name}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide shrink-0 ${plan.badgeClass}`}
                      >
                        {plan.badge}
                      </span>
                    </div>

                    <div className="mt-4 flex items-baseline gap-1.5">
                      <span className="text-3xl sm:text-[36px] font-bold tracking-tight text-gray-950">
                        <NumberTicker
                          key={`${plan.id}-${currency}-${amount}`}
                          value={amount}
                          prefix={symbol}
                          durationMs={420}
                        />
                      </span>
                      <span className="text-xs font-medium text-gray-600">{periodLabel}</span>
                    </div>

                    {addonLabel ? (
                      <div className="text-[11px] font-semibold text-[#4F46E5] mt-1">
                        {addonLabel}
                      </div>
                    ) : (
                      <div className="text-[11px] font-medium text-gray-500 mt-1">
                        {billingNote}
                      </div>
                    )}

                    <p className="mt-3 text-xs sm:text-[13px] leading-relaxed text-gray-600 min-h-[56px]">
                      {plan.description}
                    </p>

                    <Link
                      href={resolvedHref}
                      className={`mt-5 w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-semibold transition-colors ${
                        plan.featured
                          ? "bg-[#4F46E5] text-white hover:bg-[#4338CA] shadow-md shadow-indigo-500/20"
                          : "bg-[#071426] text-white hover:bg-slate-800"
                      }`}
                    >
                      {plan.ctaLabel}
                      <ArrowRight className="h-4 w-4" />
                    </Link>

                    <div className="mt-2.5 text-center">
                      <Link
                        href={`/login?mode=signup&plan=${plan.id}&trial=7d${includeGeoAddon || segment === "chain" ? "&geo=1" : ""}`}
                        className="inline-flex items-center gap-1 text-[11.5px] font-medium text-gray-500 hover:text-[#4F46E5] underline decoration-gray-300 underline-offset-4 transition-colors"
                      >
                        7-day free trial
                      </Link>
                    </div>
                  </div>

                  {/* Webflow / Qonto Progressive Inheritance Feature Block */}
                  <div className="p-6 flex-1 bg-white space-y-4">
                    <div
                      className={`inline-flex items-center rounded-md px-2.5 py-1 text-[11px] font-semibold ${plan.leadPillClass}`}
                    >
                      {plan.includedLead}
                    </div>

                    <ul className="space-y-3 text-[13px] text-gray-700">
                      {includeGeoAddon && segment === "single" && (
                        <li className="flex items-start gap-2.5 font-medium text-[#4F46E5]">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#4F46E5]" />
                          <span>Weekly ChatGPT/Gemini AI Radar + Zero-PHI GBP Replies + Attribution</span>
                        </li>
                      )}
                      {plan.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <CheckCircle2
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              plan.featured ? "text-[#4F46E5]" : "text-[#0F766E]"
                            }`}
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );

              if (plan.featured) {
                return (
                  <GlareHover
                    key={plan.id}
                    glareColor="rgba(79, 70, 229, 0.12)"
                    className="h-full"
                  >
                    {columnContent}
                  </GlareHover>
                );
              }

              return (
                <div key={plan.id} className="h-full">
                  {columnContent}
                </div>
              );
            })}
          </div>

          {/* Standalone GEO/AEO Banner for Clinics Keeping Their Own CRM */}
          <div className="rounded-2xl border border-teal-200/90 bg-gradient-to-r from-teal-50/70 via-white to-indigo-50/60 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-white border border-teal-200 text-[#0F766E] flex items-center justify-center shrink-0">
                <Globe2 className="h-4 w-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-gray-950">
                    Already use another Clinic CRM? Get AI Search (GEO/AEO) &amp; Google Maps Standalone
                  </span>
                  <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-[10.5px] font-bold text-teal-900">
                    {currency === "INR" ? "₹4,999/mo · +₹3,499/extra branch" : "$59/mo · +$39/extra branch"}
                  </span>
                </div>
                <p className="text-xs text-gray-600 mt-0.5">
                  Replaces ₹12k–₹20k/mo SEO agencies: SSR Schema entity pages, /llms.txt, Bing IndexNow, Zero-PHI GBP Replies &amp; Weekly AI Visibility Radar.
                </p>
              </div>
            </div>
            <Link
              href="/login?mode=signup&plan=geo_standalone&geo=1"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#071426] hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white shrink-0 transition-colors"
            >
              Start GEO Standalone
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Pay-As-You-Go Model: ₹999 + GST (or $12 / mo) with Progressive Voice Slabs (Directly after 4 Plans) */}
        <MagicCard
          spotlightColor="rgba(79, 70, 229, 0.12)"
          className="relative overflow-hidden rounded-3xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/60 via-white to-teal-50/50 p-6 sm:p-8 shadow-xs"
        >
          <Image
            src="/brand/logos/synthycon-symbol.svg"
            alt=""
            width={260}
            height={260}
            aria-hidden="true"
            className="pointer-events-none select-none absolute -left-10 -bottom-12 w-56 h-56 opacity-[0.045] -rotate-12"
          />
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-[#4F46E5] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                  Pay-As-You-Go Model
                </span>
                <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                  Progressive Tier-Based Voice Rates
                </span>
              </div>

              <h3 className="text-2xl font-semibold tracking-tight text-gray-950">
                {currency === "INR" ? "₹999 + GST" : "$12 / mo"} · CRM &amp; WhatsApp Suite + Voice Agent Pay-As-You-Go
              </h3>

              <p className="text-sm text-gray-600 leading-relaxed max-w-2xl">
                Get full Clinic CRM, 0% Meta markup WhatsApp automation, Digital Rx, and Care Pass for{" "}
                <strong>{currency === "INR" ? "₹999/mo + GST" : "$12/mo"}</strong>, and pay for Voice AI strictly as calls run via progressive usage slabs:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {slabs.map((slab, idx) => (
                  <div
                    key={slab.range}
                    className={`rounded-2xl border bg-white px-4 py-3 shadow-2xs ${
                      idx === 1
                        ? "border-indigo-200"
                        : idx === 2
                          ? "border-teal-200"
                          : "border-gray-200"
                    }`}
                  >
                    <div
                      className={`text-[11px] font-semibold uppercase tracking-wider ${
                        idx === 1
                          ? "text-[#4F46E5]"
                          : idx === 2
                            ? "text-[#0F766E]"
                            : "text-gray-500"
                      }`}
                    >
                      {slab.range}
                    </div>
                    <div
                      className={`mt-1 text-xl font-bold ${
                        idx === 1
                          ? "text-[#4F46E5]"
                          : idx === 2
                            ? "text-[#0F766E]"
                            : "text-gray-950"
                      }`}
                    >
                      {slab.rate}{" "}
                      <span className="text-xs font-medium text-gray-500">/ min</span>
                    </div>
                    <div className="text-[11px] text-gray-500 mt-0.5">{slab.note}</div>
                  </div>
                ))}
              </div>

              <p className="text-[11.5px] text-gray-500">
                Cumulative progressive billing:{" "}
                {currency === "INR"
                  ? "first 250 mins at ₹6.49/min, next 250 mins at ₹5.35/min, and 501+ mins at ₹4.35/min"
                  : "first 250 mins at $0.08/min, next 250 mins at $0.07/min, and 501+ mins at $0.05/min"}{" "}
                from prepaid wallet. Fixed bundles (
                {currency === "INR" ? "₹2,499 / ₹3,499 / ₹7,499" : "$29 / $42 / $89"}) include monthly quotas plus 5★ Review Engine &amp; Recall Campaigns.
              </p>
            </div>

            <div className="lg:col-span-4 flex flex-col items-start lg:items-end gap-3 border-t lg:border-t-0 lg:border-l border-indigo-200/70 pt-5 lg:pt-0 lg:pl-6">
              <div>
                <div className="text-3xl sm:text-4xl font-bold tracking-tight text-gray-950">
                  <NumberTicker
                    key={`payg-${currency}`}
                    value={paygMonthly}
                    prefix={symbol}
                    durationMs={420}
                  />
                  <span className="text-sm font-medium text-gray-500 ml-1">
                    {periodLabel}
                  </span>
                </div>
                <div className="text-xs font-semibold text-[#4F46E5] mt-0.5">
                  + Voice PAYG (
                  {currency === "INR"
                    ? "₹6.49 → ₹5.35 → ₹4.35 / min"
                    : "$0.08 → $0.07 → $0.05 / min"}
                  )
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full lg:justify-end">
                <Link
                  href="/login?mode=signup&plan=payg"
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors shadow-sm"
                >
                  Start Pay-As-You-Go
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#pricing-contact"
                  className="inline-flex items-center justify-center rounded-full border border-gray-300 bg-white hover:bg-gray-50 px-4 py-2.5 text-xs font-semibold text-gray-900 transition-colors"
                >
                  Talk to Solutions
                </a>
              </div>
              <div className="w-full text-left lg:text-right">
                <Link
                  href="/login?mode=signup&plan=payg&trial=7d"
                  className="text-[11.5px] font-medium text-gray-600 hover:text-[#4F46E5] underline decoration-gray-300 underline-offset-4 transition-colors"
                >
                  7-day free trial
                </Link>
              </div>
            </div>
          </div>
        </MagicCard>

        {/* Full-Width Dark Enterprise Section (Directly after Pay-As-You-Go) */}
        <div className="rounded-3xl border border-slate-800 bg-[#071426] text-white p-7 sm:p-10 shadow-xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-5 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-teal-300">
              <Building2 className="w-3.5 h-3.5" />
              Custom Scale &amp; Dedicated SLA
            </div>
            <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              Enterprise
            </h3>
            <p className="text-sm text-slate-300 leading-relaxed max-w-md">
              For hospital networks, multi-city diagnostic chains, and custom multi-vertical organizations needing a flexible, dedicated deployment.
            </p>
            <div className="pt-1">
              <a
                href="#pricing-contact"
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] px-7 py-3 text-xs sm:text-sm font-semibold text-white transition-colors shadow-lg shadow-indigo-500/25"
              >
                Talk to us
                <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4 lg:border-l lg:border-white/10 lg:pl-8">
            <div className="inline-flex items-center rounded-md bg-white/10 px-3 py-1 text-xs font-semibold text-teal-200">
              Everything in Hospital &amp; Chain, plus:
            </div>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-[13px] text-slate-200">
              {ENTERPRISE_FEATURES.map((feat) => (
                <li key={feat} className="flex items-start gap-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-300" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Visiting Doctor DOC-ID & Synthycon Care Pass (Directly Below Pay-As-You-Go Plan) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
          <MagicCard
            spotlightColor="rgba(15, 118, 110, 0.1)"
            className="rounded-2xl border border-gray-200/90 bg-[#F8FAFC] p-6"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-[#0F766E] flex items-center justify-center shrink-0">
                <Stethoscope className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-gray-950">
                    Visiting Doctor DOC-ID
                  </h3>
                  <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                    {symbol}0 Free Forever
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">
                  For specialists practicing across multiple linked polyclinics or hospitals — includes your portable DOC-ID schedule, cross-clinic slot lock, and 8:00 AM sitting alerts.
                </p>
              </div>
            </div>
            <div className="mt-5">
              <Link
                href="/login?next=/app/settings"
                className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white hover:bg-gray-50 px-5 py-2.5 text-xs font-semibold text-gray-900 transition-colors"
              >
                Claim DOC-ID Free
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </MagicCard>

          <MagicCard
            spotlightColor="rgba(5, 150, 105, 0.1)"
            className="rounded-2xl border border-emerald-200/90 bg-emerald-50/50 p-6"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-gray-950">
                    Synthycon Care Pass (Patient Companion)
                  </h3>
                  <span className="rounded-full bg-white border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    Complimentary 12 Months
                  </span>
                </div>
                <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">
                  Normally {currency === "INR" ? "₹249/month (₹2,988/year)" : "$3/month"}, unlocked{" "}
                  {symbol}0 for registered patients of active Synthycon clinics — includes 2-Page Digital Rx, offline pill alarms, 3D companion AI reminder calls, Consultation MOM summaries, and doctor-controlled follow-up.
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Link
                href="/alternatives"
                className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-white hover:bg-emerald-50 px-5 py-2.5 text-xs font-semibold text-emerald-950 transition-colors"
              >
                Compare vs Wati &amp; Gallabox
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/#custom-voice-flow"
                className="text-xs font-semibold text-[#4F46E5] hover:underline"
              >
                Need multi-branch volume pricing? →
              </Link>
            </div>
          </MagicCard>
        </div>
      </div>
    </section>
  );
}
