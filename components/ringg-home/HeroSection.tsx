"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import {
  Phone,
  X,
  Calendar,
  Globe,
  FileSpreadsheet,
  CreditCard,
  MessageCircle,
  BarChart3,
  QrCode,
  FileText,
  Sparkles,
  CheckCircle2,
  ChevronDown,
  Wifi,
  BatteryCharging,
} from "lucide-react";
import { PatientExperienceSandbox } from "@/components/sandbox/patient-experience-sandbox";
import { CountryFlagSvg } from "./CountryFlagSvg";

const HERO_CYCLES = [
  { engine: "Synthycon Voice", outcome: "Missed-Call Recovery", color: "#0F766E" },
  { engine: "Synthycon Flow", outcome: "Patient Satisfaction", color: "#059669" },
  { engine: "Synthycon WhatsApp", outcome: "Customer Satisfaction", color: "#4F46E5" },
  { engine: "Synthycon Voice", outcome: "Client Satisfaction", color: "#0284C7" },
  { engine: "Synthycon Flow", outcome: "Healthcare & Clinics", color: "#0F766E" },
  { engine: "Synthycon WhatsApp", outcome: "Diagnostic Chains", color: "#4F46E5" },
  { engine: "Synthycon Voice", outcome: "Retail & E-Commerce", color: "#B45309" },
  { engine: "Synthycon Flow", outcome: "Hospitality Teams", color: "#BE123C" },
] as const;

const ENGINE_LABELS = ["Synthycon Voice", "Synthycon Flow", "Synthycon WhatsApp"] as const;

const COUNTRY_OPTIONS = [
  { code: "+91", name: "India" },
  { code: "+1", name: "USA" },
  { code: "+44", name: "UK" },
  { code: "+971", name: "UAE" },
  { code: "+880", name: "Bangladesh" },
  { code: "+65", name: "Singapore" },
  { code: "+61", name: "Australia" },
] as const;

type ShowcaseId = "calls" | "patient" | "whatsapp_rx" | "dashboard" | "analytics";

const SHOWCASE_TABS: Array<{ id: ShowcaseId; label: string }> = [
  { id: "calls", label: "Mobile · Calls" },
  { id: "patient", label: "Mobile · Care Pass" },
  { id: "whatsapp_rx", label: "Mobile · WhatsApp Rx" },
  { id: "dashboard", label: "Executive Dashboard" },
  { id: "analytics", label: "Revenue Analytics" },
];

const SHOWCASE_POPOVERS: Record<
  ShowcaseId,
  { badge: string; title: string; summary: string }
> = {
  calls: {
    badge: "Synthycon Voice",
    title: "Live Call & Cached Pickup",
    summary: "Answers inbound & reminder calls in English, Hindi, or Bengali with instant phrase caching.",
  },
  dashboard: {
    badge: "Clinic & Ops Desk",
    title: "Executive Daily Dashboard",
    summary: "Track live bookings, doctor queues, and UPI/cash counter collections in one view.",
  },
  analytics: {
    badge: "Revenue Intelligence",
    title: "Analytics & CAPI Attribution",
    summary: "Monitor 7-day booking conversion, missed-call recovery, and ad-to-walk-in ROI.",
  },
  patient: {
    badge: "Patient Companion",
    title: "Zero-Login Care Pass",
    summary: "Mobile pass with QR arrival token, pill schedule alarms, map pin, and visit records.",
  },
  whatsapp_rx: {
    badge: "0% Markup WhatsApp",
    title: "Booking Cards & 2-Page Digital Rx",
    summary: "Auto-deliver booking confirmations, prep reminders, and printable Rx over official WhatsApp.",
  },
};

function stackVar(x: string, y: string, r: string, s: string, dur: string, delay: string): CSSProperties {
  return {
    "--x": x,
    "--y": y,
    "--r": r,
    "--s": s,
    "--dur": dur,
    "--delay": delay,
  } as CSSProperties;
}

