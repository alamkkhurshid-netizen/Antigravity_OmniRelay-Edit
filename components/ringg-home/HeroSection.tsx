"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import Image from "next/image";
import { ArrowRight, Phone, X, Calendar, Globe, FileSpreadsheet, CreditCard } from "lucide-react";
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
  "PSTN & WhatsApp Voice",
  "0% WhatsApp Markup",
  "Live Calendar Sync",
  "2-Page Digital Rx",
  "Care Pass PWA",
  "5★ Google Review Guard",
];

export function HeroSection() {
  const [phoneInput, setPhoneInput] = useState("");
  const [sandboxModalOpen, setSandboxModalOpen] = useState(false);
  const [cycle, setCycle] = useState<{ activeIdx: number; prevIdx: number }>({ activeIdx: 0, prevIdx: -1 });
  const [hoverPaused, setHoverPaused] = useState(false);

  const slotARef = useRef<HTMLSpanElement | null>(null);
  const slotBRef = useRef<HTMLSpanElement | null>(null);
  const engineSpanRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const outcomeSpanRefs = useRef<Record<number, HTMLSpanElement | null>>({});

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

  const handleTrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSandboxModalOpen(true);
  };

  return (
    <section id="hero-try" className="bg-white pt-12 pb-14 sm:pt-16 sm:pb-18 px-6 border-b border-gray-100">
      <div className="max-w-6xl mx-auto text-center space-y-6">
        {/* Ringg-style Fanned Stack Logos spreading out from behind the Synthycon Center Mark */}
        <div className="relative h-16 w-full flex items-center justify-center" aria-hidden="true">
          {/* Far Left (desktop): Sheets / CRM */}
          <div className="hidden sm:flex absolute inset-0 items-center justify-center" style={{ zIndex: 5 }}>
            <div
              style={stackVar("-106px", "9px", "-12deg", "0.3", "0.65s", "0.72s")}
              className="synthycon-stack-fan flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 bg-white text-emerald-600 shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
            >
              <FileSpreadsheet className="w-4 h-4" />
            </div>
          </div>

          {/* Outer Left: WhatsApp */}
          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 10 }}>
            <div
              style={stackVar("-70px", "5px", "-8deg", "0.3", "0.6s", "0.58s")}
              className="synthycon-stack-fan flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
            >
              <Image src="/logos/whatsapp.svg" alt="" width={22} height={22} className="h-5 w-5" />
            </div>
          </div>

          {/* Inner Left: Calendar / Chat */}
          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 20 }}>
            <div
              style={stackVar("-36px", "1px", "-4deg", "0.3", "0.6s", "0.42s")}
              className="synthycon-stack-fan flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 bg-white text-sky-600 shadow-[0_4px_12px_rgba(0,0,0,0.07)]"
            >
              <Calendar className="w-5 h-5" />
            </div>
          </div>

          {/* Center Front: Official Synthycon Emblem */}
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

          {/* Inner Right: Web & Messaging */}
          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 20 }}>
            <div
              style={stackVar("36px", "1px", "4deg", "0.3", "0.6s", "0.48s")}
              className="synthycon-stack-fan flex h-11 w-11 items-center justify-center rounded-xl border border-gray-200 bg-white text-indigo-600 shadow-[0_4px_12px_rgba(0,0,0,0.07)]"
            >
              <Globe className="w-5 h-5" />
            </div>
          </div>

          {/* Outer Right: Voice Phone */}
          <div className="absolute inset-0 flex items-center justify-center" style={{ zIndex: 10 }}>
            <div
              style={stackVar("70px", "5px", "8deg", "0.3", "0.6s", "0.64s")}
              className="synthycon-stack-fan flex h-10 w-10 items-center justify-center rounded-xl border border-gray-200 bg-white text-[#0F766E] shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
            >
              <Phone className="w-4 h-4" />
            </div>
          </div>

          {/* Far Right (desktop): Chat / Payments */}
          <div className="hidden sm:flex absolute inset-0 items-center justify-center" style={{ zIndex: 5 }}>
            <div
              style={stackVar("106px", "9px", "12deg", "0.3", "0.65s", "0.78s")}
              className="synthycon-stack-fan flex h-9 w-9 items-center justify-center rounded-xl border border-gray-200 bg-white text-amber-600 shadow-[0_3px_10px_rgba(0,0,0,0.06)]"
            >
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
        </div>

        <h1
          onMouseEnter={() => setHoverPaused(true)}
          onMouseLeave={() => setHoverPaused(false)}
          className="flex flex-col lg:flex-row items-center justify-center gap-x-3 gap-y-1 text-3xl sm:text-4xl lg:text-[42px] xl:text-[48px] font-semibold tracking-[-0.03em] leading-[1.2] text-gray-950 lg:whitespace-nowrap mx-auto"
        >
          {/* Slot A: Synthycon Product Engine (smooth masked upward wheel + width glide) */}
          <span
            ref={slotARef}
            className="synthycon-roller-mask relative inline-flex items-center justify-center h-[1.3em] overflow-hidden transition-[width] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] align-middle"
          >
            {/* Invisible baseline holder on initial SSR frame */}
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

          {/* Slot B: Industry & Outcome with curated domain color (90ms wave follow) */}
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

        <p className="text-base sm:text-lg text-gray-500 max-w-2xl mx-auto leading-relaxed">
          Qualify more leads, automate bookings, and resolve support requests with Synthycon Voice, Flow, and WhatsApp.
        </p>

        {/* Inline Phone Number + Live Call Test */}
        <form
          onSubmit={handleTrySubmit}
          className="max-w-lg mx-auto rounded-full border border-gray-200 bg-white p-1.5 pl-4 shadow-sm hover:border-gray-300 transition-colors flex items-center gap-2"
        >
          <Phone className="w-4 h-4 text-gray-400 shrink-0" />
          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="Enter your phone number (e.g. 9831XXXXXX)"
            aria-label="Phone number"
            className="flex-1 min-w-0 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-gray-950 hover:bg-gray-800 px-5 py-2.5 text-sm font-medium text-white transition-colors cursor-pointer"
          >
            Try Synthycon Voice
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        <p className="text-xs text-gray-400">
          Experience Maya live in English, Hindi, or Bengali — powered by Synthycon&apos;s protected demo desk.
        </p>

        {/* Clean monochrome capability strip */}
        <div className="pt-8 border-t border-gray-100">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-gray-400 mb-5">
            One unified operating stack built for clinics, hospitals &amp; service teams
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-medium text-gray-500">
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
            <PatientExperienceSandbox surface="home" initialPhone={phoneInput} />
          </div>
        </div>
      )}
    </section>
  );
}
