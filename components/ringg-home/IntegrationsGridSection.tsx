"use client";

import { useState } from "react";
import Image from "next/image";
import {
  FileSpreadsheet,
  Webhook,
  ShoppingBag,
  Calendar,
  FileText,
  CreditCard,
  MessageCircle,
  Sparkles,
  Building2,
  Star,
  Database,
  Globe,
  PhoneCall,
  Terminal,
} from "lucide-react";

type CategoryKey = "all" | "messaging" | "ops" | "clinic";

type AppConnector = {
  name: string;
  desc: string;
  category: Exclude<CategoryKey, "all">;
  icon: React.ComponentType<{ className?: string }>;
  accent: string;
  eventSample: string;
};

const ORCHESTRATED_APPS: AppConnector[] = [
  {
    name: "WhatsApp Cloud API",
    desc: "Booking cards, prep PDFs & 0% markup",
    category: "messaging",
    icon: MessageCircle,
    accent: "bg-emerald-50 text-emerald-600 border-emerald-200/70",
    eventSample: "whatsapp.template.sent → Instant booking card delivered (0% markup)",
  },
  {
    name: "Google Calendar",
    desc: "Live doctor & team slot lock on call",
    category: "ops",
    icon: Calendar,
    accent: "bg-blue-50 text-blue-600 border-blue-200/70",
    eventSample: "calendar.slot.locked → Dr. Sengupta · 11:30 AM confirmed",
  },
  {
    name: "Hospital HMS & CRMs",
    desc: "Overlay front-desk automation via REST",
    category: "clinic",
    icon: Building2,
    accent: "bg-cyan-50 text-cyan-700 border-cyan-200/70",
    eventSample: "hms.patient.synced → OPD token #14 pushed to clinic desk",
  },
  {
    name: "Patient Care Pass",
    desc: "2-page Digital Rx & pill dose alarms",
    category: "clinic",
    icon: Database,
    accent: "bg-teal-50 text-teal-700 border-teal-200/70",
    eventSample: "carepass.issued → QR vault + 8:00 PM dose alarm active",
  },
  {
    name: "Meta Ads & CAPI",
    desc: "Send verified walk-in attribution back",
    category: "messaging",
    icon: Sparkles,
    accent: "bg-indigo-50 text-indigo-600 border-indigo-200/70",
    eventSample: "meta.capi.purchase → Verified appointment ROAS attributed",
  },
  {
    name: "Google Business Reviews",
    desc: "Route happy visits to 5★ public reviews",
    category: "messaging",
    icon: Star,
    accent: "bg-amber-50 text-amber-600 border-amber-200/70",
    eventSample: "review.guard.routed → 5★ patient invited to Google review",
  },
  {
    name: "Razorpay & Cashfree",
    desc: "Collect booking deposits & GST invoices",
    category: "ops",
    icon: CreditCard,
    accent: "bg-sky-50 text-sky-600 border-sky-200/70",
    eventSample: "payment.captured → ₹500 slot advance reconciled",
  },
  {
    name: "PDF & Knowledge RAG",
    desc: "Answer enquiries from uploaded tariffs",
    category: "clinic",
    icon: FileText,
    accent: "bg-slate-100 text-slate-700 border-slate-200",
    eventSample: "rag.tariff.matched → Grounded MRI tariff quoted in 320ms",
  },
  {
    name: "Google Sheets",
    desc: "Live call logs & daily roster exports",
    category: "ops",
    icon: FileSpreadsheet,
    accent: "bg-emerald-50 text-emerald-700 border-emerald-200/70",
    eventSample: "sheets.row.appended → Daily call outcome logged automatically",
  },
  {
    name: "Typeform & Web Leads",
    desc: "Turn incoming form leads into callbacks",
    category: "messaging",
    icon: Globe,
    accent: "bg-zinc-100 text-zinc-800 border-zinc-200",
    eventSample: "lead.form.triggered → Maya callback initiated in 1.2s",
  },
  {
    name: "Shopify & Storefronts",
    desc: "Recover carts & track orders by voice",
    category: "ops",
    icon: ShoppingBag,
    accent: "bg-lime-50 text-lime-700 border-lime-200/70",
    eventSample: "order.status.checked → Automated COD confirmation call sent",
  },
  {
    name: "Custom Webhooks",
    desc: "JSON webhooks & transcript streaming",
    category: "clinic",
    icon: Webhook,
    accent: "bg-orange-50 text-orange-600 border-orange-200/70",
    eventSample: "POST /v1/webhook/call.ended → Signed JSON delivered in 180ms",
  },
];

