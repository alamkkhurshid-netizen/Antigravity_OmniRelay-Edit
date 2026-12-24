"use client";

import React, { useState } from "react";
import {
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Droplets,
  PhoneCall,
  Pill,
  Stethoscope,
  Wind,
} from "lucide-react";
import {
  formatInIst,
  type DoseItemV2,
  type PortalAppointment,
  type PortalVaultDocument,
} from "@/components/patient-v2/types";
import {
  NixtioCompanionPrompt,
  type CompanionPromptItem,
} from "./NixtioCompanionPrompt";

export function NixtioHome({
  patientName,
  upcomingAppointments,
  documents,
  doses,
  hydrationMl,
  careCoins,
  checkedInToday,
  onTriggerPromptAction,
  onNotifyBanner,
  onAddHydration,
  onDailyCheckin,
  onOpenAiDialer,
  onOpenVisits,
  onOpenRecords,
  onOpenScanRx,
  onOpenHealth,
  onToggleDose,
  onRescheduleAppt,
  onBookNewVisit,
}: {
  patientName: string;
  upcomingAppointments: PortalAppointment[];
  documents: PortalVaultDocument[];
  doses: DoseItemV2[];
  hydrationMl: number;
  careCoins: number;
  checkedInToday: boolean;
  onTriggerPromptAction: (item: CompanionPromptItem) => void;
  onNotifyBanner: (msg: string) => void;
  onAddHydration: () => void;
  onDailyCheckin: () => void;
  onOpenAiDialer: () => void;
  onOpenVisits: () => void;
  onOpenRecords: () => void;
  onOpenScanRx: () => void;
  onOpenHealth: () => void;
  onToggleDose: (id: string, name: string) => void;
  onRescheduleAppt: (appt: PortalAppointment) => void;
  onBookNewVisit: () => void;
}) {
  const [nowMs] = useState(() => Date.now());
  const [companionBouncing, setCompanionBouncing] = useState(false);

  const firstName = patientName.split(/\s+/)[0] || "There";
  const nextAppt = upcomingAppointments[0] || null;

  let optimal = 0;
  let borderline = 0;
  let outOfRange = 0;
  let totalParams = 0;

  for (const doc of documents) {
    const params = doc.parsed_summary?.lab?.parameters || [];
    for (const p of params) {
      totalParams++;
      if (p.status === "normal") optimal++;
      else if (p.status === "borderline") borderline++;
      else outOfRange++;
    }
  }

  const showSampleStats = totalParams === 0;
  const optCount = showSampleStats ? 36 : optimal;
  const borCount = showSampleStats ? 9 : borderline;
  const outCount = showSampleStats ? 7 : outOfRange;
  const totalCount = showSampleStats ? 52 : totalParams;

  const daysUntil = nextAppt
    ? Math.max(
        0,
        Math.ceil((new Date(nextAppt.starts_at).getTime() - nowMs) / (1000 * 60 * 60 * 24))
      )
    : 0;

  const nextDose = doses.find((d) => !d.taken) || doses[0] || null;

  function handleMascotTap() {
    setCompanionBouncing(true);
    window.setTimeout(() => setCompanionBouncing(false), 650);
    onOpenAiDialer();
  }

  return (
    <div className="flex flex-col">
      <style jsx>{`
        @keyframes nixtioFloat {
          0%,
          100% {
            transform: translateY(0px) rotate(0deg);
          }
          50% {
            transform: translateY(-9px) rotate(-1.5deg);
          }
        }
        @keyframes nixtioPulseRing {
          0% {
            transform: scale(0.84);
            opacity: 0.55;
          }
          70% {
            transform: scale(1.16);
            opacity: 0;
          }
          100% {
            transform: scale(1.18);
            opacity: 0;
          }
        }
        .companion-float {
          animation: nixtioFloat 3.6s ease-in-out infinite;
        }
        .companion-ring {
          animation: nixtioPulseRing 2.6s cubic-bezier(0.2, 0.7, 0.3, 1) infinite;
        }
      `}</style>

      {/* Editorial Hero Sky with Animated 3D AI Health Companion */}
      <section className="relative h-[206px] flex items-end pb-6">
        <div className="relative z-10 max-w-[192px] text-white space-y-2">
          <h1 className="text-[33px] font-bold tracking-[-0.03em] leading-[1.06]">
            Hello,
            <br />
            {firstName}!
          </h1>
          <p className="text-[13.5px] font-medium leading-snug text-white/85">
            Your animated AI Coach is live &amp; clinic pass synced
          </p>
        </div>

        {/* Animated 3D Blender-style AI Companion with Sonic Pulse Rings */}
        <button
          type="button"
          onClick={handleMascotTap}
          aria-label="Tap Animated 3D AI Voice Coach"
          className={`absolute -right-4 -bottom-6 z-[4] size-[224px] cursor-pointer focus:outline-none transition-transform duration-300 ${
            companionBouncing ? "scale-110 -translate-y-2" : "hover:scale-[1.03]"
          }`}
        >
          <span
            aria-hidden="true"
            className="companion-ring pointer-events-none absolute inset-7 rounded-full border-2 border-cyan-200/60"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/patient-v3/ai-companion-3d.webp"
            alt="Synthycon Animated 3D AI Companion"
            className="companion-float relative z-10 size-full object-contain drop-shadow-[0_22px_28px_rgba(32,24,110,0.34)]"
          />
        </button>
      </section>

      {/* Single 1-Message-at-a-Time Speech Bubble from the Animated AI Character */}
      <NixtioCompanionPrompt
        mode="hero"
        patientName={patientName}
        onTriggerAction={onTriggerPromptAction}
        onNotifyStatusChange={onNotifyBanner}
      />

      {/* Primary Two-Card Foreground Stack */}
      <div className="relative z-10 space-y-3.5 pb-4">
        {/* Card 1: Next Appointment */}
        <section className="rounded-[28px] bg-white/97 p-5 shadow-[0_22px_44px_-18px_rgba(34,30,120,0.28)] ring-1 ring-white">
          {nextAppt ? (
            <>
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F1F4F9] px-3 py-1.5 text-[12px] font-semibold text-slate-700">
                  <Clock className="size-3.5 text-[#4442C9]" />
                  {daysUntil === 0 ? "Today" : `In ${daysUntil} day${daysUntil > 1 ? "s" : ""}`} ·{" "}
                  {nextAppt.payment?.status === "paid" ? "Prepaid" : "₹0 due now"}
                </span>
                <button
                  type="button"
                  onClick={() => onRescheduleAppt(nextAppt)}
                  className="text-[12px] font-bold text-[#4442C9] hover:underline cursor-pointer"
                >
                  Change time
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="min-w-0">
                  <h2 className="text-[19px] font-extrabold tracking-tight text-[#0F172A] truncate">
                    {nextAppt.provider}
                  </h2>
                  <p className="text-[13px] font-medium text-slate-500 truncate">
                    {nextAppt.service} · {nextAppt.location}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onOpenVisits}
                  aria-label="Open Visits & Directions"
                  className="relative size-14 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <svg viewBox="0 0 60 60" className="absolute inset-0 opacity-70" aria-hidden="true">
                    <path d="M-5 15 L65 42 M18 -5 L38 65 M-5 48 L65 20" stroke="#CBD5E1" strokeWidth="4" fill="none" />
                  </svg>
                  <span className="relative z-10 size-8 rounded-full bg-[#3B49E6] text-white flex items-center justify-center shadow-md">
                    <Stethoscope className="size-4" />
                  </span>
                </button>
              </div>

              <div className="pt-3.5 flex items-center justify-between text-[13px] font-bold text-slate-800">
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="size-3.5 text-slate-400" />
                  {formatInIst(nextAppt.starts_at, false)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-3.5 text-slate-400" />
                  {new Intl.DateTimeFormat("en-IN", {
                    hour: "numeric",
                    minute: "2-digit",
                    timeZone: "Asia/Kolkata",
                  }).format(new Date(nextAppt.starts_at))}
                </span>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-extrabold text-[#0F172A]">No Upcoming Visits</h2>
                <p className="text-[12.5px] text-slate-500 mt-0.5">
                  Book an instant OPD or vaccine slot with ₹0 online.
                </p>
              </div>
              <button
                type="button"
                onClick={onBookNewVisit}
                className="rounded-2xl bg-[#4442C9] text-white px-4 py-2.5 text-[12.5px] font-bold shrink-0 cursor-pointer"
              >
                Book Visit
              </button>
            </div>
          )}
        </section>

        {/* Card 2: Blood Report & AI Lab Summary */}
        <section className="rounded-[28px] bg-white/97 p-5 shadow-[0_20px_40px_-18px_rgba(34,30,120,0.2)] ring-1 ring-white">
          <div className="flex items-center justify-between mb-3.5">
            <h2 className="text-[15px] font-bold text-[#0F172A]">Blood Report · AI Lab Read</h2>
            <button
              type="button"
              onClick={onOpenRecords}
              className="inline-flex items-center gap-0.5 text-[12.5px] font-bold text-[#4442C9] hover:underline cursor-pointer"
            >
              View all {totalCount}
              <ChevronRight className="size-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-3.5">
            <div>
              <span className="text-[24px] font-extrabold tracking-tight text-[#0F172A]">
                {optCount}
              </span>
              <span className="text-[11.5px] font-semibold text-slate-500 ml-1">optimal</span>
            </div>
            <div>
              <span className="text-[24px] font-extrabold tracking-tight text-[#0F172A]">
                {borCount}
              </span>
              <span className="text-[11.5px] font-semibold text-slate-500 ml-1">borderline</span>
            </div>
            <div>
              <span className="text-[24px] font-extrabold tracking-tight text-[#0F172A]">
                {outCount}
              </span>
              <span className="text-[11.5px] font-semibold text-slate-500 ml-1">out of range</span>
            </div>
          </div>

          <div className="flex gap-1 h-2">
            <div className="bg-emerald-400 rounded-full" style={{ flex: Math.max(1, optCount) }} />
            <div className="bg-amber-400 rounded-full" style={{ flex: Math.max(1, borCount) }} />
            <div className="bg-rose-400 rounded-full" style={{ flex: Math.max(1, outCount) }} />
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2 text-[12px]">
            {nextDose ? (
              <button
                type="button"
                onClick={() => onToggleDose(nextDose.id, nextDose.name)}
                className="inline-flex items-center gap-1.5 font-bold text-slate-700 hover:text-[#4442C9] truncate cursor-pointer"
              >
                <span
                  className={`size-5 rounded-full flex items-center justify-center shrink-0 ${
                    nextDose.taken ? "bg-emerald-500 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  <Check className="size-3" />
                </span>
                <span className="truncate">{nextDose.name}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenScanRx}
                className="inline-flex items-center gap-1.5 font-bold text-slate-700 hover:text-[#4442C9] cursor-pointer"
              >
                <Camera className="size-3.5 text-[#4442C9]" />
                Scan Prescription
              </button>
            )}

            <button
              type="button"
              onClick={onOpenAiDialer}
              className="inline-flex items-center gap-1 font-extrabold text-[#4442C9] shrink-0 cursor-pointer"
            >
              <PhoneCall className="size-3.5" />
              AI Call · ₹20
            </button>
          </div>
        </section>

        {/* Below-the-Fold Classic Daily Care Stack */}
        {doses.length > 0 && (
          <section className="rounded-[24px] bg-white p-4 shadow-sm border border-slate-200/75 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Pill className="size-4 text-[#4442C9]" />
                <h3 className="text-[14px] font-extrabold text-[#0F172A]">Today&apos;s Medicines</h3>
              </div>
              <button
                type="button"
                onClick={onOpenScanRx}
                className="text-[11.5px] font-bold text-[#4442C9] hover:underline cursor-pointer"
              >
                + Scan Rx
              </button>
            </div>
            <div className="space-y-2">
              {doses.slice(0, 4).map((d) => (
                <div
                  key={d.id}
                  className="rounded-2xl bg-[#F4F6FB] px-3 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p
                      className={`text-[13px] font-bold truncate ${
                        d.taken ? "line-through text-slate-400" : "text-[#0F172A]"
                      }`}
                    >
                      {d.name}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{d.timing}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleDose(d.id, d.name)}
                    className={`rounded-full px-3 py-1.5 text-[11px] font-extrabold shrink-0 cursor-pointer ${
                      d.taken
                        ? "bg-emerald-600 text-white"
                        : "bg-white border border-slate-200 text-[#0F172A]"
                    }`}
                  >
                    {d.taken ? "Taken" : "Mark taken"}
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Daily Wellness Check-in, Hydration & AQI Strip (from Classic Care Pass) */}
        <section className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onAddHydration}
            className="rounded-[22px] bg-white border border-slate-200/75 p-3.5 text-left space-y-1 hover:border-[#4442C9]/40 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <Droplets className="size-4 text-[#4442C9]" />
              <span className="text-[10.5px] font-extrabold text-[#4442C9]">+250 ml</span>
            </div>
            <p className="text-[18px] font-black text-[#0F172A]">{hydrationMl.toLocaleString("en-IN")} ml</p>
            <p className="text-[11px] text-slate-500">Tap to log water</p>
          </button>

          <button
            type="button"
            onClick={checkedInToday ? onOpenHealth : onDailyCheckin}
            className="rounded-[22px] bg-white border border-slate-200/75 p-3.5 text-left space-y-1 hover:border-amber-300 cursor-pointer"
          >
            <div className="flex items-center justify-between">
              <Coins className="size-4 text-amber-500" />
              <span className="text-[10.5px] font-extrabold text-amber-700">
                {checkedInToday ? "Claimed ✓" : "+10 Coins"}
              </span>
            </div>
            <p className="text-[18px] font-black text-[#0F172A]">{careCoins} Coins</p>
            <p className="text-[11px] text-slate-500">
              {checkedInToday ? "Open Care Hub rewards" : "Daily check-in"}
            </p>
          </button>
        </section>

        <button
          type="button"
          onClick={onOpenHealth}
          className="w-full rounded-2xl bg-white border border-slate-200/75 px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:border-[#4442C9]/40"
        >
          <span className="inline-flex items-center gap-2 text-[12px] font-semibold text-slate-600 truncate">
            <Wind className="size-4 text-teal-600 shrink-0" />
            All Care Hub tools: MedGemma AI, Clinics, Habits &amp; Store
          </span>
          <ChevronRight className="size-4 text-slate-400 shrink-0" />
        </button>
      </div>
    </div>
  );
}
