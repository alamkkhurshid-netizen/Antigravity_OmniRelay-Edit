"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import {
  PhoneCall,
  Building2,
  HeartPulse,
  Stethoscope,
  ShieldCheck,
  Pause,
  Play,
  ArrowRight,
  FileText,
} from "lucide-react";

type PillarId = 1 | 2 | 3 | 4;

type PillarConfig = {
  id: PillarId;
  num: string;
  title: string;
  subtitle: string;
  chips: string[];
  liveSentence: string;
  detailSteps: Array<{ title: string; note: string }>;
  icon: React.ComponentType<{ className?: string }>;
  dotColor: string;
  badgeColor: string;
  ringClass: string;
};

const PILLARS: PillarConfig[] = [
  {
    id: 1,
    num: "01",
    title: "Synthycon Access",
    subtitle: "QR, Maya Voice & WhatsApp intake",
    chips: ["Identity Gateway", "Maya Desk", "Verified Visit"],
    liveSentence:
      "Maya answered inbound call in Hindi/English and confirmed Dr. Sen’s 11:30 AM OPD slot.",
    detailSteps: [
      {
        title: "Clinic Identity Gateway",
        note: "Dedicated QR, phone, WhatsApp & booking page",
      },
      {
        title: "Maya Access Desk",
        note: "Enquiries, booking, reschedule, callback & handoff",
      },
      {
        title: "Verified Care Visit",
        note: "Clinic, doctor, service & encounter confirmation",
      },
    ],
    icon: PhoneCall,
    dotColor: "#0F766E",
    badgeColor: "bg-teal-50 text-teal-800 border-teal-200",
    ringClass:
      "border-teal-400 shadow-[0_14px_38px_rgba(15,118,110,0.12)] ring-2 ring-teal-500/15",
  },
  {
    id: 2,
    num: "02",
    title: "Synthycon Clinic Cloud",
    subtitle: "Operations, clinical records & counter audit",
    chips: ["ClinicOS", "Doctor Desk", "Revenue Audit"],
    liveSentence:
      "Visit encounter logged in ClinicOS Workspace — ₹800 counter payment & attendance reconciled.",
    detailSteps: [
      {
        title: "ClinicOS Workspace",
        note: "Schedule, CRM, inbox, tasks, consent & timeline",
      },
      {
        title: "Doctor Workspace",
        note: "Consultation records, Rx docs & authorised chat",
      },
      {
        title: "Revenue Intelligence",
        note: "Access, conversion, attendance & reconciliation",
      },
    ],
    icon: Building2,
    dotColor: "#0284C7",
    badgeColor: "bg-sky-50 text-sky-800 border-sky-200",
    ringClass:
      "border-sky-400 shadow-[0_14px_38px_rgba(2,132,199,0.12)] ring-2 ring-sky-500/15",
  },
  {
    id: 3,
    num: "03",
    title: "SynthyCare Patient Companion",
    subtitle: "Patient-owned health vault & adherence loop",
    chips: ["CarePass", "CareCall AI", "CarePoints"],
    liveSentence:
      "CarePass unlocked on verified mobile — 8:00 PM dose voice reminder & CarePoints active.",
    detailSteps: [
      {
        title: "CarePass Invitation → Care Passport",
        note: "Zero-app health vault: visits, prescriptions & reports",
      },
      {
        title: "CareCall AI · Family Circle · DailyWell AI",
        note: "Voice pill alarms, elder-parent sharing & daily habits",
      },
      {
        title: "My Health Review → CarePoints",
        note: "Adherence curves & rewards for healthy follow-up",
      },
    ],
    icon: HeartPulse,
    dotColor: "#059669",
    badgeColor: "bg-emerald-50 text-emerald-800 border-emerald-200",
    ringClass:
      "border-emerald-400 shadow-[0_14px_38px_rgba(5,150,105,0.12)] ring-2 ring-emerald-500/15",
  },
  {
    id: 4,
    num: "04",
    title: "DoctorConnect",
    subtitle: "Scoped post-visit windows with clinical control",
    chips: ["Consult Window", "Priority Callback", "Control"],
    liveSentence:
      "Time-limited Care Window opened safely — doctor retains full Clinical Control.",
    detailSteps: [
      {
        title: "Consult Window",
        note: "Paid, scheduled digital consultation",
      },
      {
        title: "Priority Callback & Care Window",
        note: "Urgent human callback (non-emergency) & post-visit chat",
      },
      {
        title: "Clinical Control",
        note: "Doctor can close, redirect, block misuse or escalate",
      },
    ],
    icon: Stethoscope,
    dotColor: "#6366F1",
    badgeColor: "bg-indigo-50 text-indigo-800 border-indigo-200",
    ringClass:
      "border-indigo-400 shadow-[0_14px_38px_rgba(99,102,241,0.12)] ring-2 ring-indigo-500/15",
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

function PillarCard({
  pillar,
  isActive,
  onSelect,
}: {
  pillar: PillarConfig;
  isActive: boolean;
  onSelect: () => void;
}) {
  const Icon = pillar.icon;
  return (
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={onSelect}
      className={`w-full text-left rounded-2xl border bg-white p-4 sm:p-5 transition-all duration-300 cursor-pointer ${
        isActive
          ? `${pillar.ringClass} scale-[1.015]`
          : "border-gray-200/90 shadow-xs hover:border-gray-300"
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-2">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-xl border flex items-center justify-center ${pillar.badgeColor}`}
          >
            <Icon className="w-4 h-4" />
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-gray-400">
              {pillar.num}
            </div>
            <h3 className="text-sm font-semibold text-gray-950 leading-tight">
              {pillar.title}
            </h3>
          </div>
        </div>
        {isActive && (
          <span className="h-2 w-2 rounded-full bg-teal-500 animate-pulse shrink-0" />
        )}
      </div>

      <p className="text-[12px] text-gray-500 mb-3 leading-snug">{pillar.subtitle}</p>

      <div className="flex flex-wrap gap-1.5">
        {pillar.chips.map((chip) => (
          <span
            key={chip}
            className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-medium border ${
              isActive
                ? pillar.badgeColor
                : "bg-gray-50 text-gray-600 border-gray-200/70"
            }`}
          >
            {chip}
          </span>
        ))}
      </div>
    </button>
  );
}

export function CareContinuumSection() {
  const [activePillar, setActivePillar] = useState<PillarId>(1);
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);

  useEffect(() => {
    if (!isAutoPlaying) return;
    const timer = setInterval(() => {
      setActivePillar((prev) => (prev === 4 ? 1 : ((prev + 1) as PillarId)));
    }, 3600);
    return () => clearInterval(timer);
  }, [isAutoPlaying]);

  const current = PILLARS.find((p) => p.id === activePillar) ?? PILLARS[0];

  const handleSelect = (id: PillarId) => {
    setActivePillar(id);
    setIsAutoPlaying(false);
  };

  return (
    <section
      id="care-continuum"
      className="border-t border-gray-100 bg-white py-20 sm:py-24"
    >
      <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
        {/* Crisp Editorial Header */}
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-700 mb-3.5">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-600 animate-pulse" />
            Synthycon Care Continuum
          </div>
          <h2 className="text-3xl sm:text-[40px] font-semibold tracking-tight text-gray-950 leading-[1.14]">
            One connected loop from first call to continuous care.
          </h2>
          <p className="mt-3 text-[14px] sm:text-[15px] text-gray-500 leading-relaxed">
            Every enquiry, clinic encounter, patient companion pass, and doctor follow-up
            flows through one auditable trust fabric.
          </p>
        </div>

        {/* Bolna-Style Calm Light Canvas */}
        <div className="relative rounded-3xl border border-gray-200/85 bg-[#F7F8FA] p-5 sm:p-8 lg:p-10 overflow-hidden">
          {/* Subtle dot grid texture */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-45"
            style={{
              backgroundImage: "radial-gradient(#D1D5DB 1px, transparent 1px)",
              backgroundSize: "20px 20px",
            }}
          />

          <div className="relative z-10 space-y-6">
            {/* Top Bolna-Style Floating "Live" Bubble + Playback Control */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="hidden sm:block w-28" />

              <div className="relative w-full max-w-xl rounded-2xl border border-gray-200/90 bg-white px-4 py-3 shadow-[0_8px_24px_rgba(15,23,42,0.05)]">
                <div className="flex items-center justify-between gap-3 mb-1.5">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-gray-700">
                    <FileText className="w-3.5 h-3.5 text-teal-600" />
                    Step {current.num} · {current.title}
                  </span>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-0.5 text-[10.5px] font-semibold text-gray-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Live
                  </span>
                </div>
                <p className="text-[12.5px] sm:text-[13px] text-gray-600 leading-snug">
                  {current.liveSentence}
                </p>
                {/* Downward speech triangle like Bolna */}
                <div
                  aria-hidden="true"
                  className="hidden lg:block absolute -bottom-2 left-1/2 -translate-x-1/2 w-3.5 h-3.5 bg-white border-r border-b border-gray-200/90 rotate-45"
                />
              </div>

              <button
                type="button"
                onClick={() => setIsAutoPlaying((p) => !p)}
                className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 text-[11.5px] font-medium text-gray-700 shadow-2xs hover:bg-gray-50 cursor-pointer shrink-0"
              >
                {isAutoPlaying ? (
                  <>
                    <Pause className="w-3 h-3" /> Pause Flow
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" /> Play Flow
                  </>
                )}
              </button>
            </div>

            {/* DESKTOP BOLNA RADIAL CANVAS (4 clean cards orbiting Glowing Synthycon Core) */}
            <div className="hidden lg:block relative py-4">
              <div className="grid grid-cols-[1fr_240px_1fr] items-center gap-6 relative">
                {/* Animated Curved Bezier Conduits connecting Center Orb to 4 Nodes */}
                <svg
                  viewBox="0 0 1000 320"
                  fill="none"
                  className="pointer-events-none absolute inset-0 w-full h-full"
                  preserveAspectRatio="none"
                >
                  {/* Center (500, 160) -> Top-Left (240, 75) */}
                  <path
                    id="bolna-path-1"
                    d="M 500 160 C 400 160, 350 75, 250 75"
                    stroke={activePillar === 1 ? "#0F766E" : "#CBD5E1"}
                    strokeWidth={activePillar === 1 ? "2.4" : "1.5"}
                    className="transition-all duration-300"
                  />
                  {/* Center (500, 160) -> Bottom-Left (240, 245) */}
                  <path
                    id="bolna-path-2"
                    d="M 500 160 C 400 160, 350 245, 250 245"
                    stroke={activePillar === 2 ? "#0284C7" : "#CBD5E1"}
                    strokeWidth={activePillar === 2 ? "2.4" : "1.5"}
                    className="transition-all duration-300"
                  />
                  {/* Center (500, 160) -> Top-Right (750, 75) */}
                  <path
                    id="bolna-path-3"
                    d="M 500 160 C 600 160, 650 75, 750 75"
                    stroke={activePillar === 3 ? "#059669" : "#CBD5E1"}
                    strokeWidth={activePillar === 3 ? "2.4" : "1.5"}
                    className="transition-all duration-300"
                  />
                  {/* Center (500, 160) -> Bottom-Right (750, 245) */}
                  <path
                    id="bolna-path-4"
                    d="M 500 160 C 600 160, 650 245, 750 245"
                    stroke={activePillar === 4 ? "#6366F1" : "#CBD5E1"}
                    strokeWidth={activePillar === 4 ? "2.4" : "1.5"}
                    className="transition-all duration-300"
                  />

                  {/* Smooth glowing light particle traveling along active beam */}
                  <circle r="4.5" fill={current.dotColor}>
                    <animateMotion dur="1.6s" repeatCount="indefinite">
                      <mpath href={`#bolna-path-${activePillar}`} />
                    </animateMotion>
                  </circle>
                </svg>

                {/* Left Column: 01 Access + 02 Clinic Cloud */}
                <div className="space-y-6 relative z-10">
                  <PillarCard
                    pillar={PILLARS[0]}
                    isActive={activePillar === 1}
                    onSelect={() => handleSelect(1)}
                  />
                  <PillarCard
                    pillar={PILLARS[1]}
                    isActive={activePillar === 2}
                    onSelect={() => handleSelect(2)}
                  />
                </div>

                {/* Center Concentric Glowing Orb (Bolna Focal Hub) */}
                <div className="relative z-10 flex flex-col items-center justify-center">
                  <div className="relative flex items-center justify-center w-44 h-44">
                    <div className="absolute inset-0 rounded-full bg-teal-400/10 animate-ping [animation-duration:3.5s]" />
                    <div className="absolute inset-4 rounded-full bg-gradient-to-tr from-sky-500/15 via-teal-400/20 to-emerald-400/15 border border-teal-300/40" />
                    <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-[#071426] via-[#0F4C5C] to-[#0F766E] shadow-[0_14px_38px_rgba(15,118,110,0.35)] border-4 border-white flex flex-col items-center justify-center">
                      <Image
                        src="/brand/logos/synthycon-symbol-reverse.svg"
                        alt="Synthycon Core"
                        width={32}
                        height={32}
                        className="w-8 h-8"
                      />
                    </div>
                  </div>
                  <span className="mt-1 rounded-full bg-white border border-gray-200/90 px-3 py-0.5 text-[10.5px] font-semibold text-gray-800 shadow-2xs">
                    Trust Fabric Core
                  </span>
                </div>

                {/* Right Column: 03 Patient Companion + 04 DoctorConnect */}
                <div className="space-y-6 relative z-10">
                  <PillarCard
                    pillar={PILLARS[2]}
                    isActive={activePillar === 3}
                    onSelect={() => handleSelect(3)}
                  />
                  <PillarCard
                    pillar={PILLARS[3]}
                    isActive={activePillar === 4}
                    onSelect={() => handleSelect(4)}
                  />
                </div>
              </div>
            </div>

            {/* MOBILE & TABLET CLEAN VIEW (< lg) */}
            <div className="lg:hidden grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {PILLARS.map((p) => (
                <PillarCard
                  key={p.id}
                  pillar={p}
                  isActive={activePillar === p.id}
                  onSelect={() => handleSelect(p.id)}
                />
              ))}
            </div>

            {/* Focused Step Detail Strip (Progressive Disclosure for the Active Pillar) */}
            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 sm:p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 pb-2.5 border-b border-gray-100">
                <div className="text-xs font-semibold text-gray-900">
                  Inside {current.num} · {current.title}
                </div>
                <span className="text-[11px] text-gray-500">
                  Click any card above to inspect workflow stages
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {current.detailSteps.map((step, idx) => (
                  <div
                    key={step.title}
                    className="rounded-xl bg-gray-50/80 border border-gray-200/70 p-3 flex items-start gap-2.5"
                  >
                    <span className="w-5 h-5 rounded-full bg-gray-950 text-white text-[10px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold text-gray-950 flex items-center gap-1">
                        <span className="truncate">{step.title}</span>
                        {idx < current.detailSteps.length - 1 && (
                          <ArrowRight className="hidden md:inline w-3 h-3 text-gray-400 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-gray-600 mt-0.5 leading-snug">
                        {step.note}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Clean Footer Governance Spine: Synthycon Trust Fabric */}
            <div className="rounded-2xl bg-[#071426] text-white px-4 py-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px]">
              <span className="inline-flex items-center gap-1.5 font-semibold text-teal-300 uppercase tracking-wider mr-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Synthycon Trust Fabric:
              </span>
              {TRUST_CLAUSES.map((clause, i) => (
                <span key={clause} className="inline-flex items-center gap-2.5 text-slate-300">
                  <span>{clause}</span>
                  {i < TRUST_CLAUSES.length - 1 && (
                    <span className="text-slate-600">·</span>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
