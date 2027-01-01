"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import {
  Phone,
  X,
  BarChart3,
  ChevronDown,
} from "lucide-react";
import { MedicalIcon } from "@/components/icons/medical";
import { CountryFlagSvg } from "./CountryFlagSvg";
import { HeroStackLogoCluster } from "./HeroStackLogoCluster";

const PatientExperienceSandbox = dynamic(
  () => import("@/components/sandbox/patient-experience-sandbox").then((m) => m.PatientExperienceSandbox),
  { ssr: false }
);

const HERO_CYCLES = [
  { engine: "Synthycon AI Voice Agent", outcome: "Missed-Call Recovery", color: "#0F766E" },
  { engine: "Synthycon Flow", outcome: "Patient Satisfaction", color: "#059669" },
  { engine: "Synthycon WhatsApp", outcome: "Customer Satisfaction", color: "#4F46E5" },
  { engine: "Synthycon Voice", outcome: "Client Satisfaction", color: "#0284C7" },
  { engine: "Synthycon Flow", outcome: "Healthcare & Clinics", color: "#0F766E" },
  { engine: "Synthycon WhatsApp", outcome: "Diagnostic Chains", color: "#4F46E5" },
  { engine: "Synthycon Voice", outcome: "Retail & E-Commerce", color: "#B45309" },
  { engine: "Synthycon Flow", outcome: "Hospitality Teams", color: "#BE123C" },
] as const;

