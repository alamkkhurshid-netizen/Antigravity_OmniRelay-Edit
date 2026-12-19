"use client";

import { useEffect, useState } from "react";
import {
  PhoneCall,
  ShieldCheck,
  Building2,
  HeartPulse,
  Stethoscope,
  QrCode,
  CheckCircle2,
  Activity,
  Users,
  Sparkles,
  Award,
  Clock,
  AlertCircle,
  MessageSquare,
  Lock,
  Pause,
  Play,
  ArrowDown,
  ArrowRight,
} from "lucide-react";

type PillarId = 1 | 2 | 3 | 4;

type PillarMeta = {
  id: PillarId;
  shortLabel: string;
  title: string;
  liveEvent: string;
  metricBadge: string;
  accentDot: string;
  activeRing: string;
};

const PILLARS: PillarMeta[] = [
  {
    id: 1,
    shortLabel: "1 · Synthycon Access",
    title: "Synthycon Access",
    liveEvent:
      "Patient scans QR / calls Maya Access Desk -> slot verified -> Care Visit confirmed.",
    metricBadge: "< 600ms Voice Pickup",
    accentDot: "bg-teal-500",
    activeRing: "ring-2 ring-teal-500/80 border-teal-400 shadow-[0_14px_40px_rgba(20,184,166,0.16)]",
  },
  {
    id: 2,
    shortLabel: "2 · Clinic Cloud",
    title: "Synthycon Clinic Cloud",
    liveEvent:
      "Encounter recorded in ClinicOS & Doctor Workspace -> OPD revenue & exceptions reconciled.",
    metricBadge: "100% Counter Audit",
    accentDot: "bg-sky-500",
    activeRing: "ring-2 ring-sky-500/80 border-sky-400 shadow-[0_14px_40px_rgba(14,165,233,0.16)]",
  },
  {
    id: 3,
    shortLabel: "3 · Patient Companion",
    title: "SynthyCare Patient Companion",
    liveEvent:
      "CarePass unlocked on verified mobile -> CareCall AI, Family Circle & DailyWell earn CarePoints.",
    metricBadge: "Zero-App Mobile Pass",
    accentDot: "bg-emerald-500",
    activeRing: "ring-2 ring-emerald-500/80 border-emerald-400 shadow-[0_14px_40px_rgba(16,185,129,0.16)]",
  },
  {
    id: 4,
    shortLabel: "4 · DoctorConnect",
    title: "DoctorConnect",
    liveEvent:
      "Time-limited Care Window or Priority Callback routed under doctor Clinical Control.",
    metricBadge: "Doctor-Gated Windows",
    accentDot: "bg-violet-500",
    activeRing: "ring-2 ring-violet-500/80 border-violet-400 shadow-[0_14px_40px_rgba(139,92,246,0.16)]",
  },
];

const TRUST_CLAUSES = [
  "Consent",
  "Tenant isolation",
  "Patient-controlled sharing",
  "Audit trail",
  "Clinical boundaries",
  "Emergency disclaimer",
];

function AnimatedEdgePill({
  label,
  active,
  direction = "down",
}: {
  label: string;
  active?: boolean;
  direction?: "down" | "right";
}) {
  return (
    <div className="flex flex-col items-center justify-center my-1.5 relative">
      <div
        className={`relative flex items-center justify-center ${
          direction === "down" ? "h-8 w-8" : "w-10 h-6"
        }`}
      >
        <svg
          className={direction === "down" ? "w-5 h-8" : "w-10 h-5"}
          viewBox={direction === "down" ? "0 0 20 32" : "0 0 40 20"}
          fill="none"
        >
          <path
            d={direction === "down" ? "M10 0 L10 30" : "M0 10 L38 10"}
            stroke={active ? "#0d9488" : "#cbd5e1"}
            strokeWidth="1.75"
            strokeDasharray="4 4"
            className="transition-colors duration-300"
          />
          {active && (
            <circle r="3" fill="#0d9488">
              <animateMotion
                dur="1.4s"
                repeatCount="indefinite"
                path={direction === "down" ? "M10 0 L10 30" : "M0 10 L38 10"}
              />
            </circle>
          )}
        </svg>
      </div>
      <span
        className={`text-[10.5px] font-medium px-2 py-0.5 rounded-full border transition-colors ${
          active
            ? "bg-teal-50 text-teal-800 border-teal-200"
            : "bg-white/90 text-gray-500 border-gray-200/80"
        }`}
      >
        {label}
      </span>
    </div>
  );
}

