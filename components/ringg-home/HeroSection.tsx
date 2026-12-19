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
} from "lucide-react";
import { PatientExperienceSandbox } from "@/components/sandbox/patient-experience-sandbox";

const HERO_CYCLES = [
  { engine: "Synthycon Voice", outcome: "Revenue Growth", color: "#059669" },
  { engine: "Synthycon Flow", outcome: "Patient Satisfaction", color: "#0F766E" },
  { engine: "Synthycon WhatsApp", outcome: "Healthcare & Clinics", color: "#0284C7" },
  { engine: "Synthycon Voice", outcome: "Diagnostic Chains", color: "#4F46E5" },
  { engine: "Synthycon Flow", outcome: "Retail & E-Commerce", color: "#D97706" },
  { engine: "Synthycon WhatsApp", outcome: "Hospitality Teams", color: "#BE123C" },
] as const;

const ENGINE_LABELS = ["Synthycon Voice", "Synthycon Flow", "Synthycon WhatsApp"] as const;

const COUNTRY_OPTIONS = [
  { code: "+91", flag: "🇮🇳" },
  { code: "+1", flag: "🇺🇸" },
  { code: "+44", flag: "🇬🇧" },
  { code: "+971", flag: "🇦🇪" },
  { code: "+880", flag: "🇧🇩" },
  { code: "+65", flag: "🇸🇬" },
  { code: "+61", flag: "🇦🇺" },
] as const;

type ShowcaseId = "calls" | "dashboard" | "analytics" | "patient" | "whatsapp_rx";

