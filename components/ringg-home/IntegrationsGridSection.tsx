"use client";

import { useState } from "react";
import Image from "next/image";
import { ArrowRight, CheckCircle2, Terminal } from "lucide-react";

type CategoryKey = "all" | "messaging" | "ops" | "clinic";

type AppConnector = {
  name: string;
  desc: string;
  category: Exclude<CategoryKey, "all">;
  logoSrc: string;
  eventSample: string;
};

const ORCHESTRATED_APPS: AppConnector[] = [
  {
    name: "WhatsApp Cloud API",
    desc: "Booking cards, prep PDFs & 0% markup",
    category: "messaging",
    logoSrc: "/logos/whatsapp.svg",
    eventSample: "Booking card + clinic pin delivered over official Meta API (0% markup)",
  },
  {
    name: "Google Calendar",
    desc: "Live doctor & team slot lock on call",
    category: "ops",
    logoSrc: "/logos/google.svg",
    eventSample: "Dr. Sengupta · 11:30 AM consultation slot locked automatically",
  },
  {
    name: "Hospital HMS & Practo",
    desc: "Overlay front-desk automation cleanly",
    category: "clinic",
    logoSrc: "/logos/practo.svg",
    eventSample: "OPD token #14 pushed straight to existing reception queue",
  },
  {
    name: "Patient Care Pass",
    desc: "2-page Digital Rx & pill dose alarms",
    category: "clinic",
    logoSrc: "/brand/logos/synthycon-symbol.svg",
    eventSample: "QR Care Passport issued with 8:00 PM medication alarm active",
  },
  {
    name: "Meta Ads & CAPI",
    desc: "Send verified walk-in attribution back",
    category: "messaging",
    logoSrc: "/logos/meta.svg",
    eventSample: "Verified appointment ROAS event reported back to Meta Ads",
  },
  {
    name: "Google Business Reviews",
    desc: "One-tap post-visit review requests",
    category: "messaging",
    logoSrc: "/logos/google.svg",
    eventSample: "Post-visit WhatsApp feedback logged & Google review invite sent",
  },
  {
    name: "Razorpay & Billing",
    desc: "Collect booking deposits & GST invoices",
    category: "ops",
    logoSrc: "/logos/razorpay.svg",
    eventSample: "₹500 consultation advance reconciled with counter receipt",
  },
  {
    name: "Calendly & Scheduling",
    desc: "Sync global tele-consult & clinic slots",
    category: "ops",
    logoSrc: "/logos/calendly.svg",
    eventSample: "Cross-border consultation slot synced to doctor calendar",
  },
  {
    name: "Google Sheets",
    desc: "Live call logs & daily roster exports",
    category: "ops",
    logoSrc: "/logos/google-sheets.svg",
    eventSample: "Daily missed-call recovery and booking tally updated automatically",
  },
  {
    name: "Custom Clinic HMS Bridge",
    desc: "Two-way patient & lab LIS sync",
    category: "clinic",
    logoSrc: "/brand/logos/synthycon-symbol.svg",
    eventSample: "Patient phone & visit encounter synced via clinic REST bridge",
  },
  {
    name: "Supabase & Realtime",
    desc: "Multi-tenant clinic state & audit logs",
    category: "clinic",
    logoSrc: "/logos/supabase.svg",
    eventSample: "Encrypted clinic encounter record committed in 90ms",
  },
  {
    name: "Plivo Voice & Webhooks",
    desc: "Carrier SIP trunking & real-time events",
    category: "clinic",
    logoSrc: "/logos/plivo.svg",
    eventSample: "Call summary, recording & booking status synced in 180ms",
  },
];

const INBOUND_TRIGGERS = [
  { label: "Maya Voice Telephony", logoSrc: "/logos/plivo.svg" },
  { label: "WhatsApp Cloud API", logoSrc: "/logos/whatsapp.svg" },
  { label: "Meta Ads & Web Leads", logoSrc: "/logos/meta.svg" },
];