export function CareContinuumSection() {
  const [activePillar, setActivePillar] = useState<PillarId>(1);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);

  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = setInterval(() => {
      setActivePillar((prev) => (prev === 4 ? 1 : ((prev + 1) as PillarId)));
    }, 3400);
    return () => clearInterval(timer);
  }, [isAutoPlaying]);

  const currentMeta = PILLARS.find((p) => p.id === activePillar) ?? PILLARS[0];

  const handleSelectPillar = (id: PillarId) => {
    setActivePillar(id);
    setIsAutoPlaying(false);
  };

  return (
    <section
      id="care-continuum"
      className="border-t border-gray-100 bg-gradient-to-b from-gray-50/70 via-white to-gray-50/60 py-20 sm:py-24 overflow-hidden"
    >
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8">
        {/* Header */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-gray-700 shadow-2xs mb-4">
            <span className="h-2 w-2 rounded-full bg-teal-500 animate-pulse" />
            Synthycon Care Continuum
          </div>
          <h2 className="text-2xl sm:text-[38px] font-semibold tracking-tight text-gray-950 leading-[1.15]">
            From Patient Access to Connected Care, Daily Health and Revenue Intelligence
          </h2>
          <p className="mt-3.5 text-[14.5px] sm:text-[15.5px] text-gray-600 leading-relaxed">
            Every touchpoint connects under one encrypted trust spine — eliminating fragmented
            call centres, unlogged clinic walk-ins, and lost post-visit engagement.
          </p>
        </div>

        {/* Interactive Step Controller + Live Signal Ticker */}
        <div className="mb-8 rounded-2xl border border-gray-200/90 bg-white p-3 sm:p-4 shadow-xs">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {PILLARS.map((pillar) => {
                const isActive = pillar.id === activePillar;
                return (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => handleSelectPillar(pillar.id)}
                    className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-all cursor-pointer ${
                      isActive
                        ? "bg-gray-950 text-white shadow-xs"
                        : "bg-gray-100/80 text-gray-700 hover:bg-gray-200/70"
                    }`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full ${
                        isActive ? "bg-teal-400 animate-pulse" : pillar.accentDot
                      }`}
                    />
                    {pillar.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between lg:justify-end gap-3 border-t lg:border-t-0 pt-2.5 lg:pt-0 border-gray-100">
              <span className="text-[11.5px] font-semibold text-teal-700 bg-teal-50 border border-teal-200/80 rounded-full px-2.5 py-1">
                {currentMeta.metricBadge}
              </span>
              <button
                type="button"
                onClick={() => setIsAutoPlaying((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1 text-[12px] font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
                aria-label={isAutoPlaying ? "Pause live continuum cycle" : "Resume live continuum cycle"}
              >
                {isAutoPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    Live Flow
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    Resume Flow
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="mt-3 pt-3 border-t border-gray-100 flex items-center gap-2.5 text-[12.5px] text-gray-700">
            <span className="inline-flex items-center gap-1 rounded-md bg-gray-950 text-white px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wider shrink-0">
              Signal
            </span>
            <span className="font-medium text-gray-900">{currentMeta.title}:</span>
            <span className="text-gray-600 truncate">{currentMeta.liveEvent}</span>
          </div>
        </div>

        {/* ============================================================ */}
        {/* DESKTOP ANIMATED CARE CONTINUUM DIAGRAM (lg and above)        */}
        {/* ============================================================ */}
        <div className="hidden lg:block relative">
          {/* TIER 1: 1 SYNTHYCON ACCESS */}
          <div className="max-w-[410px] mx-auto">
            <div
              onClick={() => handleSelectPillar(1)}
              className={`rounded-2xl border bg-[#ecf8f6]/90 p-5 cursor-pointer transition-all duration-500 ${
                activePillar === 1
                  ? PILLARS[0].activeRing
                  : "border-teal-200/80 hover:border-teal-300"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="text-[12.5px] font-bold uppercase tracking-[0.1em] text-teal-900 flex items-center gap-2">
                  <span className="w-5 h-5 rounded-md bg-teal-600 text-white inline-flex items-center justify-center text-[11px] font-bold">
                    1
                  </span>
                  Synthycon Access
                </div>
                {activePillar === 1 && (
                  <span className="text-[10.5px] font-semibold text-teal-700 bg-white border border-teal-200 rounded-full px-2 py-0.5">
                    Active Intake
                  </span>
                )}
              </div>

              {/* 3 vertical nodes */}
              <div className="space-y-0">
                <div className="rounded-xl border border-teal-200/80 bg-white px-4 py-2.5 shadow-2xs flex items-start gap-3">
                  <QrCode className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[12.5px] font-semibold text-gray-950">
                      Clinic Identity Gateway
                    </div>
                    <div className="text-[11.5px] text-gray-600">
                      Dedicated QR, phone, WhatsApp and booking page
                    </div>
                  </div>
                </div>

                <AnimatedEdgePill label="patient initiates" active={activePillar === 1} />

                <div className="rounded-xl border border-teal-200/80 bg-white px-4 py-2.5 shadow-2xs flex items-start gap-3">
                  <PhoneCall className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[12.5px] font-semibold text-gray-950">
                      Maya Access Desk
                    </div>
                    <div className="text-[11.5px] text-gray-600">
                      Enquiries, booking, reschedule, cancel, callback and handoff
                    </div>
                  </div>
                </div>

                <AnimatedEdgePill label="appointment completed" active={activePillar === 1} />

                <div className="rounded-xl border border-teal-200/80 bg-white px-4 py-2.5 shadow-2xs flex items-start gap-3">
                  <CheckCircle2 className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                  <div>
                    <div className="text-[12.5px] font-semibold text-gray-950">
                      Verified Care Visit
                    </div>
                    <div className="text-[11.5px] text-gray-600">
                      Clinic, doctor, service and encounter confirmation
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* DEDICATED BRANCH CONDUIT SVG BAND (Tier 1 -> Left Companion & Right Cloud) */}
          <div className="relative h-14 w-full max-w-[1140px] mx-auto">
            <svg
              viewBox="0 0 1140 56"
              fill="none"
              className="w-full h-full overflow-visible"
              preserveAspectRatio="none"
            >
              {/* Left branch path: Verified Care Visit -> CarePass Invitation */}
              <path
                id="path-access-to-carepass"
                d="M 540 0 L 540 22 L 220 22 L 220 56"
                stroke={activePillar === 1 || activePillar === 3 ? "#0d9488" : "#cbd5e1"}
                strokeWidth="2"
                strokeDasharray="5 5"
                className="transition-colors duration-300"
              />
              {/* Right branch path: Verified Care Visit -> Synthycon Clinic Cloud */}
              <path
                id="path-access-to-cloud"
                d="M 600 0 L 600 22 L 940 22 L 940 56"
                stroke={activePillar === 1 || activePillar === 2 ? "#0284c7" : "#cbd5e1"}
                strokeWidth="2"
                strokeDasharray="5 5"
                className="transition-colors duration-300"
              />

              {/* Moving particle pulses */}
              {(activePillar === 1 || activePillar === 3) && (
                <circle r="4" fill="#10b981">
                  <animateMotion dur="2s" repeatCount="indefinite">
                    <mpath href="#path-access-to-carepass" />
                  </animateMotion>
                </circle>
              )}
              {(activePillar === 1 || activePillar === 2) && (
                <circle r="4" fill="#0ea5e9">
                  <animateMotion dur="2s" repeatCount="indefinite">
                    <mpath href="#path-access-to-cloud" />
                  </animateMotion>
                </circle>
              )}
            </svg>

            <span className="absolute left-[18%] top-2.5 bg-white border border-gray-200 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium text-gray-600 shadow-2xs">
              verified post-visit invite
            </span>
            <span className="absolute right-[15%] top-2.5 bg-white border border-gray-200 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium text-gray-600 shadow-2xs">
              encounter recorded
            </span>
          </div>

          {/* TIER 2: 3-COLUMN ARCHITECTURE (Companion | Animated Conduit | Trust + DoctorConnect + Cloud) */}
          <div className="max-w-[1140px] mx-auto grid grid-cols-[440px_68px_1fr] items-stretch">
            {/* LEFT COLUMN: 3 SYNTHYCARE PATIENT COMPANION */}
            <div
              onClick={() => handleSelectPillar(3)}
              className={`rounded-2xl border bg-[#ecfbf6]/80 p-5 cursor-pointer transition-all duration-500 flex flex-col justify-between ${
                activePillar === 3
                  ? PILLARS[2].activeRing
                  : "border-emerald-200/85 hover:border-emerald-300"
              }`}
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="text-[12.5px] font-bold uppercase tracking-[0.1em] text-emerald-950 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-emerald-600 text-white inline-flex items-center justify-center text-[11px] font-bold">
                      3
                    </span>
                    SynthyCare Patient Companion
                  </div>
                  {activePillar === 3 && (
                    <span className="text-[10.5px] font-semibold text-emerald-800 bg-white border border-emerald-200 rounded-full px-2 py-0.5">
                      Patient Vault Live
                    </span>
                  )}
                </div>

                {/* CarePass Invitation */}
                <div className="rounded-xl border border-emerald-200/90 bg-white px-4 py-2.5 shadow-2xs max-w-[290px] mx-auto text-center">
                  <div className="text-[12.5px] font-semibold text-gray-950">
                    CarePass Invitation
                  </div>
                  <div className="text-[11px] text-gray-600">
                    Post-visit activation on verified mobile identity
                  </div>
                </div>

                <AnimatedEdgePill label="activate" active={activePillar === 3} />

                {/* Care Passport */}
                <div className="rounded-xl border border-emerald-300/90 bg-white px-4 py-3 shadow-xs max-w-[310px] mx-auto text-center">
                  <div className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-gray-950">
                    <HeartPulse className="w-4 h-4 text-emerald-600" />
                    Care Passport
                  </div>
                  <div className="text-[11px] text-gray-600 mt-0.5">
                    Patient-controlled health vault, visits, prescriptions and reports
                  </div>
                </div>

                {/* 3 branching modules */}
                <div className="mt-4 grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-emerald-200/80 bg-white p-2.5 shadow-2xs">
                    <div className="flex items-center gap-1 text-[11.5px] font-semibold text-gray-950 mb-1">
                      <PhoneCall className="w-3 h-3 text-emerald-600 shrink-0" />
                      CareCall AI
                    </div>
                    <p className="text-[10px] text-gray-600 leading-snug">
                      Custom voice reminders, medication acknowledgement and escalation
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200/80 bg-white p-2.5 shadow-2xs">
                    <div className="flex items-center gap-1 text-[11.5px] font-semibold text-gray-950 mb-1">
                      <Users className="w-3 h-3 text-emerald-600 shrink-0" />
                      Family Circle
                    </div>
                    <p className="text-[10px] text-gray-600 leading-snug">
                      Elder-parent support, caregiver permissions and shared routines
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200/80 bg-white p-2.5 shadow-2xs">
                    <div className="flex items-center gap-1 text-[11.5px] font-semibold text-gray-950 mb-1">
                      <Sparkles className="w-3 h-3 text-emerald-600 shrink-0" />
                      DailyWell AI
                    </div>
                    <p className="text-[10px] text-gray-600 leading-snug">
                      Rise routine, food lens, activity, meditation, sleep and habits
                    </p>
                  </div>
                </div>
              </div>

              {/* Lower tier inside Patient Companion */}
              <div className="mt-4 space-y-2.5">
                <div className="flex justify-center">
                  <ArrowDown className="w-4 h-4 text-emerald-500/80" />
                </div>

                <div className="rounded-xl border border-emerald-200/80 bg-white px-4 py-2.5 shadow-2xs max-w-[300px] mx-auto text-center">
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-gray-950">
                    <Activity className="w-3.5 h-3.5 text-emerald-600" />
                    My Health Review
                  </div>
                  <div className="text-[10.5px] text-gray-600">
                    Self-reported adherence, vital and habit trends with monthly curves
                  </div>
                </div>

                <AnimatedEdgePill label="engagement" active={activePillar === 3} />

                <div className="rounded-xl border border-emerald-300 bg-white px-4 py-2.5 shadow-2xs max-w-[300px] mx-auto text-center">
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-gray-950">
                    <Award className="w-3.5 h-3.5 text-amber-500" />
                    CarePoints
                  </div>
                  <div className="text-[10.5px] text-gray-600">
                    Rewards for healthy engagement, records and appropriate follow-up
                  </div>
                </div>
              </div>
            </div>

            {/* CENTER GUTTER: ANIMATED SVG CONDUITS BETWEEN PILLAR 3 & TRUST / DOCTORCONNECT / CLOUD */}
            <div className="relative flex flex-col justify-between py-10">
              <svg viewBox="0 0 68 520" fill="none" className="w-full h-full">
                {/* Care Passport <-> Trust Fabric */}
                <path
                  id="bridge-trust"
                  d="M 0 110 L 68 110"
                  stroke="#0f172a"
                  strokeWidth="1.75"
                  strokeDasharray="4 4"
                />
                <circle r="3.5" fill="#14b8a6">
                  <animateMotion dur="1.8s" repeatCount="indefinite">
                    <mpath href="#bridge-trust" />
                  </animateMotion>
                </circle>

                {/* Care Passport -> DoctorConnect (treating relationship) */}
                <path
                  id="bridge-doctorconnect"
                  d="M 0 230 C 28 230, 40 230, 68 230"
                  stroke={activePillar === 4 || activePillar === 3 ? "#7c3aed" : "#cbd5e1"}
                  strokeWidth="2"
                />
                {(activePillar === 4 || activePillar === 3) && (
                  <circle r="3.5" fill="#7c3aed">
                    <animateMotion dur="1.6s" repeatCount="indefinite">
                      <mpath href="#bridge-doctorconnect" />
                    </animateMotion>
                  </circle>
                )}

                {/* Scoped & revocable access -> Clinic Cloud */}
                <path
                  id="bridge-cloud"
                  d="M 0 430 L 68 430"
                  stroke={activePillar === 2 || activePillar === 3 ? "#0284c7" : "#cbd5e1"}
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
                {(activePillar === 2 || activePillar === 3) && (
                  <circle r="3.5" fill="#0284c7">
                    <animateMotion dur="1.7s" repeatCount="indefinite">
                      <mpath href="#bridge-cloud" />
                    </animateMotion>
                  </circle>
                )}
              </svg>

              <span className="absolute left-1/2 -translate-x-1/2 top-[38%] bg-white border border-violet-200 rounded-md px-1.5 py-0.5 text-[9px] font-semibold text-violet-700 whitespace-nowrap shadow-2xs">
                treating link
              </span>
              <span className="absolute left-1/2 -translate-x-1/2 bottom-[14%] bg-white border border-sky-200 rounded-md px-1.5 py-0.5 text-[9px] font-semibold text-sky-700 whitespace-nowrap shadow-2xs">
                scoped access
              </span>
            </div>

            {/* RIGHT COLUMN: TRUST FABRIC + 4 DOCTORCONNECT + 2 SYNTHYCON CLINIC CLOUD */}
            <div className="flex flex-col justify-between gap-4">
              {/* SYNTHYCON TRUST FABRIC */}
              <div className="rounded-xl bg-[#071426] text-white px-5 py-3.5 shadow-md border border-slate-800 relative overflow-hidden">
                <div className="flex items-center justify-center gap-2 text-[11.5px] font-bold uppercase tracking-[0.16em] text-teal-300 mb-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-400" />
                  Synthycon Trust Fabric
                </div>
                <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11px] text-slate-200">
                  {TRUST_CLAUSES.map((clause, idx) => (
                    <span key={clause} className="inline-flex items-center gap-2.5">
                      <span>{clause}</span>
                      {idx < TRUST_CLAUSES.length - 1 && (
                        <span className="text-slate-600">|</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              {/* 4 DOCTORCONNECT */}
              <div
                onClick={() => handleSelectPillar(4)}
                className={`rounded-2xl border bg-[#f5f3ff]/80 p-5 cursor-pointer transition-all duration-500 ${
                  activePillar === 4
                    ? PILLARS[3].activeRing
                    : "border-violet-200/85 hover:border-violet-300"
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="text-[12.5px] font-bold uppercase tracking-[0.1em] text-violet-950 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-violet-600 text-white inline-flex items-center justify-center text-[11px] font-bold">
                      4
                    </span>
                    DoctorConnect
                  </div>
                  <span className="text-[10.5px] font-medium text-violet-700 bg-white border border-violet-200 rounded-full px-2.5 py-0.5">
                    treating relationship &amp; boundaries
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl border border-violet-200/80 bg-white p-3 shadow-2xs">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold text-gray-950 mb-1">
                      <Clock className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                      Consult Window
                    </div>
                    <p className="text-[10.5px] text-gray-600 leading-snug">
                      Paid, scheduled digital consultation
                    </p>
                  </div>

                  <div className="rounded-xl border border-amber-300/90 bg-amber-50/75 p-3 shadow-2xs">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold text-amber-950 mb-1">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      Priority Callback
                    </div>
                    <p className="text-[10.5px] text-amber-900/85 leading-snug">
                      Urgent human response request — not an emergency service
                    </p>
                  </div>

                  <div className="rounded-xl border border-violet-200/80 bg-white p-3 shadow-2xs">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold text-gray-950 mb-1">
                      <MessageSquare className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                      Care Window
                    </div>
                    <p className="text-[10.5px] text-gray-600 leading-snug">
                      Time-limited post-visit messages
                    </p>
                  </div>
                </div>

                <AnimatedEdgePill
                  label="clinical escalation & boundaries"
                  active={activePillar === 4}
                />

                <div className="rounded-xl border border-violet-300/90 bg-white px-4 py-2.5 shadow-2xs text-center max-w-[380px] mx-auto">
                  <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-gray-950">
                    <Lock className="w-3.5 h-3.5 text-violet-600" />
                    Clinical Control
                  </div>
                  <div className="text-[10.5px] text-gray-600">
                    Doctor can close, redirect, block misuse or escalate appropriately
                  </div>
                </div>
              </div>

              {/* Outcome & follow-up conduit */}
              <div className="flex items-center justify-center">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-white px-3 py-0.5 text-[10.5px] font-medium text-sky-800 shadow-2xs">
                  <ArrowDown className="w-3 h-3 text-sky-600" />
                  outcome and follow-up synced to Clinic Cloud
                </span>
              </div>

              {/* 2 SYNTHYCON CLINIC CLOUD */}
              <div
                onClick={() => handleSelectPillar(2)}
                className={`rounded-2xl border bg-[#eef6fc]/85 p-5 cursor-pointer transition-all duration-500 ${
                  activePillar === 2
                    ? PILLARS[1].activeRing
                    : "border-sky-200/85 hover:border-sky-300"
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="text-[12.5px] font-bold uppercase tracking-[0.1em] text-sky-950 flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-sky-600 text-white inline-flex items-center justify-center text-[11px] font-bold">
                      2
                    </span>
                    Synthycon Clinic Cloud
                  </div>
                  {activePillar === 2 && (
                    <span className="text-[10.5px] font-semibold text-sky-800 bg-white border border-sky-200 rounded-full px-2 py-0.5">
                      Revenue &amp; Ops Sync
                    </span>
                  )}
                </div>

                {/* Top Workspace */}
                <div className="rounded-xl border border-sky-200/90 bg-white px-4 py-2.5 shadow-2xs text-center mb-3">
                  <div className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-gray-950">
                    <Building2 className="w-4 h-4 text-sky-600" />
                    ClinicOS Workspace
                  </div>
                  <div className="text-[11px] text-gray-600">
                    Schedule, CRM, inbox, tasks, consent and patient timeline
                  </div>
                </div>

                {/* Bottom Two Workspaces */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-sky-200/85 bg-white p-3 shadow-2xs">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold text-gray-950 mb-1">
                      <Stethoscope className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      Doctor Workspace
                    </div>
                    <p className="text-[10.5px] text-gray-600 leading-snug">
                      Consultation records, documents, follow-ups and authorised chat
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-200/85 bg-white p-3 shadow-2xs">
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold text-gray-950 mb-1">
                      <Activity className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                      Revenue Intelligence
                    </div>
                    <p className="text-[10.5px] text-gray-600 leading-snug">
                      Access, conversion, attendance, exceptions and reconciliation
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ============================================================ */}
        {/* MOBILE VERTICAL CONNECTED SPINE (< lg viewports)              */}
        {/* ============================================================ */}
        <div className="lg:hidden space-y-4">
          {/* Pillar 1 */}
          <div
            onClick={() => handleSelectPillar(1)}
            className={`rounded-2xl border bg-[#ecf8f6]/90 p-4 transition-all ${
              activePillar === 1 ? PILLARS[0].activeRing : "border-teal-200"
            }`}
          >
            <div className="text-[12px] font-bold uppercase tracking-wider text-teal-900 mb-2.5 flex items-center gap-2">
              <span className="w-5 h-5 rounded bg-teal-600 text-white inline-flex items-center justify-center text-[11px]">
                1
              </span>
              Synthycon Access
            </div>
            <div className="space-y-2 text-[12px]">
              <div className="rounded-xl bg-white border border-teal-200/80 p-3">
                <div className="font-semibold text-gray-950">Clinic Identity Gateway</div>
                <div className="text-gray-600 text-[11px]">
                  Dedicated QR, phone, WhatsApp and booking page
                </div>
              </div>
              <div className="flex justify-center">
                <ArrowDown className="w-3.5 h-3.5 text-teal-600" />
              </div>
              <div className="rounded-xl bg-white border border-teal-200/80 p-3">
                <div className="font-semibold text-gray-950">Maya Access Desk</div>
                <div className="text-gray-600 text-[11px]">
                  Enquiries, booking, reschedule, cancel, callback and handoff
                </div>
              </div>
              <div className="flex justify-center">
                <ArrowDown className="w-3.5 h-3.5 text-teal-600" />
              </div>
              <div className="rounded-xl bg-white border border-teal-200/80 p-3">
                <div className="font-semibold text-gray-950">Verified Care Visit</div>
                <div className="text-gray-600 text-[11px]">
                  Clinic, doctor, service and encounter confirmation
                </div>
              </div>
            </div>
          </div>

          {/* Trust Fabric Mobile Pill */}
          <div className="rounded-xl bg-[#071426] text-white p-4 text-center">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-teal-300 mb-1.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              Synthycon Trust Fabric
            </div>
            <div className="text-[11px] text-slate-300 leading-relaxed">
              {TRUST_CLAUSES.join(" · ")}
            </div>
          </div>

          {/* Pillar 2 Mobile */}
          <div
            onClick={() => handleSelectPillar(2)}
            className={`rounded-2xl border bg-[#eef6fc]/90 p-4 transition-all ${
              activePillar === 2 ? PILLARS[1].activeRing : "border-sky-200"
            }`}
          >
            <div className="text-[12px] font-bold uppercase tracking-wider text-sky-950 mb-2.5 flex items-center gap-2">
              <span className="w-5 h-5 rounded bg-sky-600 text-white inline-flex items-center justify-center text-[11px]">
                2
              </span>
              Synthycon Clinic Cloud
            </div>
            <div className="space-y-2 text-[12px]">
              <div className="rounded-xl bg-white border border-sky-200/80 p-3">
                <div className="font-semibold text-gray-950">ClinicOS Workspace</div>
                <div className="text-gray-600 text-[11px]">
                  Schedule, CRM, inbox, tasks, consent and patient timeline
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div className="rounded-xl bg-white border border-sky-200/80 p-3">
                  <div className="font-semibold text-gray-950">Doctor Workspace</div>
                  <div className="text-gray-600 text-[11px]">
                    Consultation records, documents, follow-ups and authorised chat
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-sky-200/80 p-3">
                  <div className="font-semibold text-gray-950">Revenue Intelligence</div>
                  <div className="text-gray-600 text-[11px]">
                    Access, conversion, attendance, exceptions and reconciliation
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Pillar 3 Mobile */}
          <div
            onClick={() => handleSelectPillar(3)}
            className={`rounded-2xl border bg-[#ecfbf6]/90 p-4 transition-all ${
              activePillar === 3 ? PILLARS[2].activeRing : "border-emerald-200"
            }`}
          >
            <div className="text-[12px] font-bold uppercase tracking-wider text-emerald-950 mb-2.5 flex items-center gap-2">
              <span className="w-5 h-5 rounded bg-emerald-600 text-white inline-flex items-center justify-center text-[11px]">
                3
              </span>
              SynthyCare Patient Companion
            </div>
            <div className="space-y-2 text-[12px]">
              <div className="rounded-xl bg-white border border-emerald-200/80 p-3">
                <div className="font-semibold text-gray-950">
                  CarePass Invitation <ArrowRight className="inline w-3 h-3 mx-1" /> Care Passport
                </div>
                <div className="text-gray-600 text-[11px]">
                  Post-visit mobile activation into patient-controlled health vault
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div className="rounded-lg bg-white border border-emerald-200/80 p-2 text-center">
                  <div className="font-semibold text-gray-950 text-[11px]">CareCall AI</div>
                </div>
                <div className="rounded-lg bg-white border border-emerald-200/80 p-2 text-center">
                  <div className="font-semibold text-gray-950 text-[11px]">Family Circle</div>
                </div>
                <div className="rounded-lg bg-white border border-emerald-200/80 p-2 text-center">
                  <div className="font-semibold text-gray-950 text-[11px]">DailyWell AI</div>
                </div>
              </div>
              <div className="rounded-xl bg-white border border-emerald-200/80 p-3">
                <div className="font-semibold text-gray-950">
                  My Health Review <ArrowRight className="inline w-3 h-3 mx-1" /> CarePoints
                </div>
                <div className="text-gray-600 text-[11px]">
                  Adherence curves &amp; rewards for healthy follow-up engagement
                </div>
              </div>
            </div>
          </div>

          {/* Pillar 4 Mobile */}
          <div
            onClick={() => handleSelectPillar(4)}
            className={`rounded-2xl border bg-[#f5f3ff]/90 p-4 transition-all ${
              activePillar === 4 ? PILLARS[3].activeRing : "border-violet-200"
            }`}
          >
            <div className="text-[12px] font-bold uppercase tracking-wider text-violet-950 mb-2.5 flex items-center gap-2">
              <span className="w-5 h-5 rounded bg-violet-600 text-white inline-flex items-center justify-center text-[11px]">
                4
              </span>
              DoctorConnect
            </div>
            <div className="space-y-2 text-[12px]">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="rounded-xl bg-white border border-violet-200/80 p-2.5">
                  <div className="font-semibold text-gray-950">Consult Window</div>
                  <div className="text-gray-600 text-[11px]">Paid scheduled digital consult</div>
                </div>
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5">
                  <div className="font-semibold text-amber-950">Priority Callback</div>
                  <div className="text-amber-900/80 text-[11px]">
                    Urgent response (non-emergency)
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-violet-200/80 p-2.5">
                  <div className="font-semibold text-gray-950">Care Window</div>
                  <div className="text-gray-600 text-[11px]">Time-limited post-visit chat</div>
                </div>
              </div>
              <div className="rounded-xl bg-white border border-violet-200/80 p-3">
                <div className="font-semibold text-gray-950">Clinical Control</div>
                <div className="text-gray-600 text-[11px]">
                  Doctor can close, redirect, block misuse or escalate appropriately
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
