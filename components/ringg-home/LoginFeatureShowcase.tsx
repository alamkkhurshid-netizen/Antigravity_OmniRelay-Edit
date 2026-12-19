"use client";

import { useEffect, useState } from "react";
import {
  BadgePercent,
  CalendarCheck,
  PhoneCall,
  QrCode,
  Star,
} from "lucide-react";

type FeatureHighlight = {
  id: string;
  tag: string;
  title: string;
  benefit: string;
  metric: string;
  icon: typeof PhoneCall;
};

const TOP_FEATURES: FeatureHighlight[] = [
  {
    id: "voice",
    tag: "01 · Synthycon Voice",
    title: "24/7 Multilingual Call Pickup",
    benefit:
      "Answers inbound and missed calls in under 600ms across English, Hindi & Bengali — recovering 20–35% of calls lost to hold queues.",
    metric: "< 600ms Pickup",
    icon: PhoneCall,
  },
  {
    id: "whatsapp",
    tag: "02 · Zero-Markup Messaging",
    title: "0% Markup WhatsApp Cloud API",
    benefit:
      "Connect your official Meta Business Account and automate confirmations, T-2h reminders, and Digital Rx PDFs paying Meta directly.",
    metric: "0% Platform Markup",
    icon: BadgePercent,
  },
  {
    id: "calendar",
    tag: "03 · Live OPD Sync",
    title: "Doctor Roster & Calendar Lock",
    benefit:
      "Syncs visiting and resident doctor sittings across branches without replacing existing HMS workflows or requiring doctor training.",
    metric: "Zero HMS Disruption",
    icon: CalendarCheck,
  },
  {
    id: "care-pass",
    tag: "04 · Patient Retention",
    title: "Care Pass & 2-Page Digital Rx",
    benefit:
      "Zero-login mobile passport delivering QR arrival tokens, offline medication dose alarms, and printable clinical prescriptions on WhatsApp.",
    metric: "100% Zero-Login Pass",
    icon: QrCode,
  },
  {
    id: "reviews",
    tag: "05 · Revenue Compounding",
    title: "5★ Google Review & Recall Engine",
    benefit:
      "Turns every satisfied visit into verified Google Maps reviews and overdue 30/60/90-day recall bookings that compound clinic revenue.",
    metric: "Up to 2× Map Calls",
    icon: Star,
  },
];

export function LoginFeatureShowcase() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % TOP_FEATURES.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [paused]);

  const active = TOP_FEATURES[activeIdx];
  const ActiveIcon = active.icon;

  return (
    <div
      className="space-y-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Active Highlighted Feature Card */}
      <div className="rounded-2xl border border-teal-400/30 bg-white/[0.06] p-5 backdrop-blur-sm shadow-lg transition-all duration-300">
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-teal-300">
            <ActiveIcon className="w-3.5 h-3.5" />
            {active.tag}
          </span>
          <span className="rounded-full border border-emerald-400/30 bg-emerald-400/15 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-300">
            {active.metric}
          </span>
        </div>

        <h2 className="text-lg font-semibold text-white tracking-tight">
          {active.title}
        </h2>
        <p className="mt-1.5 text-xs sm:text-[13px] text-slate-300 leading-relaxed min-h-[42px]">
          {active.benefit}
        </p>

        {/* Animated Progress Indicators */}
        <div className="mt-4 grid grid-cols-5 gap-1.5">
          {TOP_FEATURES.map((item, idx) => {
            const isCurrent = idx === activeIdx;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveIdx(idx)}
                aria-label={`Highlight ${item.title}`}
                className="group text-left cursor-pointer focus:outline-none"
              >
                <div
                  className={`h-1 rounded-full transition-all duration-300 ${
                    isCurrent ? "bg-teal-400" : "bg-white/15 group-hover:bg-white/30"
                  }`}
                />
                <span
                  className={`mt-1.5 block truncate text-[10px] font-medium transition-colors ${
                    isCurrent ? "text-teal-200" : "text-slate-400 group-hover:text-slate-200"
                  }`}
                >
                  0{idx + 1}. {item.id === "care-pass" ? "Care Pass" : item.id.charAt(0).toUpperCase() + item.id.slice(1)}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
