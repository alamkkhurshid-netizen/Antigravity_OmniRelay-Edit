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
  Stethoscope,
} from "lucide-react";
import { MedicalIcon } from "@/components/icons/medical";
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
    name: "Clinic Core",
    badge: "OPD & WhatsApp OS",
    priceInr: 999,
    priceUsd: 12,
    billingNote: {
      INR: "Billed monthly · +18% GST (Annual via B2B Desk)",
      USD: "USD reference · Global invoice via B2B Desk",
    },
    description:
      "Unlimited doctors, Live Queue, Quick Actions, Digital Rx, Vaccines & 0% markup WhatsApp CRM.",
    includedLead: "Included in Clinic Core:",
    highlights: [
      "Unlimited doctors, reception logins & custom tariffs",
      "0% markup Meta WhatsApp booking, T-24h/2h & delay alerts",
      "Quick Actions: Walk-in tokens, OPD delay & Live Queue",
      "2-Page Digital Rx, IAP/UIP Vaccines & Free Care Pass",
      "UPI/cash counter, GST audit & Docs Assistant (no Voice)",
    ],
    ctaLabel: "Start Clinic Core",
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
    badge: "Solo Clinic AI",
    priceInr: 2999,
    priceUsd: 35,
    billingNote: {
      INR: "Billed monthly · +18% GST (Annual via B2B Desk)",
      USD: "USD reference · Global invoice via B2B Desk",
    },
    description:
      "Everything in Clinic Core plus 150 Voice AI mins, Day-Before follow-ups, Morning Brief & Assistant.",
    includedLead: "Everything in Clinic Core, plus:",
    highlights: [
      "150 included Voice AI mins/mo (EN/HI/BN) · ₹6/min extra",
      "24/7 AI Receptionist + Pre-connect missed-call recovery",
      "Day-Before Voice Follow-Up & Lab-Prep Calls (shared pool)",
      "8:00 AM Daily Owner WhatsApp Morning Brief",
      "Clinic AI Assistant (Copilot) & Visit Notes Scribe (150/mo)",
      "Clinical Report OCR Watchlist (100/mo) & 30-day recordings",
    ],
    ctaLabel: "Launch Voice Starter",
    ctaHref: "/login?mode=signup&plan=voice_starter",
    featured: false,
    headerTint: "bg-teal-50/70",
    badgeClass: "bg-white text-teal-900 border border-teal-200",
    leadPillClass: "bg-teal-50 text-teal-900 border border-teal-200/80",
  },
  {
    id: "pro_growth",
    group: "clinic",
    name: "Pro Growth Suite",
    badge: "Popular",
    priceInr: 4999,
    priceUsd: 59,
    billingNote: {
      INR: "Billed monthly · +18% GST (Annual via B2B Desk)",
      USD: "USD reference · Global invoice via B2B Desk",
    },
    description:
      "Complete Autonomous Clinic Growth OS: 300 Voice mins, Full 13-Lang Scribe, Admin & Growth Agents.",
    includedLead: "Everything in Voice Starter, plus:",
    highlights: [
      "300 included Voice AI mins/mo · ₹6/min extra (₹600 top-up)",
      "Full 13-Language Visit Notes Scribe & Priority Report OCR",
      "Autonomous Admin Watchdog (leave collisions, nudges, labs)",
      "Growth Officer AI (Day 14/30/90/180 check-ins & 90d lab recall)",
      "Zero-PHI Google Review & QR Engine + Branded Email",
      "Health Camp Broadcasts + Meta CAPI walk-in attribution",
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
    name: "Hospital & Multi-Branch",
    badge: "Up to 25 Branches",
    priceInr: 14999,
    priceUsd: 179,
    billingNote: {
      INR: "Billed monthly · +18% GST (₹5.50/min extra)",
      USD: "USD reference · Global invoice via B2B Desk",
    },
    description:
      "Multi-department hospitals, 50+ synced doctors, multi-branch rollups & dedicated onboarding.",
    includedLead: "Everything in Pro Growth, plus:",
    highlights: [
      "1,000 included Voice AI mins/mo · ₹5.50/min overage",
      "Up to 25 synced branches & multi-chamber rosters",
      "50+ visiting/resident DOC-ID schedules & bulk CSV import",
      "Multi-branch executive analytics & shift dispatch alerts",
      "Dedicated setup engineer & private VPC deployment option",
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
    priceInr: 18498,
    priceUsd: 219,
    billingNote: {
      INR: "Includes 2 GEO branches · +₹2,499/extra branch",
      USD: "Includes 2 GEO branches · +$29/extra branch",
    },
    description:
      "Hospital OS (₹14,999, 1,000 Voice mins) + 2-Branch AI Search & Maps Autopilot (₹3,499 bundle).",
    includedLead: "Includes Hospital OS + 2 Branches GEO:",
    highlights: [
      "1,000 Voice AI mins/mo + 50+ doctor rosters synced",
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
    priceInr: 21999,
    priceUsd: 259,
    billingNote: {
      INR: "Includes 3 GEO branches · +₹2,499/extra branch",
      USD: "Includes 3 GEO branches · +$29/extra branch",
    },
    description:
      "For IVF centres, dental implant clinics, eye & ortho hospitals competing across metros & cross-border corridors.",
    includedLead: "Everything in Chain Core, plus:",
    highlights: [
      "1,500 Voice AI mins/mo + 3 full GEO/AEO branches",
      "Full 13-Language Visit Notes Scribe & Growth Officer AI",
      "Custom subdomain care.clinic.com + Meta CAPI Attribution",
      "₹0 setup fee on annual enterprise agreements",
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
    priceInr: 44999,
    priceUsd: 539,
    billingNote: {
      INR: "Includes 10 GEO branches · +₹2,499/extra branch",
      USD: "Includes 10 GEO branches · +$29/extra branch",
    },
    description:
      "Citywide diagnostic labs and multi-specialty hospital networks uniting central queues with AI Search dominance.",
    includedLead: "Everything in Flagship, plus:",
    highlights: [
      "3,500 Voice AI mins/mo + 10 GEO/AEO branches included",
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
    priceInr: 64999,
    priceUsd: 779,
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

const PLAN_DELIVERABLES_MATRIX: Array<{
  category: string;
  deliverable: string;
  starter: string;
  payg: string;
  voiceStarter: string;
  proGrowth: string;
  hospital: string;
}> = [
  {
    category: "Clinic OS & Queue",
    deliverable: "Doctors & Reception Staff Logins",
    starter: "Unlimited",
    payg: "Unlimited",
    voiceStarter: "Unlimited",
    proGrowth: "Unlimited",
    hospital: "Unlimited",
  },
  {
    category: "Clinic OS & Queue",
    deliverable: "Quick Actions (OPD Delay, Walk-In Token, Live Queue Alerts)",
    starter: "Included",
    payg: "Included",
    voiceStarter: "Included",
    proGrowth: "Included",
    hospital: "Multi-Branch",
  },
  {
    category: "WhatsApp (0% Markup)",
    deliverable: "0% Markup Direct Meta WABA + Booking + T-24h / T-2h Reminders",
    starter: "Included (0% Markup)",
    payg: "Included (0% Markup)",
    voiceStarter: "Included (0% Markup)",
    proGrowth: "Included (0% Markup)",
    hospital: "Included (0% Markup)",
  },
  {
    category: "Digital Rx & Patient",
    deliverable: "2-Page Printable Digital Rx, Pediatric IAP Vaccines & Free Care Pass",
    starter: "Included",
    payg: "Included",
    voiceStarter: "Included",
    proGrowth: "Included",
    hospital: "Included",
  },
  {
    category: "AI Voice Receptionist",
    deliverable: "24/7 Multilingual Voice AI (EN/HI/BN) + Pre-Connect Missed-Call Recovery",
    starter: "Upgrade anytime",
    payg: "PAYG (₹6.50→₹5.49/m)",
    voiceStarter: "150 mins/mo (₹6/m)",
    proGrowth: "300 mins/mo (₹6/m)",
    hospital: "1,000 mins/mo (₹5.50/m)",
  },
  {
    category: "Follow-Up Voice",
    deliverable: "Day-Before Automated Follow-Up & Lab-Prep Voice Calls",
    starter: "WhatsApp only",
    payg: "WhatsApp + Wallet Voice",
    voiceStarter: "Shared 150m pool",
    proGrowth: "Shared 300m pool",
    hospital: "Shared 1,000m pool",
  },
  {
    category: "Doctor AI Suite",
    deliverable: "Clinic AI Assistant (Copilot Text/Voice) + 8 AM Owner Morning Brief",
    starter: "Docs Bot only",
    payg: "Docs Bot only",
    voiceStarter: "Included (Capped)",
    proGrowth: "Full Suite",
    hospital: "Full + Multi-Branch",
  },
  {
    category: "Clinical Scribe & OCR",
    deliverable: "13-Language Visit Notes Scribe + Gemini Lab Report OCR Watchlist",
    starter: "Preview only",
    payg: "Preview only",
    voiceStarter: "150 Scribe / 100 OCR",
    proGrowth: "Full Clinic Priority",
    hospital: "Full Hospital Priority",
  },
  {
    category: "Autonomous Agents",
    deliverable: "Admin Watchdog (Leave Collisions, Backlog) & Growth Officer (14/30/90/180d)",
    starter: "—",
    payg: "—",
    voiceStarter: "—",
    proGrowth: "Full ADM + GRW",
    hospital: "Multi-Branch Rollup",
  },
  {
    category: "Reviews & Campaigns",
    deliverable: "Zero-PHI Google Review & QR Engine, Broadcasts, Branded Email & Meta CAPI",
    starter: "—",
    payg: "—",
    voiceStarter: "—",
    proGrowth: "Included",
    hospital: "Included",
  },
  {
    category: "Multi-Branch Scale",
    deliverable: "Locations Included + Bulk CSV Roster + Dedicated Engineer / VPC",
    starter: "1 Location",
    payg: "1 Location",
    voiceStarter: "2 Locations",
    proGrowth: "5 Locations",
    hospital: "Up to 25 + VPC",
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
    (currency === "INR" ? 1499 : 18) + (includeGeoAddon ? (currency === "INR" ? 3999 : 45) : 0);
  const slabs =
    currency === "INR"
      ? [
          { range: "0 – 250 mins / mo", rate: "₹6.50", note: "Voice Flex PAYG slab" },
          { range: "251 – 500 mins / mo", rate: "₹5.99", note: "Drops automatically" },
          { range: "501 – 1,500+ mins / mo", rate: "₹5.49", note: "High-volume slab" },
        ]
      : [
          { range: "0 – 250 mins / mo", rate: "$0.08", note: "Voice Flex PAYG slab" },
          { range: "251 – 500 mins / mo", rate: "$0.07", note: "Drops automatically" },
          { range: "501 – 1,500+ mins / mo", rate: "$0.06", note: "High-volume slab" },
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
                  <MedicalIcon name="health-dashboard" size={14} className="text-[#4F46E5]" />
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
                        href={`/login?mode=signup&plan=${plan.id}&trial=7d${includeGeoAddon || segment === "chain" ? "&geo=1" : ""}${segment === "chain" ? `&branches=${chainBranches}` : ""}`}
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

        {/* Deliverables Comparison Table — What You Get Against Every Plan */}
        <div className="rounded-3xl border border-gray-200/95 bg-white shadow-xs overflow-hidden">
          <div className="border-b border-gray-200 bg-slate-50/80 px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-semibold text-gray-950">
                Complete Plan Deliverables Breakdown
              </h3>
              <p className="text-xs text-gray-600 mt-0.5">
                Exact capabilities included in every Phase 1 plan, with zero hidden add-ons for doctors or reminders.
              </p>
            </div>
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-semibold text-emerald-800 self-start sm:self-auto">
              Annual &amp; USD Agreements via B2B Desk
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
              <thead>
                <tr className="border-b border-gray-200 bg-white text-gray-950">
                  <th className="py-3.5 px-4 font-semibold min-w-[230px]">Included Deliverable</th>
                  <th className="py-3.5 px-3 font-semibold text-center whitespace-nowrap">Clinic Core<br /><span className="text-[11px] font-bold text-[#0F766E]">₹999 / $12</span></th>
                  <th className="py-3.5 px-3 font-semibold text-center whitespace-nowrap">Voice Flex (PAYG)<br /><span className="text-[11px] font-bold text-[#0F766E]">₹1,499 / $18</span></th>
                  <th className="py-3.5 px-3 font-semibold text-center whitespace-nowrap">Voice Starter<br /><span className="text-[11px] font-bold text-[#0F766E]">₹2,999 / $35</span></th>
                  <th className="py-3.5 px-3 font-semibold text-center whitespace-nowrap bg-indigo-50/70 text-[#4F46E5]">Pro Growth Suite<br /><span className="text-[11px] font-bold">₹4,999 / $59</span></th>
                  <th className="py-3.5 px-3 font-semibold text-center whitespace-nowrap">Hospital OS<br /><span className="text-[11px] font-bold text-[#0F766E]">₹14,999 / $179</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {PLAN_DELIVERABLES_MATRIX.map((row) => (
                  <tr key={row.deliverable} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-medium text-gray-900">
                      <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        {row.category}
                      </span>
                      {row.deliverable}
                    </td>
                    <td className="py-3 px-3 text-center text-gray-700">{row.starter}</td>
                    <td className="py-3 px-3 text-center text-gray-700">{row.payg}</td>
                    <td className="py-3 px-3 text-center text-gray-700 font-medium">{row.voiceStarter}</td>
                    <td className="py-3 px-3 text-center bg-indigo-50/40 font-semibold text-[#4F46E5]">{row.proGrowth}</td>
                    <td className="py-3 px-3 text-center text-gray-800 font-medium">{row.hospital}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pay-As-You-Go Model: ₹1,499 + GST (or $18 / mo) with Progressive Voice Slabs (Directly after 4 Plans) */}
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
                {currency === "INR" ? "₹1,499 + GST" : "$18 / mo"} · Voice Flex: Clinic Core + Voice AI Pay-As-You-Go
              </h3>

              <p className="text-sm text-gray-600 leading-relaxed max-w-2xl">
                Get everything in Clinic Core (unlimited doctors, 0% markup WhatsApp, Quick Actions, Digital Rx &amp; Care Pass) for{" "}
                <strong>{currency === "INR" ? "₹1,499/mo + GST" : "$18/mo"}</strong>, plus 24/7 AI Voice Receptionist &amp; missed-call recovery via progressive wallet slabs:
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
                  ? "first 250 mins at ₹6.50/min, next 250 mins at ₹5.99/min, and 501+ mins at ₹5.49/min"
                  : "first 250 mins at $0.08/min, next 250 mins at $0.07/min, and 501+ mins at $0.06/min"}{" "}
                from prepaid wallet. Bundled Voice tiers (
                {currency === "INR" ? "₹2,999 / ₹4,999 / ₹14,999" : "$35 / $59 / $179"}) include monthly voice minutes, Visit Notes Scribe, Morning Brief &amp; AI Agents.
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
                    ? "₹6.50 → ₹5.99 → ₹5.49 / min"
                    : "$0.08 → $0.07 → $0.06 / min"}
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
                  For specialists practicing across multiple linked polyclinics or hospitals. Includes your portable DOC-ID schedule, cross-clinic slot lock, and 8:00 AM sitting alerts.
                </p>
              </div>
            </div>
            <div className="mt-5">
              <Link
                href="/login?mode=signup&plan=free"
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
                  {symbol}0 for registered patients of active Synthycon clinics. Includes 2-Page Digital Rx, offline pill alarms, 3D companion AI reminder calls, Consultation MOM summaries, and doctor-controlled follow-up.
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