const SHOWCASE_TABS: Array<{ id: ShowcaseId; label: string }> = [
  { id: "calls", label: "Calls" },
  { id: "dashboard", label: "Dashboard" },
  { id: "analytics", label: "Analytics" },
  { id: "patient", label: "Care Pass" },
  { id: "whatsapp_rx", label: "WhatsApp Rx" },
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
  "India Primary (+91) · Global Ready",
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
      {/* Subtle Global Dotted Vector Map Background with India Highlighted as Primary */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[520px] opacity-55">
        <svg viewBox="0 0 1200 480" fill="none" className="w-full h-full object-cover">
          <defs>
            <pattern id="world-dots" x="0" y="0" width="18" height="18" patternUnits="userSpaceOnUse">
              <circle cx="2" cy="2" r="1.2" fill="#E5E7EB" />
            </pattern>
            <radialGradient id="map-fade" cx="50%" cy="42%" r="55%">
              <stop offset="0%" stopColor="white" stopOpacity="1" />
              <stop offset="100%" stopColor="white" stopOpacity="0" />
            </radialGradient>
            <mask id="world-mask">
              <rect width="1200" height="480" fill="url(#map-fade)" />
            </mask>
          </defs>
          <rect width="1200" height="480" fill="url(#world-dots)" mask="url(#world-mask)" />
          <path d="M760 225 Q540 120 260 175" stroke="#0F766E" strokeOpacity="0.18" strokeWidth="1.2" strokeDasharray="4 4" />
          <path d="M760 225 Q640 135 530 155" stroke="#0284C7" strokeOpacity="0.18" strokeWidth="1.2" strokeDasharray="4 4" />
          <path d="M760 225 Q700 190 660 215" stroke="#0F766E" strokeOpacity="0.22" strokeWidth="1.2" strokeDasharray="4 4" />
          <path d="M760 225 Q860 250 930 300" stroke="#059669" strokeOpacity="0.18" strokeWidth="1.2" strokeDasharray="4 4" />
          <path d="M760 225 Q900 310 1000 365" stroke="#4F46E5" strokeOpacity="0.16" strokeWidth="1.2" strokeDasharray="4 4" />
          <circle cx="760" cy="225" r="14" fill="#0F766E" fillOpacity="0.10" />
          <circle cx="760" cy="225" r="4.5" fill="#0F766E" />
          <circle cx="260" cy="175" r="3" fill="#94A3B8" />
          <circle cx="530" cy="155" r="3" fill="#94A3B8" />
          <circle cx="660" cy="215" r="3" fill="#94A3B8" />
          <circle cx="930" cy="300" r="3" fill="#94A3B8" />
          <circle cx="1000" cy="365" r="3" fill="#94A3B8" />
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
          className="flex flex-col lg:flex-row items-center justify-center gap-x-3 gap-y-1 text-[28px] sm:text-4xl lg:text-[42px] xl:text-[48px] font-semibold tracking-[-0.03em] leading-[1.2] text-gray-950 lg:whitespace-nowrap mx-auto"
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

          <span className="text-gray-400 font-medium">powering</span>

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

        {/* Horizontal Revenue & Operations Architecture first -> Live today for Healthcare globally */}
        <p className="text-sm sm:text-lg text-gray-500 max-w-3xl mx-auto leading-relaxed">
          India’s first unified <strong className="font-medium text-gray-900">Revenue &amp; Operations Architecture</strong> — engineered to automate calls, WhatsApp, and customer journeys worldwide, live today for{" "}
          <strong className="font-medium text-gray-900">clinics, hospitals &amp; diagnostics</strong>.
        </p>

        {/* Clean Single Country Code Pill + Phone Input + Cached Demo Trigger */}
        <form
          onSubmit={handleTrySubmit}
          className="max-w-xl mx-auto rounded-full border border-gray-200 bg-white p-1.5 pl-2.5 shadow-lg shadow-gray-200/50 hover:border-gray-300 transition-colors flex items-center gap-2"
        >
          <select
            aria-label="Country calling code"
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            className="rounded-full bg-gray-50 border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-800 focus:outline-none cursor-pointer shrink-0"
          >
            {COUNTRY_OPTIONS.map((c) => (
              <option key={c.code} value={c.code}>
                {c.flag} {c.code}
              </option>
            ))}
          </select>

          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder={
              countryCode === "+91"
                ? "Enter 10-digit mobile (live cached call)"
                : "Enter WhatsApp number (global cached demo)"
            }
            aria-label="Phone number"
            className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          />

          <button
            type="submit"
            className="synthycon-shimmer-btn shrink-0 inline-flex items-center gap-1.5 rounded-full bg-gray-950 hover:bg-gray-800 px-3.5 sm:px-5 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors cursor-pointer"
          >
            <Phone className="w-3.5 h-3.5" />
            <span className="hidden xs:inline sm:inline">Try Synthycon Voice</span>
            <span className="sm:hidden">Try Voice</span>
          </button>
        </form>

        <p className="text-[11px] text-gray-400 px-2">
          Live cached Synthycon Voice calls active for <strong className="text-gray-600">🇮🇳 India (+91 primary)</strong> · Worldwide WhatsApp + instant browser voice preview globally.
        </p>

        {/* Overlapping 5-Screen Mobile & Browser Showcase */}
        <div className="pt-3 space-y-3.5">
          {/* Mobile Quick Switch Pills (< lg) */}
          <div className="flex lg:hidden items-center justify-start sm:justify-center gap-1.5 overflow-x-auto pb-1 px-1 no-scrollbar">
            {SHOWCASE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectShot(t.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
                  activeShot === t.id
                    ? "bg-gray-950 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Floating Popover Overview Bar */}
          <div className="inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl sm:rounded-full border border-gray-200 bg-gray-950 text-white px-4 py-1.5 text-xs shadow-md max-w-full">
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/20 text-teal-300 px-2 py-0.5 text-[10px] font-semibold">
              <Sparkles className="w-3 h-3" />
              {selectedPop.badge}
            </span>
            <span className="font-semibold">{selectedPop.title}:</span>
            <span className="text-gray-300 text-[11px] sm:text-xs">{selectedPop.summary}</span>
          </div>

          {/* 5 Screens: Horizontal snap carousel on mobile/tablet, 3D overlapping fan on desktop */}
          <div className="relative mx-auto max-w-5xl pt-2 pb-2">
            <div className="flex lg:grid lg:grid-cols-5 gap-4 lg:gap-0 overflow-x-auto lg:overflow-visible snap-x snap-mandatory pb-4 lg:pb-0 px-4 lg:px-0 lg:h-[290px] items-center">
              {/* 1. Mobile Calls Frame (iPhone Bezel) */}
              <button
                ref={(el) => {
                  cardRefs.current.calls = el;
                }}
                type="button"
                onMouseEnter={() => setActiveShot("calls")}
                onClick={() => handleSelectShot("calls")}
                className={`snap-center shrink-0 w-[230px] lg:w-auto text-left rounded-[32px] border-[4px] bg-[#071426] text-white p-3.5 shadow-xl transition-all duration-300 cursor-pointer lg:-mr-4 lg:translate-y-3 ${
                  activeShot === "calls"
                    ? "border-teal-400 lg:z-40 lg:-translate-y-1 lg:scale-[1.03]"
                    : "border-slate-800 lg:z-10 hover:lg:z-30"
                }`}
              >
                <div className="mx-auto w-14 h-3 rounded-full bg-black/60 mb-2.5" />
                <div className="flex items-center justify-between text-[10px] text-slate-400 pb-2 border-b border-white/10">
                  <span className="font-mono text-teal-300">● 00:24 LIVE</span>
                  <span>Calls Desk</span>
                </div>
                <div className="py-3 text-center space-y-1.5">
                  <div className="mx-auto w-9 h-9 rounded-full bg-teal-500/20 flex items-center justify-center text-teal-300">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div className="text-xs font-semibold">Synthycon Voice</div>
                  <div className="text-[10px] text-slate-300">EN · HI · BN Auto-Switch</div>
                </div>
                <div className="rounded-xl bg-white/10 p-2 text-[10px] text-teal-200 leading-snug">
                  “Booked Dr. Sen · Tomorrow 11:30 AM”
                </div>
                <div className="mx-auto w-12 h-1 rounded-full bg-white/25 mt-3" />
              </button>

              {/* 2. Executive Dashboard (Browser Frame) */}
              <button
                ref={(el) => {
                  cardRefs.current.dashboard = el;
                }}
                type="button"
                onMouseEnter={() => setActiveShot("dashboard")}
                onClick={() => handleSelectShot("dashboard")}
                className={`snap-center shrink-0 w-[250px] lg:w-auto text-left rounded-2xl border bg-white p-3.5 shadow-xl transition-all duration-300 cursor-pointer lg:-mr-4 lg:-translate-y-2 ${
                  activeShot === "dashboard"
                    ? "border-gray-950 ring-2 ring-gray-950/10 lg:z-40 lg:-translate-y-4 lg:scale-[1.03]"
                    : "border-gray-200 lg:z-20 hover:lg:z-30"
                }`}
              >
                <div className="flex items-center gap-1 pb-2 border-b border-gray-100">
                  <span className="w-2 h-2 rounded-full bg-rose-400" />
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  <span className="w-2 h-2 rounded-full bg-emerald-400" />
                  <span className="ml-1.5 text-[10px] font-mono text-gray-400 truncate">care.synthycon.com/app</span>
                </div>
                <div className="pt-2.5 space-y-2">
                  <div className="text-[11px] font-semibold text-gray-900">Executive Dashboard</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <div className="rounded-lg bg-[#071426] text-white p-2">
                      <div className="text-[9px] text-teal-300">BOOKINGS</div>
                      <div className="text-sm font-bold">42</div>
                    </div>
                    <div className="rounded-lg bg-emerald-50 border border-emerald-100 p-2">
                      <div className="text-[9px] text-emerald-700">REVENUE</div>
                      <div className="text-sm font-bold text-emerald-950">₹84.5k</div>
                    </div>
                  </div>
                  <div className="rounded-lg bg-gray-50 border border-gray-100 px-2 py-1.5 text-[10px] text-gray-600 flex justify-between">
                    <span>Doctors in OPD</span>
                    <span className="font-semibold text-gray-950">6 Live</span>
                  </div>
                </div>
              </button>

              {/* 3. Revenue Analytics (Card Frame) */}
              <button
                ref={(el) => {
                  cardRefs.current.analytics = el;
                }}
                type="button"
                onMouseEnter={() => setActiveShot("analytics")}
                onClick={() => handleSelectShot("analytics")}
                className={`snap-center shrink-0 w-[235px] lg:w-auto text-left rounded-2xl border bg-white p-3.5 shadow-xl transition-all duration-300 cursor-pointer lg:-mr-4 lg:translate-y-4 ${
                  activeShot === "analytics"
                    ? "border-indigo-500 ring-2 ring-indigo-500/15 lg:z-40 lg:translate-y-0 lg:scale-[1.03]"
                    : "border-gray-200 lg:z-30 hover:lg:z-40"
                }`}
              >
                <div className="flex items-center justify-between pb-2 border-b border-gray-100">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-700">
                    <BarChart3 className="w-3.5 h-3.5" />
                    Revenue Analytics
                  </span>
                  <span className="text-[10px] font-mono text-emerald-600">+31% ROAS</span>
                </div>
                <div className="pt-3 flex items-end gap-1.5 h-16">
                  {[48, 62, 58, 76, 84, 91].map((h, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t bg-indigo-500/85"
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
                <div className="pt-2 text-[10px] text-gray-500 flex justify-between">
                  <span>Cached Pickup</span>
                  <span className="font-semibold text-gray-900">24×7 Live</span>
                </div>
              </button>

              {/* 4. Mobile Patient Interface (iPhone Bezel) */}
              <button
                ref={(el) => {
                  cardRefs.current.patient = el;
                }}
                type="button"
                onMouseEnter={() => setActiveShot("patient")}
                onClick={() => handleSelectShot("patient")}
                className={`snap-center shrink-0 w-[230px] lg:w-auto text-left rounded-[32px] border-[4px] bg-white p-3.5 shadow-xl transition-all duration-300 cursor-pointer lg:-mr-4 lg:-translate-y-1 ${
                  activeShot === "patient"
                    ? "border-teal-600 ring-2 ring-teal-500/15 lg:z-40 lg:-translate-y-4 lg:scale-[1.03]"
                    : "border-gray-300 lg:z-20 hover:lg:z-30"
                }`}
              >
                <div className="mx-auto w-14 h-3 rounded-full bg-gray-900 mb-2.5" />
                <div className="flex items-center justify-between text-[10px] text-gray-500 pb-2 border-b border-gray-100">
                  <span className="font-semibold text-teal-700">Patient Care Pass</span>
                  <QrCode className="w-3.5 h-3.5 text-gray-700" />
                </div>
                <div className="pt-2.5 space-y-2">
                  <div className="rounded-xl bg-teal-50 border border-teal-100 p-2">
                    <div className="text-[9px] font-mono text-teal-700">TOKEN #14 · CONFIRMED</div>
                    <div className="text-xs font-semibold text-gray-950">Dr. A. Sengupta</div>
                    <div className="text-[10px] text-gray-600">Tomorrow · 11:30 AM</div>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-gray-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Dose alarms &amp; Rx vault ready</span>
                  </div>
                </div>
                <div className="mx-auto w-12 h-1 rounded-full bg-gray-300 mt-3" />
              </button>

              {/* 5. Mobile WhatsApp + Digital Rx (iPhone Bezel) */}
              <button
                ref={(el) => {
                  cardRefs.current.whatsapp_rx = el;
                }}
                type="button"
                onMouseEnter={() => setActiveShot("whatsapp_rx")}
                onClick={() => handleSelectShot("whatsapp_rx")}
                className={`snap-center shrink-0 w-[230px] lg:w-auto text-left rounded-[32px] border-[4px] bg-[#ECFDF5] p-3.5 shadow-xl transition-all duration-300 cursor-pointer lg:translate-y-3 ${
                  activeShot === "whatsapp_rx"
                    ? "border-emerald-600 ring-2 ring-emerald-500/20 lg:z-40 lg:-translate-y-1 lg:scale-[1.03]"
                    : "border-emerald-300 lg:z-10 hover:lg:z-30"
                }`}
              >
                <div className="mx-auto w-14 h-3 rounded-full bg-emerald-950 mb-2.5" />
                <div className="flex items-center justify-between pb-2 border-b border-emerald-200/70">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800">
                    <MessageCircle className="w-3.5 h-3.5" />
                    WhatsApp + Rx
                  </span>
                  <span className="text-[9px] font-semibold bg-white px-1.5 py-0.5 rounded text-emerald-700">
                    0% Markup
                  </span>
                </div>
                <div className="pt-2.5 space-y-2">
                  <div className="rounded-xl bg-white p-2 text-[10px] text-gray-800 shadow-xs leading-snug">
                    Appointment confirmed! View your <strong>2-Page Digital Rx</strong> &amp; clinic pin.
                  </div>
                  <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-800">
                    <FileText className="w-3 h-3" />
                    <span>Instant PDF Sent</span>
                  </div>
                </div>
                <div className="mx-auto w-12 h-1 rounded-full bg-emerald-900/25 mt-3" />
              </button>
            </div>
          </div>
        </div>

        {/* Clean monochrome capability strip */}
        <div className="pt-4 border-t border-gray-100">
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2 text-xs sm:text-sm font-medium text-gray-500">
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