const SYNC_TARGETS = [
  { label: "Google Calendar & Sheets", logoSrc: "/logos/google-sheets.svg" },
  { label: "Hospital HMS & Practo", logoSrc: "/logos/practo.svg" },
  { label: "Razorpay & Collections", logoSrc: "/logos/razorpay.svg" },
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
    <section className="bg-white py-18 sm:py-22 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-10">
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
            One intelligent layer to connect your entire clinic stack.
          </h2>
          <p className="text-[14px] sm:text-[15px] text-gray-600 leading-relaxed">
            Inbound calls, WhatsApp messages, and Meta ad leads flow directly into your existing calendars, HMS, payment links, and patient records—with zero software rip-and-replace.
          </p>
        </div>

        {/* Clean 3-Stage Architecture Strip (replaces redundant radial SVG beam diagram) */}
        <div className="rounded-3xl border border-gray-200/90 bg-[#F8FAFC] p-5 sm:p-7">
          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-5">
            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-600 px-1">
                01 · Patient Entry Channels
              </div>
              {INBOUND_TRIGGERS.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-gray-200/90 bg-white px-3.5 py-2.5 shadow-2xs flex items-center gap-3"
                >
                  <span className="w-8 h-8 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-center shrink-0 p-1.5">
                    <Image
                      src={item.logoSrc}
                      alt={item.label}
                      width={20}
                      height={20}
                      className="w-5 h-5 object-contain"
                    />
                  </span>
                  <span className="text-xs font-semibold text-gray-900">{item.label}</span>
                </div>
              ))}
            </div>

            <div className="flex md:flex-col items-center justify-center gap-2 py-2">
              <ArrowRight className="hidden md:block w-4 h-4 text-[#0F766E] rotate-0" />
              <div className="rounded-2xl bg-[#071426] border border-slate-800 px-5 py-4 flex flex-col items-center justify-center shadow-lg">
                <Image
                  src="/brand/logos/synthycon-symbol-reverse.svg"
                  alt="Synthycon Core"
                  width={28}
                  height={28}
                  className="w-7 h-7"
                />
                <span className="mt-1.5 text-[10px] font-semibold tracking-wider uppercase text-teal-300">
                  Synthycon Bus
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Live Two-Way Sync
              </span>
            </div>

            <div className="space-y-2.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-600 px-1 md:text-right">
                02 · Your Existing Clinic Tools
              </div>
              {SYNC_TARGETS.map((item) => (
                <div
                  key={item.label}
                  className="rounded-xl border border-gray-200/90 bg-white px-3.5 py-2.5 shadow-2xs flex items-center gap-3"
                >
                  <span className="w-8 h-8 rounded-lg border border-gray-100 bg-gray-50 flex items-center justify-center shrink-0 p-1.5">
                    <Image
                      src={item.logoSrc}
                      alt={item.label}
                      width={20}
                      height={20}
                      className="w-5 h-5 object-contain"
                    />
                  </span>
                  <span className="text-xs font-semibold text-gray-900">{item.label}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Filter Bar + App Connectors */}
        <div className="space-y-5">
          <div role="tablist" aria-label="Connector categories" className="flex flex-wrap items-center justify-center gap-2">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  filter === f.id
                    ? "bg-[#071426] text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200/80"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {visibleApps.map((app) => {
              const isSelected = selectedApp.name === app.name;
              return (
                <button
                  key={app.name}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setSelectedApp(app)}
                  className={`text-left rounded-xl border px-3.5 py-3 transition-all flex items-center gap-3 cursor-pointer ${
                    isSelected
                      ? "border-teal-500 bg-teal-50/40 shadow-xs"
                      : "border-gray-200/80 bg-white hover:border-gray-300"
                  }`}
                >
                  <div className="w-9 h-9 rounded-lg border border-gray-200/80 bg-white flex items-center justify-center shrink-0 p-1.5">
                    <Image
                      src={app.logoSrc}
                      alt={app.name}
                      width={22}
                      height={22}
                      className="w-5 h-5 object-contain"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-gray-950 truncate">
                      {app.name}
                    </div>
                    <div className="text-[11.5px] text-gray-600 truncate">{app.desc}</div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-800 bg-[#071426] text-white px-4 py-2.5 flex items-center gap-2.5 text-xs font-mono overflow-x-auto">
            <Terminal className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <span className="text-teal-300 shrink-0">{selectedApp.name}:</span>
            <span className="text-slate-200 whitespace-nowrap">{selectedApp.eventSample}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