const CAPABILITY_STRIP = [
  "Global Voice & WhatsApp Ready",
  "Cached Low-Latency Voice",
  "0% WhatsApp API Markup",
  "Live Calendar Sync",
  "Care Pass & 2-Page Digital Rx",
];

function stripRedundantCode(raw: string, code: string): string {
  const digits = raw.replace(/\D/g, "");
  const ccDigits = code.replace(/\D/g, "");
  if (raw.trim().startsWith("+") && digits.startsWith(ccDigits) && digits.length > ccDigits.length + 5) {
    return digits.slice(ccDigits.length);
  }
  return raw;
}

export function HeroSection() {
  const [countryCode, setCountryCode] = useState("+91");
  const [phoneInput, setPhoneInput] = useState("");
  const [sandboxModalOpen, setSandboxModalOpen] = useState(false);
  const [cycle, setCycle] = useState<{ activeIdx: number; prevIdx: number }>({ activeIdx: 0, prevIdx: -1 });
  const [hoverPaused, setHoverPaused] = useState(false);
  const [activeShot, setActiveShot] = useState<ShowcaseId>("calls");

  const slotARef = useRef<HTMLSpanElement | null>(null);
  const slotBRef = useRef<HTMLSpanElement | null>(null);
  const engineSpanRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const outcomeSpanRefs = useRef<Record<number, HTMLSpanElement | null>>({});
  const cardRefs = useRef<Record<ShowcaseId, HTMLButtonElement | null>>({
    calls: null,
    dashboard: null,
    analytics: null,
    patient: null,
    whatsapp_rx: null,
  });

  useEffect(() => {
    if (hoverPaused) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setCycle((s) => ({
        activeIdx: (s.activeIdx + 1) % HERO_CYCLES.length,
        prevIdx: s.activeIdx,
      }));
    }, 3200);
    return () => window.clearInterval(timer);
  }, [hoverPaused]);

  const activeCycle = HERO_CYCLES[cycle.activeIdx];
  const prevCycle = cycle.prevIdx >= 0 ? HERO_CYCLES[cycle.prevIdx] : null;

  useEffect(() => {
    const syncWidths = () => {
      const activeA = engineSpanRefs.current[activeCycle.engine];
      const activeB = outcomeSpanRefs.current[cycle.activeIdx];
      if (slotARef.current && activeA) {
        slotARef.current.style.width = `${Math.ceil(activeA.getBoundingClientRect().width)}px`;
      }
      if (slotBRef.current && activeB) {
        slotBRef.current.style.width = `${Math.ceil(activeB.getBoundingClientRect().width)}px`;
      }
    };

    syncWidths();
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(syncWidths);
    }
    window.addEventListener("resize", syncWidths);
    return () => window.removeEventListener("resize", syncWidths);
  }, [cycle.activeIdx, activeCycle.engine]);

  useEffect(() => {
    if (!sandboxModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSandboxModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [sandboxModalOpen]);

  const handleSelectShot = (id: ShowcaseId) => {
    setActiveShot(id);
    const el = cardRefs.current[id];
    if (el && typeof window !== "undefined" && window.innerWidth < 1024) {
      el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
    }
  };

  const handleTrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSandboxModalOpen(true);
  };

  const selectedPop = SHOWCASE_POPOVERS[activeShot];
  const cleanInitialPhone = stripRedundantCode(phoneInput, countryCode);

  return (
    <section id="hero-try" className="relative overflow-hidden bg-white pt-10 pb-14 sm:pt-12 sm:pb-16 px-4 sm:px-6 border-b border-gray-100">
      {/* Subtle Ambient Dot Grid with Edge-Positioned Global Nodes (clear of center copy) */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-45">
        <svg viewBox="0 0 1200 480" fill="none" className="w-full h-full object-cover">
          <defs>
            <pattern id="world-dots" x="0" y="0" width="20" height="20" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.1" fill="#E5E7EB" />
            </pattern>
            <radialGradient id="map-fade" cx="50%" cy="38%" r="58%">
              <stop offset="0%" stopColor="white" stopOpacity="0.95" />
              <stop offset="100%" stopColor="white" stopOpacity="0" />
            </radialGradient>
            <mask id="world-mask">
              <rect width="1200" height="480" fill="url(#map-fade)" />
            </mask>
          </defs>
          <rect width="1200" height="480" fill="url(#world-dots)" mask="url(#world-mask)" />
          <path d="M120 130 Q360 35 600 62" stroke="#0F766E" strokeOpacity="0.14" strokeWidth="1.2" strokeDasharray="4 4" />
          <path d="M1080 130 Q840 35 600 62" stroke="#0284C7" strokeOpacity="0.14" strokeWidth="1.2" strokeDasharray="4 4" />
          <circle cx="120" cy="130" r="10" fill="#0F766E" fillOpacity="0.08" />
          <circle cx="120" cy="130" r="3.2" fill="#0F766E" fillOpacity="0.65" />
          <circle cx="1080" cy="130" r="10" fill="#0284C7" fillOpacity="0.08" />
          <circle cx="1080" cy="130" r="3.2" fill="#0284C7" fillOpacity="0.65" />
        </svg>
      </div>

      <div className="relative z-10 max-w-6xl mx-auto text-center space-y-5">
        {/* Ringg-style Fanned Stack Logos spreading out from behind Synthycon Center Mark */}
        <div className="relative h-14 w-full flex items-center justify-center" aria-hidden="true">
          <div className="hidden sm:flex absolute inset-0 items-center justify-center" style={{ zIndex: 5 }}>
            <div
              style={stackVar("-106px", "8px", "-12deg", "0.3", "0.65s", "0.72s")}
              className="synthycon-stack-fan flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 bg-white text-emerald-600 shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </div>
          </div>

          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 10 }}>
            <div
              style={stackVar("-70px", "4px", "-8deg", "0.3", "0.6s", "0.58s")}
              className="synthycon-stack-fan flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
            >
              <Image src="/logos/whatsapp.svg" alt="" width={22} height={22} className="h-5 w-5" />
            </div>
          </div>

          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 20 }}>
            <div
              style={stackVar("-36px", "1px", "-4deg", "0.3", "0.6s", "0.42s")}
              className="synthycon-stack-fan flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 bg-white text-sky-600 shadow-[0_4px_12px_rgba(0,0,0,0.07)]"
            >
              <Calendar className="w-5 h-5" />
            </div>
          </div>

          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 30 }}>
            <div
              style={stackVar("0px", "0px", "0deg", "0.6", "0.42s", "0s")}
              className="synthycon-stack-fan flex h-12 w-12 items-center justify-center rounded-2xl bg-[#071426] border border-slate-700/80 shadow-[0_8px_24px_rgba(7,20,38,0.22)]"
            >
              <Image
                src="/brand/logos/synthycon-symbol-reverse.svg"
                alt="Synthycon"
                width={28}
                height={28}
                priority
                className="h-7 w-7"
              />
            </div>
          </div>

          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 20 }}>
            <div
              style={stackVar("36px", "1px", "4deg", "0.3", "0.6s", "0.48s")}
              className="synthycon-stack-fan flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 bg-white text-indigo-600 shadow-[0_4px_12px_rgba(0,0,0,0.07)]"
            >
              <Globe className="w-5 h-5" />
            </div>
          </div>

          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 10 }}>
            <div
              style={stackVar("70px", "4px", "8deg", "0.3", "0.6s", "0.64s")}
              className="synthycon-stack-fan flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-[#0F766E] shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
            >
              <Phone className="w-4 h-4" />
            </div>
          </div>

          <div className="hidden sm:flex absolute inset-0 items-center justify-center" style={{ zIndex: 5 }}>
            <div
              style={stackVar("106px", "8px", "12deg", "0.3", "0.65s", "0.78s")}
              className="synthycon-stack-fan flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 bg-white text-amber-600 shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
            >
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Single-line smooth upward masked flipping headline */}
        <h1
          onMouseEnter={() => setHoverPaused(true)}
          onMouseLeave={() => setHoverPaused(false)}
          className="flex flex-col lg:flex-row items-center justify-center gap-x-3 gap-y-1 text-[23px] sm:text-4xl lg:text-[42px] xl:text-[48px] font-semibold tracking-[-0.03em] leading-[1.2] text-gray-950 lg:whitespace-nowrap mx-auto"
        >
          <span
            ref={slotARef}
            className="synthycon-roller-mask relative inline-flex items-center justify-center h-[1.3em] overflow-hidden transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] align-middle"
          >
            <span className="invisible pointer-events-none select-none whitespace-nowrap">
              {activeCycle.engine}
            </span>
            {ENGINE_LABELS.map((label) => {
              const isCurrent = activeCycle.engine === label;
              const isPrev = prevCycle?.engine === label && !isCurrent;
              const animClass =
                isCurrent && cycle.prevIdx !== -1
                  ? "synthycon-word-enter"
                  : isPrev
                    ? "synthycon-word-exit"
                    : isCurrent
                      ? "opacity-100"
                      : "opacity-0 invisible pointer-events-none";
              return (
                <span
                  key={label}
                  aria-hidden={!isCurrent}
                  className={`absolute inset-x-0 flex items-center justify-center ${animClass}`}
                >
                  <span
                    ref={(el) => {
                      engineSpanRefs.current[label] = el;
                    }}
                    className="whitespace-nowrap"
                  >
                    {label}
                  </span>
                </span>
              );
            })}
          </span>

          <span className="text-gray-600 font-medium">powering</span>

          <span
            ref={slotBRef}
            className="synthycon-roller-mask relative inline-flex items-center justify-center h-[1.3em] overflow-hidden transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] align-middle"
          >
            <span className="invisible pointer-events-none select-none whitespace-nowrap">
              {activeCycle.outcome}
            </span>
            {HERO_CYCLES.map((item, idx) => {
              const isCurrent = idx === cycle.activeIdx;
              const isPrev = idx === cycle.prevIdx && !isCurrent;
              const animClass =
                isCurrent && cycle.prevIdx !== -1
                  ? "synthycon-word-enter"
                  : isPrev
                    ? "synthycon-word-exit"
                    : isCurrent
                      ? "opacity-100"
                      : "opacity-0 invisible pointer-events-none";
              return (
                <span
                  key={`${item.engine}-${item.outcome}`}
                  aria-hidden={!isCurrent}
                  style={{
                    color: item.color,
                    animationDelay: isCurrent || isPrev ? "90ms" : undefined,
                  }}
                  className={`absolute inset-x-0 flex items-center justify-center ${animClass}`}
                >
                  <span
                    ref={(el) => {
                      outcomeSpanRefs.current[idx] = el;
                    }}
                    className="whitespace-nowrap"
                  >
                    {item.outcome}
                  </span>
                </span>
              );
            })}
          </span>
        </h1>

        {/* Outcome-First Positioning: Attended -> Satisfied -> Repeat Visits, Referrals & 5-Star Reviews */}
        <p className="text-[13.5px] sm:text-[15.5px] text-gray-600 max-w-2xl mx-auto leading-relaxed">
          Never miss an inbound call or enquiry—or leave a booking slot empty again. Every enquiry is{" "}
          <strong className="font-semibold text-gray-950">Attended</strong> in under 1 second, every journey ends{" "}
          <strong className="font-semibold text-gray-950">Satisfied</strong>, and happy patients &amp; customers reward you with{" "}
          <strong className="font-semibold text-gray-950">revisits, referrals &amp; 5★ Google reviews</strong> — live for clinics today and built to scale across retail, hospitality &amp; service teams.
        </p>

        {/* Clean Single Country Code Pill with Inline SVG Flag + Phone Input + Cached Demo Trigger */}
        <form
          onSubmit={handleTrySubmit}
          className="max-w-xl mx-auto rounded-full border border-gray-200 bg-white p-1.5 pl-2 sm:pl-2.5 shadow-lg shadow-gray-200/50 hover:border-gray-300 focus-within:ring-2 focus-within:ring-[#0F766E]/25 focus-within:border-[#0F766E] transition-all flex items-center gap-1.5 sm:gap-2"
        >
          <div className="relative inline-flex items-center gap-1 rounded-full bg-gray-50 border border-gray-200 pl-2 pr-1.5 py-2 shrink-0">
            <CountryFlagSvg code={countryCode} />
            <select
              aria-label="Country calling code"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="w-[54px] sm:w-auto appearance-none bg-transparent pr-4 text-xs font-semibold text-gray-800 focus:outline-none cursor-pointer"
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.code} · {c.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3 h-3 text-gray-500 pointer-events-none absolute right-1.5" />
          </div>

          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="Enter WhatsApp / mobile number"
            aria-label="Phone number"
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-gray-900 placeholder:text-gray-500 focus:outline-none"
          />

          <button
            type="submit"
            className="synthycon-shimmer-btn shrink-0 inline-flex items-center gap-1.5 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] px-3.5 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Try Synthycon Voice</span>
            <span className="sm:hidden">Try Voice</span>
          </button>
        </form>

        {/* Compact Single Trust & Outcome Hook Strip (raises phone showcase above the fold) */}
        <div className="space-y-1.5">
          <p className="text-[11px] text-gray-600 px-2">
            Instant interactive preview — no sales spam, no credit card.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] px-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-200 bg-teal-50/80 px-3 py-1 font-medium text-teal-900">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-600 animate-pulse" />
              Global Voice &amp; WhatsApp Ready:
              <CountryFlagSvg code="+91" className="w-3.5 h-2.5 rounded-[1.5px] ring-1 ring-black/10" />
              <span>IN (+91) · UAE · UK · USA · SG</span>
            </span>
            <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-3 py-1 font-medium text-gray-700">
              <span>01 Attended → 02 Satisfied → 03 Revisits, Referrals &amp; 5★ Reviews</span>
            </span>
            <a
              href="#revenue-reality"
              className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50/90 hover:bg-rose-100/90 px-3 py-1 font-semibold text-rose-800 transition-colors"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-rose-500 animate-pulse" />
              See What Unanswered Calls Cost Daily ↓
            </a>
          </div>
        </div>

        {/* Mobile Screen Trio + Switchable Executive Web Views */}
        <div className="pt-1 space-y-3">
          {/* Interactive View Switch Pills (Mobile & Desktop) */}
          <div
            role="tablist"
            aria-label="Synthycon product views"
            className="flex items-center justify-start sm:justify-center gap-1.5 overflow-x-auto pb-1 px-1 no-scrollbar"
          >
            {SHOWCASE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={activeShot === t.id}
                onClick={() => handleSelectShot(t.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors cursor-pointer ${
                  activeShot === t.id
                    ? "bg-[#071426] text-white shadow-2xs"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Floating Popover Overview Bar */}
          <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl sm:rounded-full border border-slate-800 bg-[#071426] text-white px-4 py-1.5 text-xs shadow-md max-w-full">
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/20 text-teal-300 px-2 py-0.5 text-[10px] font-semibold">
              <Sparkles className="w-3 h-3" />
              {selectedPop.badge}
            </span>
            <span className="font-semibold">{selectedPop.title}:</span>
            <span className="text-slate-300 text-[11px] sm:text-xs">{selectedPop.summary}</span>
          </div>

          {/* Stage: 3 Mobile Screens OR Web Browser Frame for Dashboard/Analytics */}
          <div className="relative mx-auto max-w-4xl pt-2 pb-1 sm:min-h-[455px] flex items-center justify-center">
            {activeShot === "dashboard" || activeShot === "analytics" ? (
              <div className="w-full mx-auto max-w-2xl rounded-2xl border border-gray-200 bg-white p-5 shadow-2xl text-left transition-all">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    <span className="ml-2 text-xs font-mono text-gray-600">care.synthycon.com/app</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectShot("calls")}
                    className="text-[11px] font-medium text-teal-700 hover:underline cursor-pointer"
                  >
                    Back to Mobile Views
                  </button>
                </div>

                {activeShot === "dashboard" ? (
                  <div className="pt-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-gray-950">Executive Daily Dashboard</div>
                        <div className="text-xs text-gray-600">Live multi-doctor OPD bookings &amp; counter settlement</div>
                      </div>
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        6 Doctors in OPD
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl bg-[#071426] text-white p-3.5">
                        <div className="text-[10px] text-teal-300 uppercase tracking-wider">Bookings Today</div>
                        <div className="text-2xl font-bold mt-1">42</div>
                        <div className="text-[11px] text-slate-300 mt-0.5">+18% vs yesterday</div>
                      </div>
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
                        <div className="text-[10px] text-emerald-700 uppercase tracking-wider font-semibold">Revenue</div>
                        <div className="text-2xl font-bold text-emerald-950 mt-1">₹84.5k</div>
                        <div className="text-[11px] text-emerald-700 mt-0.5">UPI + Cash reconciled</div>
                      </div>
                      <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
                        <div className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Voice Handled</div>
                        <div className="text-2xl font-bold text-gray-950 mt-1">96.4%</div>
                        <div className="text-[11px] text-gray-600 mt-0.5">0 missed calls</div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="pt-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="text-sm font-semibold text-gray-950 flex items-center gap-1.5">
                          <BarChart3 className="w-4 h-4 text-indigo-600" />
                          Revenue Analytics &amp; Meta CAPI Attribution
                        </div>
                        <div className="text-xs text-gray-500">Ad-to-walk-in ROI &amp; missed-call recovery trend</div>
                      </div>
                      <span className="text-xs font-mono font-semibold text-emerald-600 bg-emerald-50 border border-emerald-200 rounded-full px-2.5 py-0.5">
                        +31% ROAS
                      </span>
                    </div>
                    <div className="pt-2 flex items-end gap-2.5 h-32 px-2">
                      {[46, 58, 54, 72, 81, 88, 95].map((h, i) => (
                        <div key={i} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                          <div
                            className="w-full rounded-t-lg bg-indigo-500/85"
                            style={{ height: `${h}%` }}
                          />
                          <span className="text-[10px] text-gray-400">D{i + 1}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-start sm:justify-center gap-5 sm:gap-7 overflow-x-auto snap-x snap-mandatory px-6 sm:px-2 py-2 no-scrollbar">
                {/* Mobile Frame 1: Calls Desk */}
                <button
                  ref={(el) => {
                    cardRefs.current.calls = el;
                  }}
                  type="button"
                  aria-label="Preview Calls Desk screen"
                  aria-pressed={activeShot === "calls"}
                  onMouseEnter={() => setActiveShot("calls")}
                  onClick={() => handleSelectShot("calls")}
                  className={`snap-center shrink-0 w-[198px] sm:w-[206px] aspect-[9/19] text-left rounded-[36px] border-[5px] bg-[#071426] text-white p-3.5 shadow-2xl transition-all duration-300 cursor-pointer flex flex-col justify-between ${
                    activeShot === "calls"
                      ? "border-teal-400 -translate-y-1.5 scale-[1.02] ring-4 ring-teal-500/15"
                      : "border-slate-800 opacity-90 hover:opacity-100"
                  }`}
                >
                  <div>
                    {/* Mobile Status Bar & Notch */}
                    <div className="flex items-center justify-between text-[9px] font-semibold text-slate-300 px-1 mb-2">
                      <span>9:41</span>
                      <div className="w-16 h-3.5 rounded-full bg-black border border-slate-800" />
                      <span className="inline-flex items-center gap-1">
                        <Wifi className="w-2.5 h-2.5" />
                        <BatteryCharging className="w-3 h-3" />
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 pb-2 border-b border-white/10">
                      <span className="font-mono text-teal-300">● 00:24 LIVE</span>
                      <span>Calls Desk</span>
                    </div>

                    <div className="pt-6 text-center space-y-2.5">
                      <div className="mx-auto w-12 h-12 rounded-full bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-300">
                        <Phone className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="text-xs font-semibold">Synthycon Voice</div>
                        <div className="text-[10px] text-slate-300 mt-0.5">EN · HI · BN Auto-Switch</div>
                      </div>
                      <div className="flex items-center justify-center gap-1 h-5 pt-1">
                        {[35, 70, 100, 60, 85, 45, 75].map((bar, idx) => (
                          <span
                            key={idx}
                            className="w-1 rounded-full bg-teal-400/80"
                            style={{ height: `${bar}%` }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-xl bg-white/10 border border-white/10 p-2.5 text-[10.5px] text-teal-200 leading-snug">
                      “Booked Dr. Sen · Tomorrow 11:30 AM”
                    </div>
                    <div className="rounded-xl bg-teal-500/15 border border-teal-400/25 px-2.5 py-1.5 flex items-center justify-between text-[10px]">
                      <span className="text-teal-200">WhatsApp Sent</span>
                      <span className="font-mono text-teal-300">&lt; 600ms</span>
                    </div>
                    <div className="mx-auto w-16 h-1 rounded-full bg-white/30" />
                  </div>
                </button>

                {/* Mobile Frame 2: Patient Care Pass */}
                <button
                  ref={(el) => {
                    cardRefs.current.patient = el;
                  }}
                  type="button"
                  aria-label="Preview Patient Care Pass screen"
                  aria-pressed={activeShot === "patient"}
                  onMouseEnter={() => setActiveShot("patient")}
                  onClick={() => handleSelectShot("patient")}
                  className={`snap-center shrink-0 w-[198px] sm:w-[206px] aspect-[9/19] text-left rounded-[36px] border-[5px] bg-white p-3.5 shadow-2xl transition-all duration-300 cursor-pointer flex flex-col justify-between ${
                    activeShot === "patient"
                      ? "border-teal-600 -translate-y-1.5 scale-[1.02] ring-4 ring-teal-500/15"
                      : "border-gray-900 opacity-95 hover:opacity-100"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[9px] font-semibold text-gray-700 px-1 mb-2">
                      <span>9:41</span>
                      <div className="w-16 h-3.5 rounded-full bg-gray-950" />
                      <span className="inline-flex items-center gap-1">
                        <Wifi className="w-2.5 h-2.5" />
                        <BatteryCharging className="w-3 h-3" />
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10px] text-gray-500 pb-2 border-b border-gray-100">
                      <span className="font-semibold text-teal-700">Patient Care Pass</span>
                      <QrCode className="w-3.5 h-3.5 text-gray-800" />
                    </div>

                    <div className="pt-3.5 space-y-2.5">
                      <div className="rounded-2xl bg-teal-50 border border-teal-200/80 p-3">
                        <div className="text-[9px] font-mono text-teal-700">TOKEN #14 · CONFIRMED</div>
                        <div className="text-xs font-semibold text-gray-950 mt-0.5">Dr. A. Sengupta</div>
                        <div className="text-[10.5px] text-gray-600">Tomorrow · 11:30 AM</div>
                      </div>
                      <div className="rounded-xl bg-gray-50 border border-gray-200/80 p-2.5 space-y-1.5">
                        <div className="text-[10px] font-semibold text-gray-900">Care Passport Timeline</div>
                        <div className="flex items-center gap-1.5 text-[10px] text-gray-700">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>8:00 AM Dose Alarm Active</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[10px] text-gray-700">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>2-Page Digital Rx Saved</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-xl bg-gray-950 text-white text-center py-1.5 text-[10px] font-medium">
                      Zero App Install Needed
                    </div>
                    <div className="mx-auto w-16 h-1 rounded-full bg-gray-300" />
                  </div>
                </button>

                {/* Mobile Frame 3: WhatsApp + 2-Page Digital Rx */}
                <button
                  ref={(el) => {
                    cardRefs.current.whatsapp_rx = el;
                  }}
                  type="button"
                  aria-label="Preview WhatsApp plus 2-Page Digital Rx screen"
                  aria-pressed={activeShot === "whatsapp_rx"}
                  onMouseEnter={() => setActiveShot("whatsapp_rx")}
                  onClick={() => handleSelectShot("whatsapp_rx")}
                  className={`snap-center shrink-0 w-[198px] sm:w-[206px] aspect-[9/19] text-left rounded-[36px] border-[5px] bg-[#ECFDF5] p-3.5 shadow-2xl transition-all duration-300 cursor-pointer flex flex-col justify-between ${
                    activeShot === "whatsapp_rx"
                      ? "border-emerald-600 -translate-y-1.5 scale-[1.02] ring-4 ring-emerald-500/20"
                      : "border-gray-900 opacity-95 hover:opacity-100"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-[9px] font-semibold text-emerald-950 px-1 mb-2">
                      <span>9:41</span>
                      <div className="w-16 h-3.5 rounded-full bg-gray-950" />
                      <span className="inline-flex items-center gap-1">
                        <Wifi className="w-2.5 h-2.5" />
                        <BatteryCharging className="w-3 h-3" />
                      </span>
                    </div>

                    <div className="flex items-center justify-between pb-2 border-b border-emerald-200/80">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-900">
                        <MessageCircle className="w-3.5 h-3.5" />
                        WhatsApp + Rx
                      </span>
                      <span className="text-[9px] font-semibold bg-white px-1.5 py-0.5 rounded text-emerald-700 border border-emerald-200/60">
                        0% Markup
                      </span>
                    </div>

                    <div className="pt-3.5 space-y-2.5">
                      <div className="rounded-2xl bg-white p-2.5 text-[10.5px] text-gray-800 shadow-xs leading-snug border border-emerald-100">
                        Appointment confirmed! View your <strong>2-Page Digital Rx</strong> &amp; clinic pin.
                      </div>
                      <div className="rounded-xl bg-white border border-emerald-200 p-2.5 flex items-center gap-2">
                        <div className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                          <FileText className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold text-gray-950">Digital_Rx_QR.pdf</div>
                          <div className="text-[9px] text-emerald-700">Instant PDF Sent · Verified</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-3">
                    <div className="rounded-xl bg-emerald-700 text-white text-center py-1.5 text-[10px] font-medium">
                      Direct Meta Cloud API
                    </div>
                    <div className="mx-auto w-16 h-1 rounded-full bg-emerald-900/25" />
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Subtle compact capability strip */}
        <div className="pt-3 border-t border-gray-100">
          <div className="flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-6 gap-y-1.5 text-[10.5px] sm:text-[11px] font-medium text-gray-500">
            {CAPABILITY_STRIP.map((item) => (
              <span key={item} className="whitespace-nowrap">
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Live Protected Sandbox Modal */}
      {sandboxModalOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setSandboxModalOpen(false)}
        >
          <div
            className="relative w-full max-w-2xl my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSandboxModalOpen(false)}
              aria-label="Close test call sandbox"
              className="absolute -top-3 -right-3 z-20 rounded-full bg-white border border-gray-200 p-2 text-gray-700 shadow-md hover:bg-gray-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <PatientExperienceSandbox
              surface="home"
              initialPhone={cleanInitialPhone}
              initialCountryCode={countryCode}
            />
          </div>
        </div>
      )}
    </section>
  );
}