const INBOUND_TRIGGERS = [
  { label: "Maya Voice Desk", icon: PhoneCall, color: "text-teal-700 bg-teal-50" },
  { label: "WhatsApp Cloud", icon: MessageCircle, color: "text-emerald-700 bg-emerald-50" },
  { label: "Web & Ad Leads", icon: Globe, color: "text-indigo-700 bg-indigo-50" },
];

const SYNC_TARGETS = [
  { label: "Google Calendar", icon: Calendar, color: "text-blue-700 bg-blue-50" },
  { label: "Hospital HMS / CRM", icon: Building2, color: "text-cyan-700 bg-cyan-50" },
  { label: "Payments & Sheets", icon: CreditCard, color: "text-amber-700 bg-amber-50" },
];

const FILTERS: Array<{ id: CategoryKey; label: string }> = [
  { id: "all", label: "All Connectors (12)" },
  { id: "clinic", label: "Clinics & APIs" },
  { id: "messaging", label: "WhatsApp & Ads" },
  { id: "ops", label: "Calendar & Payments" },
];

export function IntegrationsGridSection() {
  const [filter, setFilter] = useState<CategoryKey>("all");
  const [selectedApp, setSelectedApp] = useState<AppConnector>(ORCHESTRATED_APPS[0]);

  const visibleApps =
    filter === "all"
      ? ORCHESTRATED_APPS
      : ORCHESTRATED_APPS.filter((a) => a.category === filter);

  return (
    <section className="bg-white py-20 sm:py-24 px-5 sm:px-8 border-b border-gray-100">
      <div className="max-w-5xl mx-auto space-y-10">
        {/* Crisp Centered Heading */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <h2 className="text-3xl sm:text-[42px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
            One intelligent layer
            <br />
            to orchestrate all your apps.
          </h2>
          <p className="text-[14px] sm:text-[15px] text-gray-500">
            Inbound voice, WhatsApp, and web leads flow through one orchestration bus directly
            into your calendars, clinic HMS, payments, and analytics.
          </p>
        </div>

        {/* Sleek Converging Animated Beam Hub (Triggers -> Synthycon -> Endpoints) */}
        <div className="rounded-3xl border border-gray-200/85 bg-[#FAFAFA] p-5 sm:p-8 relative overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_140px_1fr] items-center gap-6 relative">
            {/* Curved Animated Beam SVG Paths (Desktop md+) */}
            <svg
              viewBox="0 0 900 220"
              fill="none"
              className="hidden md:block pointer-events-none absolute inset-0 w-full h-full"
              preserveAspectRatio="none"
            >
              {/* Left 3 -> Center (450, 110) */}
              <path id="hub-in-1" d="M 240 36 C 340 36, 360 110, 445 110" stroke="#CBD5E1" strokeWidth="1.6" />
              <path id="hub-in-2" d="M 240 110 L 445 110" stroke="#CBD5E1" strokeWidth="1.6" />
              <path id="hub-in-3" d="M 240 184 C 340 184, 360 110, 445 110" stroke="#CBD5E1" strokeWidth="1.6" />
              {/* Center (455, 110) -> Right 3 */}
              <path id="hub-out-1" d="M 455 110 C 540 110, 560 36, 660 36" stroke="#CBD5E1" strokeWidth="1.6" />
              <path id="hub-out-2" d="M 455 110 L 660 110" stroke="#CBD5E1" strokeWidth="1.6" />
              <path id="hub-out-3" d="M 455 110 C 540 110, 560 184, 660 184" stroke="#CBD5E1" strokeWidth="1.6" />

              <circle r="3.5" fill="#0F766E">
                <animateMotion dur="2s" repeatCount="indefinite"><mpath href="#hub-in-1" /></animateMotion>
              </circle>
              <circle r="3.5" fill="#059669">
                <animateMotion dur="1.7s" repeatCount="indefinite"><mpath href="#hub-in-2" /></animateMotion>
              </circle>
              <circle r="3.5" fill="#4F46E5">
                <animateMotion dur="2.2s" repeatCount="indefinite"><mpath href="#hub-in-3" /></animateMotion>
              </circle>
              <circle r="3.5" fill="#0284C7">
                <animateMotion dur="1.9s" repeatCount="indefinite"><mpath href="#hub-out-1" /></animateMotion>
              </circle>
              <circle r="3.5" fill="#0F766E">
                <animateMotion dur="1.6s" repeatCount="indefinite"><mpath href="#hub-out-2" /></animateMotion>
              </circle>
              <circle r="3.5" fill="#D97706">
                <animateMotion dur="2.1s" repeatCount="indefinite"><mpath href="#hub-out-3" /></animateMotion>
              </circle>
            </svg>

            {/* Left Column: Triggers */}
            <div className="space-y-3 relative z-10">
              {INBOUND_TRIGGERS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="rounded-xl border border-gray-200/90 bg-white px-3.5 py-2.5 shadow-2xs flex items-center gap-3 max-w-[260px] mx-auto md:mx-0"
                  >
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.color}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-semibold text-gray-900">{item.label}</span>
                  </div>
                );
              })}
            </div>

            {/* Center Node: Synthycon Core */}
            <div className="relative z-10 flex flex-col items-center justify-center">
              <div className="synthycon-border-beam-wrap rounded-2xl shadow-lg">
                <div className="rounded-[14px] bg-[#071426] p-4 flex flex-col items-center justify-center w-24 h-24">
                  <Image
                    src="/brand/logos/synthycon-symbol-reverse.svg"
                    alt="Synthycon Core"
                    width={30}
                    height={30}
                    className="w-7 h-7"
                  />
                  <span className="mt-1.5 text-[10px] font-semibold tracking-wider uppercase text-teal-300">
                    Router
                  </span>
                </div>
              </div>
            </div>

            {/* Right Column: Actions */}
            <div className="space-y-3 relative z-10">
              {SYNC_TARGETS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    className="rounded-xl border border-gray-200/90 bg-white px-3.5 py-2.5 shadow-2xs flex items-center gap-3 max-w-[260px] mx-auto md:ml-auto md:mr-0"
                  >
                    <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${item.color}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-semibold text-gray-900">{item.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Filter Bar + Compact Micro-Tiles (Replacing Large Bulky Cards) */}
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  filter === f.id
                    ? "bg-gray-950 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200/80"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {visibleApps.map((app) => {
              const Icon = app.icon;
              const isSelected = selectedApp.name === app.name;
              return (
                <button
                  key={app.name}
                  type="button"
                  onClick={() => setSelectedApp(app)}
                  onMouseEnter={() => setSelectedApp(app)}
                  className={`text-left rounded-xl border px-3.5 py-3 transition-all flex items-center gap-3 cursor-pointer ${
                    isSelected
                      ? "border-gray-900 bg-gray-50/90 shadow-xs"
                      : "border-gray-200/80 bg-white hover:border-gray-300"
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${app.accent}`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-gray-950 truncate">
                      {app.name}
                    </div>
                    <div className="text-[11.5px] text-gray-500 truncate">{app.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Slim Live Event Strip (Stripe/Vercel signature touch) */}
          <div className="rounded-xl border border-gray-200 bg-gray-950 text-white px-4 py-2.5 flex items-center gap-2.5 text-xs font-mono overflow-x-auto">
            <Terminal className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <span className="text-teal-300 shrink-0">{selectedApp.name}:</span>
            <span className="text-slate-300 whitespace-nowrap">{selectedApp.eventSample}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
