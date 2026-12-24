"use client";

import React, { useMemo, useState } from "react";
import {
  Activity,
  BadgeCheck,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Droplets,
  HeartPulse,
  PhoneCall,
  Pill,
  Plus,
  Sparkles,
  UploadCloud,
} from "lucide-react";
import {
  formatInIst,
  type DoseItemV2,
  type PortalAppointment,
  type VitalReadingV2,
} from "./types";

type ScoreRange = "1D" | "1W" | "1M" | "All";

const RANGE_SCORES: Record<ScoreRange, number> = {
  "1D": 84,
  "1W": 82,
  "1M": 88,
  All: 86,
};

const BP_BAR_HEIGHTS = [54, 72, 61, 88, 66, 94, 76, 82, 59];

export function AsklepiosHome({
  patientName,
  primaryDoctor,
  clinicName,
  upcomingAppointments,
  doses,
  vitals,
  hydrationMl,
  onAddHydration,
  onToggleDose,
  onOpenUpload,
  onOpenScanRx,
  onOpenQuickVitals,
  onOpenVisits,
  onOpenRecords,
  onOpenMessages,
  onOpenAiDialer,
  onRescheduleAppt,
  onBookNewVisit,
}: {
  patientName: string;
  primaryDoctor: string;
  clinicName: string;
  upcomingAppointments: PortalAppointment[];
  doses: DoseItemV2[];
  vitals: VitalReadingV2;
  hydrationMl: number;
  onAddHydration: () => void;
  onToggleDose: (doseId: string, name: string) => void;
  onOpenUpload: () => void;
  onOpenScanRx: () => void;
  onOpenQuickVitals: () => void;
  onOpenVisits: () => void;
  onOpenRecords: () => void;
  onOpenMessages: () => void;
  onOpenAiDialer: () => void;
  onRescheduleAppt: (appt: PortalAppointment) => void;
  onBookNewVisit: () => void;
}) {
  const [scoreRange, setScoreRange] = useState<ScoreRange>("1W");

  const nextAppt = upcomingAppointments[0] || null;
  const takenCount = doses.filter((d) => d.taken).length;
  const totalDoses = doses.length;

  const liveScore = useMemo(() => {
    const base = RANGE_SCORES[scoreRange];
    const doseBoost = totalDoses > 0 ? Math.round((takenCount / totalDoses) * 10) : 4;
    return Math.min(99, base - 4 + doseBoost);
  }, [scoreRange, takenCount, totalDoses]);

  const hydrationFilled = Math.min(28, Math.round((hydrationMl / 2500) * 28));
  const medPct = totalDoses > 0 ? Math.round((takenCount / totalDoses) * 100) : 85;

  const firstName = patientName.split(/\s+/)[0] || "There";

  return (
    <div className="space-y-4">
      {/* Greeting + Quick Action Pills */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#1B63F6]">
            Today&apos;s Care Overview
          </p>
          <h1 className="text-[22px] font-extrabold tracking-tight text-[#0F172A] leading-tight">
            Hi, {firstName}
          </h1>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onOpenScanRx}
            className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-[12px] font-bold text-[#0F172A] shadow-xs hover:border-[#1B63F6]/50 cursor-pointer"
          >
            <Camera className="size-3.5 text-[#1B63F6]" />
            Scan Rx
          </button>
          <button
            type="button"
            onClick={onBookNewVisit}
            className="inline-flex items-center gap-1 rounded-full bg-[#1B63F6] px-3 py-1.5 text-[12px] font-bold text-white shadow-xs hover:bg-[#1552D1] cursor-pointer"
          >
            <Plus className="size-3.5" />
            Book
          </button>
        </div>
      </div>

      {/* Asklepios Care Score Hero Card */}
      <section className="rounded-[24px] bg-white border border-slate-200/80 p-4 shadow-[0_6px_22px_-12px_rgba(15,23,42,0.14)]">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-1.5">
              <HeartPulse className="size-4 text-[#1B63F6]" />
              <span className="text-[12px] font-bold text-slate-600">Asklepios Care Score</span>
            </div>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="text-[38px] font-black tracking-tight text-[#0F172A] leading-none">
                {liveScore}
              </span>
              <span className="rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                +4% steady
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-slate-500">
              Based on medicines taken, recent vitals &amp; visit follow-through
            </p>
          </div>

          <div className="flex rounded-full bg-[#F3F6FB] p-0.5 border border-slate-200/70">
            {(["1D", "1W", "1M", "All"] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setScoreRange(r)}
                className={`px-2 py-1 rounded-full text-[10.5px] font-bold transition cursor-pointer ${
                  scoreRange === r
                    ? "bg-white text-[#1B63F6] shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
        </div>

        {/* Step-Pulse ECG Line + 3 Pillars */}
        <div className="mt-3 grid grid-cols-12 gap-3 items-end">
          <div className="col-span-7 rounded-2xl bg-[#F7FAFF] border border-blue-100/80 p-2.5">
            <svg viewBox="0 0 220 62" className="w-full h-14 overflow-visible" aria-hidden="true">
              <defs>
                <linearGradient id="askPulseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1B63F6" stopOpacity="0.22" />
                  <stop offset="100%" stopColor="#1B63F6" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M0 44 L24 44 L36 32 L54 32 L66 18 L92 18 L106 38 L130 38 L142 14 L172 14 L186 24 L220 24 L220 62 L0 62 Z"
                fill="url(#askPulseGrad)"
              />
              <path
                d="M0 44 L24 44 L36 32 L54 32 L66 18 L92 18 L106 38 L130 38 L142 14 L172 14 L186 24 L220 24"
                fill="none"
                stroke="#1B63F6"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="172" cy="14" r="4" fill="#1B63F6" stroke="#FFFFFF" strokeWidth="2" />
            </svg>
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-400 px-1">
              <span>Mon</span>
              <span>Wed</span>
              <span>Fri</span>
              <span className="text-[#1B63F6]">Today</span>
            </div>
          </div>

          <div className="col-span-5 grid grid-cols-3 gap-1.5 text-center">
            {[
              { label: "Meds", pct: Math.max(20, medPct), color: "bg-[#1B63F6]" },
              { label: "Vitals", pct: 86, color: "bg-[#7C3AED]" },
              { label: "Visits", pct: nextAppt ? 92 : 68, color: "bg-emerald-500" },
            ].map((bar) => (
              <div
                key={bar.label}
                className="rounded-xl bg-[#F8FAFC] border border-slate-100 py-2 px-1 flex flex-col items-center gap-1.5"
              >
                <div className="w-2.5 h-10 rounded-full bg-slate-200/80 overflow-hidden flex items-end">
                  <div
                    className={`w-full rounded-full ${bar.color} transition-all`}
                    style={{ height: `${bar.pct}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-slate-600">{bar.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Next Visit Card (Verified Doctor + Plain-English Payment Clarity) */}
      <section className="rounded-[24px] bg-white border border-slate-200/80 p-4 shadow-[0_4px_16px_-10px_rgba(15,23,42,0.12)]">
        <div className="flex items-center justify-between mb-2.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#1B63F6]">
            <Calendar className="size-3.5" />
            Next Visit
          </span>
          <button
            type="button"
            onClick={onOpenVisits}
            className="text-[12px] font-bold text-slate-500 hover:text-[#1B63F6] inline-flex items-center gap-0.5 cursor-pointer"
          >
            All visits
            <ChevronRight className="size-3.5" />
          </button>
        </div>

        {nextAppt ? (
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/patient-v2/doctor-avatar.jpg"
                alt={nextAppt.provider}
                className="size-12 rounded-2xl object-cover border border-slate-200 shrink-0"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <h2 className="text-[15px] font-extrabold text-[#0F172A] truncate">
                    {nextAppt.provider}
                  </h2>
                  <BadgeCheck className="size-4 text-[#1B63F6] shrink-0" />
                </div>
                <p className="text-[12.5px] font-medium text-slate-600 truncate">
                  {nextAppt.service} · {nextAppt.location}
                </p>
                <p className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-bold text-[#0F172A]">
                  <Clock className="size-3.5 text-[#1B63F6]" />
                  {formatInIst(nextAppt.starts_at, true)}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#F3F6FB] px-3 py-2 text-[11.5px]">
              <span className="font-semibold text-slate-700">
                {nextAppt.payment?.status === "paid"
                  ? "Prepaid online · Verified receipt"
                  : "Pay at clinic · ₹0 due now"}
              </span>
              <span className="font-bold text-emerald-700 shrink-0">Free 24h change</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onRescheduleAppt(nextAppt)}
                className="rounded-xl border border-slate-200 bg-white py-2 text-[12.5px] font-bold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
              >
                Change time
              </button>
              <button
                type="button"
                onClick={onOpenMessages}
                className="rounded-xl bg-[#EFF5FF] py-2 text-[12.5px] font-bold text-[#1B63F6] hover:bg-blue-100/70 cursor-pointer"
              >
                Message clinic
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-[14px] font-bold text-[#0F172A]">No upcoming visits</p>
              <p className="text-[12px] text-slate-500 mt-0.5">
                Book an appointment with {primaryDoctor} at {clinicName}.
              </p>
            </div>
            <button
              type="button"
              onClick={onBookNewVisit}
              className="rounded-xl bg-[#1B63F6] text-white px-3.5 py-2 text-[12.5px] font-bold shrink-0 cursor-pointer"
            >
              Book Visit
            </button>
          </div>
        )}
      </section>

      {/* Action Task Card: Upload Report Before Visit */}
      <button
        type="button"
        onClick={onOpenUpload}
        className="w-full text-left rounded-[22px] bg-[#EFF5FF] border border-blue-200/80 p-3.5 flex items-center gap-3 hover:bg-blue-100/60 transition cursor-pointer"
      >
        <span className="size-10 rounded-2xl bg-[#1B63F6] text-white flex items-center justify-center shrink-0">
          <UploadCloud className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <span className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#1B63F6]">
            Action before your visit
          </span>
          <p className="text-[13.5px] font-extrabold text-[#0F172A] truncate">
            Upload your latest blood / lab report
          </p>
          <p className="text-[11.5px] text-slate-600 truncate">
            AI summarizes out-of-range values &amp; shares safely with your doctor
          </p>
        </div>
        <ChevronRight className="size-4 text-[#1B63F6] shrink-0" />
      </button>

      {/* Today's Medicines 1-Tap Check-in */}
      <section className="rounded-[24px] bg-white border border-slate-200/80 p-4 shadow-[0_4px_16px_-10px_rgba(15,23,42,0.1)] space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pill className="size-4 text-[#1B63F6]" />
            <h2 className="text-[14.5px] font-extrabold text-[#0F172A]">Today&apos;s Medicines</h2>
          </div>
          <span className="text-[11.5px] font-bold text-slate-500">
            {takenCount}/{totalDoses} taken
          </span>
        </div>

        {doses.length === 0 ? (
          <div className="rounded-2xl bg-[#F8FAFC] border border-dashed border-slate-200 p-3 text-center space-y-2">
            <p className="text-[12.5px] text-slate-600">
              No daily medicines added yet. Scan any paper prescription to auto-fill doses.
            </p>
            <button
              type="button"
              onClick={onOpenScanRx}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#1B63F6] px-3 py-1.5 text-[12px] font-bold text-white cursor-pointer"
            >
              <Camera className="size-3.5" />
              Scan Prescription
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {doses.slice(0, 4).map((dose) => (
              <div
                key={dose.id}
                className={`rounded-2xl border px-3 py-2.5 flex items-center justify-between gap-3 transition ${
                  dose.taken
                    ? "bg-emerald-50/70 border-emerald-200/80"
                    : "bg-[#F8FAFC] border-slate-200/70"
                }`}
              >
                <div className="min-w-0">
                  <p
                    className={`text-[13px] font-bold truncate ${
                      dose.taken ? "line-through text-slate-500" : "text-[#0F172A]"
                    }`}
                  >
                    {dose.name}
                  </p>
                  <p className="text-[11px] text-slate-500 truncate">{dose.timing}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleDose(dose.id, dose.name)}
                  className={`shrink-0 inline-flex items-center gap-1 rounded-full px-3 py-1.5 text-[11.5px] font-extrabold transition cursor-pointer ${
                    dose.taken
                      ? "bg-emerald-600 text-white"
                      : "bg-white border border-slate-200 text-[#0F172A] hover:border-[#1B63F6]"
                  }`}
                >
                  <Check className="size-3.5" />
                  {dose.taken ? "Taken" : "Mark taken"}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Asklepios Telemetry Bento Grid (Hydration Dot-Matrix + BP Equalizer) */}
      <section className="grid grid-cols-2 gap-3">
        {/* Hydration Dot-Matrix Card */}
        <div className="rounded-[24px] bg-white border border-slate-200/80 p-3.5 shadow-[0_4px_14px_-10px_rgba(15,23,42,0.1)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-slate-600">
              <Droplets className="size-3.5 text-[#1B63F6]" />
              Hydration
            </span>
            <button
              type="button"
              onClick={onAddHydration}
              className="rounded-full bg-[#EFF5FF] text-[#1B63F6] px-2 py-0.5 text-[10.5px] font-extrabold hover:bg-blue-100 cursor-pointer"
            >
              +250 ml
            </button>
          </div>
          <div className="my-2">
            <span className="text-[22px] font-black text-[#0F172A]">{hydrationMl.toLocaleString("en-IN")}</span>
            <span className="text-[11px] font-bold text-slate-400 ml-1">ml</span>
          </div>
          <div className="grid grid-cols-7 gap-1" aria-label="Hydration progress grid">
            {Array.from({ length: 28 }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 rounded-full ${
                  i < hydrationFilled ? "bg-[#1B63F6]" : "bg-slate-200/80"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Blood Pressure Violet Equalizer Card */}
        <div className="rounded-[24px] bg-white border border-slate-200/80 p-3.5 shadow-[0_4px_14px_-10px_rgba(15,23,42,0.1)] flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1 text-[11.5px] font-bold text-slate-600">
              <Activity className="size-3.5 text-[#7C3AED]" />
              BP &amp; Sugar
            </span>
            <button
              type="button"
              onClick={onOpenQuickVitals}
              className="rounded-full bg-violet-50 text-[#7C3AED] px-2 py-0.5 text-[10.5px] font-extrabold hover:bg-violet-100 cursor-pointer"
            >
              Log
            </button>
          </div>
          <div className="my-2">
            <span className="text-[20px] font-black text-[#0F172A]">{vitals.bp || "120/78"}</span>
            <p className="text-[11px] font-semibold text-slate-500">
              Sugar {vitals.sugar || "98"} mg/dL
            </p>
          </div>
          <div className="flex items-end justify-between gap-1 h-6 pt-1" aria-hidden="true">
            {BP_BAR_HEIGHTS.map((h, idx) => (
              <span
                key={idx}
                className={`w-1.5 rounded-full ${idx >= 7 ? "bg-[#7C3AED]" : "bg-[#7C3AED]/35"}`}
                style={{ height: `${Math.round((h / 100) * 24)}px` }}
              />
            ))}
          </div>
        </div>
      </section>

      {/* AI Morning Reminder Call Highlight */}
      <button
        type="button"
        onClick={onOpenAiDialer}
        className="w-full text-left rounded-[24px] bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] text-white p-4 flex items-center justify-between gap-3 shadow-md cursor-pointer"
      >
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold">
            <Sparkles className="size-3 text-sky-300" />
            AI Reminder Calls · EN / HI / BN
          </div>
          <p className="text-[14px] font-extrabold leading-snug">
            5 AM Wake-Up, Medicine &amp; Confirmation Call-Back
          </p>
          <p className="text-[11px] text-slate-300">
            ₹20 free trial credit included · ₹3.99/min only after credit ends
          </p>
        </div>
        <span className="size-10 rounded-full bg-[#1B63F6] flex items-center justify-center shrink-0 ring-2 ring-white/20">
          <PhoneCall className="size-4.5" />
        </span>
      </button>

      {/* Quick shortcut strip to Records */}
      <div className="flex items-center justify-between rounded-2xl bg-white border border-slate-200/80 px-3.5 py-2.5">
        <span className="text-[12px] font-semibold text-slate-600">
          Looking for lab PDFs, old prescriptions, or vaccine certificates?
        </span>
        <button
          type="button"
          onClick={onOpenRecords}
          className="text-[12px] font-extrabold text-[#1B63F6] shrink-0 ml-2 cursor-pointer"
        >
          Open Records
        </button>
      </div>
    </div>
  );
}