const ENGINE_LABELS = [
  "Synthycon AI Voice Agent",
  "Synthycon Voice",
  "Synthycon Flow",
  "Synthycon WhatsApp",
] as const;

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
    const tick = () => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      const el = slotARef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) return;
      }
      setCycle((s) => ({
        activeIdx: (s.activeIdx + 1) % HERO_CYCLES.length,
        prevIdx: s.activeIdx,
      }));
    };
    const timer = window.setInterval(tick, 3200);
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
        <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/70 px-3.5 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
          OUTCOME-LED REVENUE ARCHITECTURE
        </div>

        <HeroStackLogoCluster />

        {/* Single-line smooth upward masked flipping headline — clean SSR H1 for crawlers */}
        <h1
          onMouseEnter={() => setHoverPaused(true)}
          onMouseLeave={() => setHoverPaused(false)}
          className="flex flex-col lg:flex-row items-center justify-center gap-x-3 gap-y-1 text-[23px] sm:text-4xl lg:text-[38px] xl:text-[44px] font-semibold tracking-[-0.03em] leading-[1.2] text-gray-950 lg:whitespace-nowrap mx-auto"
        >
          <span
            ref={slotARef}
            className="synthycon-roller-mask relative inline-flex items-center justify-center h-[1.3em] overflow-hidden transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] align-middle"
          >
            {ENGINE_LABELS.filter(
              (label) => label === activeCycle.engine || prevCycle?.engine === label
            ).map((label) => {
              const isCurrent = activeCycle.engine === label;
              const isPrev = prevCycle?.engine === label && !isCurrent;
              const animClass =
                isCurrent && cycle.prevIdx !== -1
                  ? "synthycon-word-enter"
                  : isPrev
                    ? "synthycon-word-exit"
                    : "opacity-100";
              return (
                <span
                  key={label}
                  aria-hidden={!isCurrent}
                  ref={(el) => {
                    engineSpanRefs.current[label] = el;
                  }}
                  className={`${isPrev ? "absolute inset-x-0" : ""} flex items-center justify-center whitespace-nowrap ${animClass}`}
                >
                  {label}
                </span>
              );
            })}
          </span>

          <span className="text-gray-600 font-medium">powering</span>

          <span
            ref={slotBRef}
            className="synthycon-roller-mask relative inline-flex items-center justify-center h-[1.3em] overflow-hidden transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] align-middle"
          >
            {HERO_CYCLES.filter(
              (_, idx) => idx === cycle.activeIdx || idx === cycle.prevIdx
            ).map((item) => {
              const idx = HERO_CYCLES.indexOf(item);
              const isCurrent = idx === cycle.activeIdx;
              const isPrev = idx === cycle.prevIdx && !isCurrent;
              const animClass =
                isCurrent && cycle.prevIdx !== -1
                  ? "synthycon-word-enter"
                  : isPrev
                    ? "synthycon-word-exit"
                    : "opacity-100";
              return (
                <span
                  key={`${item.engine}-${item.outcome}`}
                  aria-hidden={!isCurrent}
                  ref={(el) => {
                    outcomeSpanRefs.current[idx] = el;
                  }}
                  style={{
                    color: item.color,
                    animationDelay: isCurrent || isPrev ? "90ms" : undefined,
                  }}
                  className={`${isPrev ? "absolute inset-x-0" : ""} flex items-center justify-center whitespace-nowrap ${animClass}`}
                >
                  {item.outcome}
                </span>
              );
            })}
          </span>
        </h1>

        {/* Revenue-Engine positioning + zero-lock-in compliance line */}
        <div className="space-y-2 max-w-2xl mx-auto">
          <p className="text-[14px] sm:text-base text-gray-700 leading-relaxed">
            An AI Revenue Engine for clinics and service teams: every call answered or called back automatically in Bengali, Hindi &amp; English, with slots locked live and confirmed on WhatsApp at 0% markup.
          </p>
          <p className="text-xs sm:text-sm text-gray-600">
            Every enquiry attended, patients left satisfied, driving revisits, referrals &amp; GEO AI search visibility · Fixed monthly fee, zero per-booking commission.
          </p>
        </div>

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
          <p className="text-xs text-gray-600 px-2">
            Instant interactive preview. No sales spam, no credit card.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs px-2">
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
                className={`shrink-0 rounded-full px-3 py-1.5 sm:py-1 text-xs font-medium transition-colors cursor-pointer ${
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
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-500/20 text-teal-300 px-2 py-0.5 text-xs font-semibold">
              <MedicalIcon name="health-dashboard" size={12} />
              {selectedPop.badge}
            </span>
            <span className="font-semibold">{selectedPop.title}:</span>
            <span className="text-slate-300 text-xs">{selectedPop.summary}</span>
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
                    className="text-xs font-medium text-teal-700 hover:underline cursor-pointer"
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
                      <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        6 Doctors in OPD
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="rounded-xl bg-[#071426] text-white p-3.5">
                        <div className="text-xs text-teal-300 uppercase tracking-wider">Bookings Today</div>
                        <div className="text-2xl font-bold mt-1">42</div>
                        <div className="text-xs text-slate-300 mt-0.5">+18% vs yesterday</div>
                      </div>
                      <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
                        <div className="text-xs text-emerald-700 uppercase tracking-wider font-semibold">Revenue</div>
                        <div className="text-2xl font-bold text-emerald-950 mt-1">₹84.5k</div>
                        <div className="text-xs text-emerald-700 mt-0.5">UPI + Cash reconciled</div>
                      </div>
                      <div className="rounded-xl bg-gray-50 border border-gray-200 p-3.5">
                        <div className="text-xs text-gray-600 uppercase tracking-wider font-semibold">Voice Handled</div>
                        <div className="text-2xl font-bold text-gray-950 mt-1">96.4%</div>
                        <div className="text-xs text-gray-600 mt-0.5">0 missed calls</div>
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
                          <span className="text-xs text-gray-400">D{i + 1}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-start sm:justify-center gap-4 sm:gap-6 overflow-x-auto snap-x snap-mandatory px-6 sm:px-2 py-3 no-scrollbar">
                {/* Mobile Frame 1: Calls Desk (Exact 374x820 un-squished phone chassis) */}
                <button
                  ref={(el) => {
                    cardRefs.current.calls = el;
                  }}
                  type="button"
                  aria-label="Preview Calls Desk screen"
                  aria-pressed={activeShot === "calls"}
                  onMouseEnter={() => setActiveShot("calls")}
                  onClick={() => handleSelectShot("calls")}
                  className={`snap-center shrink-0 h-[375px] sm:h-[420px] aspect-[374/820] overflow-hidden rounded-[28px] border-2 bg-[#0d1620] shadow-xl transition-all duration-300 cursor-pointer ${
                    activeShot === "calls"
                      ? "border-teal-400 -translate-y-1.5 scale-[1.02] ring-4 ring-teal-500/20"
                      : "border-slate-700/80 opacity-95 hover:opacity-100"
                  }`}
                >
                  <Image
                    src="/showcase/calls-live.webp"
                    alt="Synthycon Voice live call pickup and instant WhatsApp confirmation"
                    width={374}
                    height={820}
                    sizes="(max-width: 640px) 171px, 192px"
                    className="w-full h-full object-cover"
                  />
                </button>

                {/* Mobile Frame 2: Patient Care Pass (Matching 374x820 un-squished phone chassis) */}
                <button
                  ref={(el) => {
                    cardRefs.current.patient = el;
                  }}
                  type="button"
                  aria-label="Preview Patient Care Pass screen"
                  aria-pressed={activeShot === "patient"}
                  onMouseEnter={() => setActiveShot("patient")}
                  onClick={() => handleSelectShot("patient")}
                  className={`snap-center shrink-0 h-[375px] sm:h-[420px] aspect-[374/820] overflow-hidden rounded-[28px] border-2 bg-[#0d1620] shadow-xl transition-all duration-300 cursor-pointer ${
                    activeShot === "patient"
                      ? "border-teal-400 -translate-y-1.5 scale-[1.02] ring-4 ring-teal-500/20"
                      : "border-slate-700/80 opacity-95 hover:opacity-100"
                  }`}
                >
                  <Image
                    src="/showcase/care-pass.webp"
                    alt="Patient Care Pass with token number, dose alarm, and 2-page digital Rx"
                    width={374}
                    height={820}
                    priority
                    sizes="(max-width: 640px) 171px, 192px"
                    className="w-full h-full object-cover"
                  />
                </button>

                {/* Mobile Frame 3: WhatsApp + 2-Page Digital Rx (Matching 374x820 un-squished phone chassis) */}
                <button
                  ref={(el) => {
                    cardRefs.current.whatsapp_rx = el;
                  }}
                  type="button"
                  aria-label="Preview WhatsApp plus 2-Page Digital Rx screen"
                  aria-pressed={activeShot === "whatsapp_rx"}
                  onMouseEnter={() => setActiveShot("whatsapp_rx")}
                  onClick={() => handleSelectShot("whatsapp_rx")}
                  className={`snap-center shrink-0 h-[375px] sm:h-[420px] aspect-[374/820] overflow-hidden rounded-[28px] border-2 bg-[#0d1620] shadow-xl transition-all duration-300 cursor-pointer ${
                    activeShot === "whatsapp_rx"
                      ? "border-emerald-400 -translate-y-1.5 scale-[1.02] ring-4 ring-emerald-500/20"
                      : "border-slate-700/80 opacity-95 hover:opacity-100"
                  }`}
                >
                  <Image
                    src="/showcase/whatsapp-rx.webp"
                    alt="Synthycon official WhatsApp booking and 2-page digital prescription PDF"
                    width={374}
                    height={820}
                    sizes="(max-width: 640px) 171px, 192px"
                    className="w-full h-full object-cover"
                  />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Subtle compact capability strip */}
        <div className="pt-3 border-t border-gray-100">
          <div className="flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-6 gap-y-1.5 text-xs sm:text-xs font-medium text-gray-500">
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
