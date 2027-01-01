"use client";

import React, { useState } from "react";
import {
  BadgeCheck,
  Building2,
  Calendar,
  Camera,
  Check,
  ChevronRight,
  Clock,
  Coins,
  Droplets,
  HeartPulse,
  Loader2,
  Lock,
  MapPin,
  PhoneCall,
  Pill,
  Stethoscope,
  Wind,
} from "lucide-react";
import { MedicalIcon } from "@/components/icons/medical";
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

export interface VitalLogEntryV3 {
  id: string;
  bp: string | null;
  sugar: string | null;
  weight: string | null;
  dateLabel: string;
}

export function NixtioHome({
  patientName,
  clinicName,
  isDemo = false,
  isPreVisitLocked = false,
  upcomingAppointments,
  documents,
  doses,
  vitalHistory,
  hydrationMl,
  careCoins,
  checkedInToday,
  onTriggerPromptAction,
  onNotifyBanner,
  onAddHydration,
  onDailyCheckin,
  onLogQuickVital,
  onShareVitalsToDoctor,
  onOpenAiDialer,
  onOpenDoctor,
  onOpenClinic,
  onOpenVisits,
  onOpenRecords,
  onOpenScanRx,
  onOpenHealth,
  onToggleDose,
  onRescheduleAppt,
  onCancelAppt,
  onBookNewVisit,
}: {
  patientName: string;
  clinicName: string;
  isDemo?: boolean;
  isPreVisitLocked?: boolean;
  upcomingAppointments: PortalAppointment[];
  documents: PortalVaultDocument[];
  doses: DoseItemV2[];
  vitalHistory: VitalLogEntryV3[];
  hydrationMl: number;
  careCoins: number;
  checkedInToday: boolean;
  onTriggerPromptAction: (item: CompanionPromptItem) => void;
  onNotifyBanner: (msg: string) => void;
  onAddHydration: () => void;
  onDailyCheckin: () => void;
  onLogQuickVital: (payload: { bp: string; sugar: string; weight: string }) => Promise<string | null>;
  onShareVitalsToDoctor: (summary: string) => void;
  onOpenAiDialer: () => void;
  onOpenDoctor: (doctorName: string) => void;
  onOpenClinic: (clinicSlugOrName?: string) => void;
  onOpenVisits: () => void;
  onOpenRecords: () => void;
  onOpenScanRx: () => void;
  onOpenHealth: () => void;
  onToggleDose: (id: string, name: string) => void;
  onRescheduleAppt: (appt: PortalAppointment) => void;
  onCancelAppt?: (appt: PortalAppointment) => void;
  onBookNewVisit: () => void;
}) {
  const [nowMs] = useState(() => Date.now());
  const [companionBouncing, setCompanionBouncing] = useState(false);

  // Inline Quick Vitals Logbook state
  const [bpInput, setBpInput] = useState("");
  const [sugarInput, setSugarInput] = useState("");
  const [kgInput, setKgInput] = useState("");
  const [loggingVital, setLoggingVital] = useState(false);
  const [vitalError, setVitalError] = useState("");

  const firstName = patientName.split(/\s+/)[0] || "There";
  const nextAppt = upcomingAppointments[0] || null;

  let optimal = 0;
  let borderline = 0;
  let outOfRange = 0;
  let totalParams = 0;
  const flaggedMarkers: Array<{ name: string; display: string; status: string }> = [];

  for (const doc of documents) {
    const params = doc.parsed_summary?.lab?.parameters || [];
    for (const p of params) {
      totalParams++;
      if (p.status === "normal") {
        optimal++;
      } else if (p.status === "low" || p.status === "high") {
        borderline++;
        if (flaggedMarkers.length < 3) {
          flaggedMarkers.push({
            name: p.name,
            display: p.value_display || String(p.value_numeric ?? ""),
            status: p.status,
          });
        }
      } else {
        outOfRange++;
        if (flaggedMarkers.length < 3) {
          flaggedMarkers.push({
            name: p.name,
            display: p.value_display || String(p.value_numeric ?? ""),
            status: p.status || "critical",
          });
        }
      }
    }
  }

  const showSampleStats = Boolean(isDemo) && totalParams === 0;
  const optCount = showSampleStats ? 36 : optimal;
  const borCount = showSampleStats ? 9 : borderline;
  const outCount = showSampleStats ? 7 : outOfRange;
  const totalCount = showSampleStats ? 52 : (totalParams > 0 ? totalParams : documents.length);

  const latestLabDoc = documents.find((d) => d.parsed_summary?.lab) || documents[0] || null;
  const latestLab = latestLabDoc?.parsed_summary?.lab || null;
  const organLabels: Record<string, string> = {
    kidney: "Kidney Health",
    diabetes: "Sugar & Energy",
    lipids: "Heart & Lipids",
    blood: "Blood Counts",
    liver: "Liver Health",
    thyroid: "Thyroid",
  };
  const organScorecards: Array<{ system_group: string; label: string; status: "steady" | "slight" | "discuss" }> = (() => {
    if (latestLab?.organ_scorecards && latestLab.organ_scorecards.length > 0) {
      return latestLab.organ_scorecards.slice(0, 6);
    }
    if (latestLab?.parameters && latestLab.parameters.length > 0) {
      const grouped = new Map<string, { abnormal: number; critical: number }>();
      for (const p of latestLab.parameters) {
        const g = String(p.system_group || "other");
        if (!organLabels[g]) continue;
        const cur = grouped.get(g) || { abnormal: 0, critical: 0 };
        if (p.status !== "normal") cur.abnormal++;
        if (p.status === "critical") cur.critical++;
        grouped.set(g, cur);
      }
      return Array.from(grouped.entries()).slice(0, 6).map(([g, counts]) => ({
        system_group: g,
        label: organLabels[g],
        status: counts.critical > 0 ? "discuss" : counts.abnormal > 0 ? "slight" : "steady",
      }));
    }
    if (showSampleStats) {
      return [
        { system_group: "kidney", label: "Kidney Health", status: "discuss" },
        { system_group: "diabetes", label: "Sugar & Energy", status: "slight" },
        { system_group: "lipids", label: "Heart & Lipids", status: "slight" },
        { system_group: "blood", label: "Blood Counts", status: "slight" },
        { system_group: "liver", label: "Liver Health", status: "steady" },
        { system_group: "thyroid", label: "Thyroid", status: "steady" },
      ];
    }
    return [];
  })();
  const lifestyleTips = (
    latestLab?.lifestyle_recommendations?.length
      ? latestLab.lifestyle_recommendations
      : latestLab?.patient_takeaways || []
  ).slice(0, 3);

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
    if (isPreVisitLocked) {
      onNotifyBanner("AI Voice Coach & Care Hub unlock automatically after your clinic visit.");
      return;
    }
    onOpenAiDialer();
  }

  async function handleSubmitQuickVital(e: React.FormEvent) {
    e.preventDefault();
    setVitalError("");
    setLoggingVital(true);
    try {
      const err = await onLogQuickVital({
        bp: bpInput,
        sugar: sugarInput,
        weight: kgInput,
      });
      if (err) {
        setVitalError(err);
      } else {
        setBpInput("");
        setSugarInput("");
        setKgInput("");
      }
    } finally {
      setLoggingVital(false);
    }
  }

  const latestLogSummary = vitalHistory[0]
    ? [
        vitalHistory[0].bp ? `BP ${vitalHistory[0].bp}` : null,
        vitalHistory[0].sugar ? `Sugar ${vitalHistory[0].sugar} mg/dL` : null,
        vitalHistory[0].weight ? `${vitalHistory[0].weight} kg` : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : "";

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
      <section className="relative h-[196px] flex items-end pb-5">
        <div className="relative z-10 max-w-[192px] text-white space-y-1.5">
          <h1 className="text-[32px] font-bold tracking-[-0.03em] leading-[1.06]">
            Hello,
            <br />
            {firstName}!
          </h1>
          <p className="text-[13px] font-medium leading-snug text-white/85">
            {isPreVisitLocked
              ? `Your ${clinicName} booking pass is active`
              : `Your animated AI Coach & ${clinicName} pass are live`}
          </p>
        </div>

        {/* Animated 3D Blender-style AI Companion with Sonic Pulse Rings */}
        <button
          type="button"
          onClick={handleMascotTap}
          aria-label="Tap Animated 3D AI Voice Coach"
          className={`absolute -right-4 -bottom-6 z-[4] size-[218px] cursor-pointer focus:outline-none transition-transform duration-300 ${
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

      {/* Single 1-Message-at-a-Time Speech Bubble from the Animated AI Character (post-visit only) */}
      {!isPreVisitLocked && (
        <NixtioCompanionPrompt
          mode="hero"
          patientName={patientName}
          onTriggerAction={onTriggerPromptAction}
          onNotifyStatusChange={onNotifyBanner}
        />
      )}

      {/* Primary Two-Card Foreground Stack + Inline Quick Vitals Logbook */}
      <div className="relative z-10 space-y-3.5 pb-4">
        {/* Card 1: Next Appointment (Clickable Doctor Name + Clear Clinic Name) */}
        <section className="rounded-[28px] bg-white/97 p-5 shadow-[0_22px_44px_-18px_rgba(34,30,120,0.28)] ring-1 ring-white">
          {nextAppt ? (() => {
            const feePaise = Number(nextAppt.payment?.amount_paise ?? nextAppt.price_paise ?? 0);
            const feeRs = feePaise > 0 ? Math.round(feePaise / 100) : 0;
            const isPaid = nextAppt.payment?.status === "paid" || nextAppt.payment_status === "paid";
            const isPayPending = nextAppt.status === "payment_pending" || nextAppt.payment_status === "pending";
            const paymentBadge = isPaid
              ? `Paid Online${feeRs > 0 ? ` · ₹${feeRs}` : ""}`
              : isPayPending
                ? `Payment Pending${feeRs > 0 ? ` · ₹${feeRs}` : ""}`
                : `${feeRs > 0 ? `₹${feeRs} · ` : ""}Pay at Clinic`;
            const refCode = nextAppt.booking_reference || `OMNI-${String(nextAppt.id).replace(/-/g, "").slice(0, 8).toUpperCase()}`;
            return (
            <>
              <div className="flex items-center justify-between gap-2 mb-3.5">
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-bold ${
                  isPaid
                    ? "bg-emerald-50 text-emerald-700"
                    : isPayPending
                      ? "bg-amber-50 text-amber-800"
                      : "bg-[#EEF0FF] text-[#4442C9]"
                }`}>
                  <Clock className="size-3.5" />
                  {daysUntil === 0 ? "Today" : `In ${daysUntil} day${daysUntil > 1 ? "s" : ""}`} · {paymentBadge}
                </span>
                <span className="text-[11px] font-mono font-bold text-slate-400">
                  {refCode}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="min-w-0 space-y-1">
                  <button
                    type="button"
                    onClick={() => onOpenDoctor(nextAppt.provider)}
                    className="group flex items-center gap-1.5 text-left cursor-pointer max-w-full"
                  >
                    <span className="text-[19px] font-extrabold tracking-tight text-[#0F172A] group-hover:text-[#4442C9] group-hover:underline truncate">
                      {nextAppt.provider}
                    </span>
                    <BadgeCheck className="size-4 text-[#4442C9] shrink-0" />
                    <ChevronRight className="size-4 text-slate-400 group-hover:text-[#4442C9] shrink-0" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenClinic(nextAppt.slug || clinicName)}
                    className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[#4442C9] hover:underline text-left cursor-pointer max-w-full"
                  >
                    <Building2 className="size-3.5 shrink-0" />
                    <span className="truncate">
                      {clinicName} · {nextAppt.location}
                    </span>
                  </button>
                  <p className="text-[12px] font-medium text-slate-500 truncate">
                    {nextAppt.patient_name ? `For: ${nextAppt.patient_name} · ` : ""}
                    {nextAppt.service}{nextAppt.token_number ? ` · Token #${nextAppt.token_number}` : ""}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => (isPreVisitLocked ? onRescheduleAppt(nextAppt) : onOpenVisits())}
                  aria-label={isPreVisitLocked ? "Reschedule Visit" : "Open Visits & Directions"}
                  className="relative size-14 rounded-2xl bg-gradient-to-br from-slate-100 to-slate-200 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <svg viewBox="0 0 60 60" className="absolute inset-0 opacity-70" aria-hidden="true">
                    <path d="M-5 15 L65 42 M18 -5 L38 65 M-5 48 L65 20" stroke="#CBD5E1" strokeWidth="4" fill="none" />
                  </svg>
                  <span className="relative z-10 size-8 rounded-full bg-[#4442C9] text-white flex items-center justify-center shadow-md">
                    <MedicalIcon name="stethoscope" size={16} />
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

              <div className="mt-3.5 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
                {isPayPending && nextAppt.booking_reference && (
                  <a
                    href={`/booking/pay/${encodeURIComponent(nextAppt.booking_reference)}`}
                    className="rounded-xl bg-[#4442C9] text-white px-3 py-1.5 text-[12px] font-bold inline-flex items-center gap-1 hover:bg-[#3735B0]"
                  >
                    Pay Online Now{feeRs > 0 ? ` · ₹${feeRs}` : ""}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => onRescheduleAppt(nextAppt)}
                  className="rounded-xl bg-[#EEF0FF] text-[#4442C9] px-3 py-1.5 text-[12px] font-bold hover:bg-[#E0E4FF] cursor-pointer"
                >
                  Reschedule
                </button>
                {onCancelAppt && (
                  <button
                    type="button"
                    onClick={() => onCancelAppt(nextAppt)}
                    className="rounded-xl bg-rose-50 text-rose-700 px-3 py-1.5 text-[12px] font-bold hover:bg-rose-100 cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                {nextAppt.google_maps_url && (
                  <a
                    href={nextAppt.google_maps_url}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl bg-slate-100 text-slate-700 px-3 py-1.5 text-[12px] font-bold inline-flex items-center gap-1 hover:bg-slate-200 ml-auto"
                  >
                    <MapPin className="size-3.5" />
                    Directions
                  </a>
                )}
              </div>
              {isPaid && (
                <p className="mt-2.5 text-[11px] font-medium text-emerald-700 bg-emerald-50/70 rounded-xl px-3 py-1.5">
                  Prepaid online · Free cancellation &amp; automatic refund up to 4 hours before your slot.
                </p>
              )}
              {upcomingAppointments.length > 1 && (
                <div className="mt-3.5 pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Other Upcoming Bookings on This Number ({upcomingAppointments.length - 1})
                  </p>
                  {upcomingAppointments.slice(1).map((extraAppt) => {
                    const extraFeePaise = Number(extraAppt.payment?.amount_paise ?? extraAppt.price_paise ?? 0);
                    const extraFeeRs = extraFeePaise > 0 ? Math.round(extraFeePaise / 100) : 0;
                    return (
                      <div key={extraAppt.id} className="rounded-2xl border border-slate-100 bg-slate-50/80 p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[13px] font-extrabold text-[#0F172A] truncate">
                            {extraAppt.provider}
                            {extraAppt.patient_name ? (
                              <span className="ml-1.5 text-[11px] font-semibold text-[#4442C9]">
                                ({extraAppt.patient_name})
                              </span>
                            ) : null}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500 truncate">
                            {formatInIst(extraAppt.starts_at, true)} · {extraAppt.location}
                            {extraFeeRs > 0 ? ` · ₹${extraFeeRs}` : ""}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onRescheduleAppt(extraAppt)}
                            className="rounded-lg bg-[#EEF0FF] text-[#4442C9] px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                          >
                            Reschedule
                          </button>
                          {onCancelAppt && (
                            <button
                              type="button"
                              onClick={() => onCancelAppt(extraAppt)}
                              className="rounded-lg bg-rose-50 text-rose-700 px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
            );
          })() : (
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-[17px] font-extrabold text-[#0F172A]">No Upcoming Visits</h2>
                <p className="text-[12.5px] text-slate-500 mt-0.5">
                  Book an OPD or vaccine slot at <b className="text-[#0F172A]">{clinicName}</b>.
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

        {/* Pre-Visit Lock Notice OR Full Post-Visit Care Pass Home Tools */}
        {isPreVisitLocked ? (
          <section className="rounded-[28px] bg-white/97 p-5 shadow-[0_20px_40px_-18px_rgba(34,30,120,0.2)] ring-1 ring-white text-center space-y-2.5">
            <div className="size-11 rounded-2xl bg-[#EEF0FF] text-[#4442C9] flex items-center justify-center mx-auto">
              <Lock className="size-5" />
            </div>
            <h2 className="text-[15.5px] font-extrabold text-[#0F172A]">
              Other Features Unlock Post Visit
            </h2>
            <p className="text-[12.5px] leading-relaxed text-slate-600">
              Right now you can view your booking, pay online (if enabled), reschedule, or cancel. Digital Prescriptions, Lab AI Read, Quick Vitals, AI Medicine Calls &amp; Doctor Chat will unlock automatically after your clinic visit.
            </p>
          </section>
        ) : (
        <>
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

          {!isDemo && documents.length > 0 && (
            <div
              className={`mb-3 rounded-2xl border px-3 py-2 text-[11.5px] flex items-start gap-2 ${
                documents[0].reviewed_at || documents[0].doctor_remark
                  ? "border-emerald-200 bg-emerald-50/80 text-emerald-900"
                  : "border-amber-200 bg-amber-50/80 text-amber-900"
              }`}
            >
              <span>{documents[0].reviewed_at || documents[0].doctor_remark ? "✅" : "⏳"}</span>
              <div className="min-w-0">
                <p className="font-bold truncate">
                  {documents[0].reviewed_at || documents[0].doctor_remark
                    ? `Reviewed by ${documents[0].reviewed_by || documents[0].doctor_name || "your doctor"}`
                    : "Sent to your doctor for review"}
                </p>
                {documents[0].doctor_remark && (
                  <p className="mt-0.5 text-[11px] opacity-90 line-clamp-2">{documents[0].doctor_remark}</p>
                )}
              </div>
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 mb-3.5">
            <button
              type="button"
              onClick={onOpenRecords}
              className="rounded-xl bg-[#F4F6FB] px-2.5 py-2 text-left hover:bg-emerald-50 transition cursor-pointer"
            >
              <span className="text-[22px] font-extrabold tracking-tight text-[#0F172A]">
                {optCount}
              </span>
              <span className="block text-[11px] font-semibold text-slate-500">optimal →</span>
            </button>
            <button
              type="button"
              onClick={onOpenRecords}
              className="rounded-xl bg-[#F4F6FB] px-2.5 py-2 text-left hover:bg-amber-50 transition cursor-pointer"
            >
              <span className="text-[22px] font-extrabold tracking-tight text-[#0F172A]">
                {borCount}
              </span>
              <span className="block text-[11px] font-semibold text-slate-500">borderline →</span>
            </button>
            <button
              type="button"
              onClick={onOpenRecords}
              className="rounded-xl bg-[#F4F6FB] px-2.5 py-2 text-left hover:bg-rose-50 transition cursor-pointer"
            >
              <span className="text-[22px] font-extrabold tracking-tight text-[#0F172A]">
                {outCount}
              </span>
              <span className="block text-[11px] font-semibold text-slate-500">out of range →</span>
            </button>
          </div>

          <div className="flex gap-1 h-2">
            <div className="bg-emerald-400 rounded-full" style={{ flex: Math.max(1, optCount) }} />
            <div className="bg-amber-400 rounded-full" style={{ flex: Math.max(1, borCount) }} />
            <div className="bg-rose-400 rounded-full" style={{ flex: Math.max(1, outCount) }} />
          </div>

          {organScorecards.length > 0 && (
            <div className="mt-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-[11.5px] font-bold text-[#0F172A]">
                  Organ Health at a Glance
                </p>
                {latestLabDoc?.file_url && (
                  <a
                    href={latestLabDoc.file_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] font-bold text-[#4442C9] hover:underline"
                  >
                    Original Report ↗
                  </a>
                )}
              </div>
              <div className="grid grid-cols-2 gap-2">
                {organScorecards.map((org) => (
                  <button
                    key={org.system_group}
                    type="button"
                    onClick={onOpenRecords}
                    className="rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-2.5 text-left hover:border-indigo-200 transition cursor-pointer"
                  >
                    <p className="text-[12px] font-bold text-[#0F172A] truncate">{org.label}</p>
                    <span
                      className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        org.status === "discuss"
                          ? "bg-rose-100 text-rose-800"
                          : org.status === "slight"
                            ? "bg-amber-100 text-amber-900"
                            : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {org.status === "discuss"
                        ? "Worth discussing"
                        : org.status === "slight"
                          ? "Slightly off"
                          : "Looking steady"}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {lifestyleTips.length > 0 && (
            <div className="mt-3 rounded-2xl border border-indigo-100 bg-indigo-50/50 px-3 py-2.5">
              <p className="text-[11.5px] font-bold text-[#0F172A] mb-1">
                What to Do This Week (Lifestyle Only)
              </p>
              <ul className="space-y-1 text-[11px] text-slate-700 list-disc pl-4">
                {lifestyleTips.map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </div>
          )}

          {!isDemo && totalParams === 0 && (
            <div className="mt-3 rounded-2xl border border-slate-200/80 bg-[#F4F6FB] px-3 py-2.5 flex items-center justify-between gap-2 text-[11.5px] text-slate-600">
              <span>Upload your blood or lab report for an instant AI parameter breakdown.</span>
              <button
                type="button"
                onClick={onOpenRecords}
                className="font-bold text-[#4442C9] hover:underline shrink-0 cursor-pointer"
              >
                Upload
              </button>
            </div>
          )}

          {flaggedMarkers.length > 0 && (
            <div className="mt-3 rounded-2xl border border-amber-200/90 bg-amber-50/70 px-3 py-2.5 text-[11.5px] text-amber-950">
              <div className="flex items-center justify-between gap-2 font-bold">
                <span>Report Watchlist (Keep an eye on daily habits)</span>
                {!nextAppt && (
                  <button
                    type="button"
                    onClick={onBookNewVisit}
                    className="text-[#4442C9] hover:underline shrink-0 cursor-pointer"
                  >
                    Book Review
                  </button>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {flaggedMarkers.map((m) => (
                  <span
                    key={`${m.name}-${m.display}`}
                    className="inline-flex items-center gap-1 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-amber-900 border border-amber-200"
                  >
                    {m.name}: {m.display} ({m.status})
                  </span>
                ))}
              </div>
            </div>
          )}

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
              AI Voice Call
            </button>
          </div>
        </section>

        {/* Card 3: Quick Vitals Logbook (Directly on Home Screen, Styled in #4442C9 Nixtio Theme) */}
        <section className="rounded-[28px] bg-white p-4 shadow-[0_14px_30px_-16px_rgba(34,30,120,0.16)] border border-slate-200/75 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <MedicalIcon name="vital-signs" size={16} className="text-rose-500 shrink-0" />
                <h3 className="text-[14.5px] font-extrabold text-[#0F172A]">Quick Vitals Log</h3>
              </div>
              <p className="text-[11px] font-medium text-slate-500 mt-0.5">
                {clinicName} checks your logged BP, Sugar &amp; Weight trend before visits.
              </p>
            </div>
            {latestLogSummary ? (
              <button
                type="button"
                onClick={() => onShareVitalsToDoctor(latestLogSummary)}
                className="text-[11.5px] font-bold text-[#4442C9] hover:underline cursor-pointer shrink-0"
              >
                Share at next OPD visit
              </button>
            ) : null}
          </div>

          <form onSubmit={handleSubmitQuickVital} className="grid grid-cols-12 gap-1.5 items-center">
            <input
              type="text"
              aria-label="Blood Pressure e.g. 120/80"
              value={bpInput}
              onChange={(e) => setBpInput(e.target.value)}
              placeholder="BP 120/80"
              className="col-span-4 rounded-full bg-[#F4F6FB] border border-slate-200 px-3 py-2 text-[12px] font-semibold text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#4442C9]"
            />
            <input
              type="number"
              aria-label="Sugar mg/dL"
              value={sugarInput}
              onChange={(e) => setSugarInput(e.target.value)}
              placeholder="Sugar"
              className="col-span-3 rounded-full bg-[#F4F6FB] border border-slate-200 px-3 py-2 text-[12px] font-semibold text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#4442C9]"
            />
            <input
              type="number"
              step="0.1"
              aria-label="Weight in Kg"
              value={kgInput}
              onChange={(e) => setKgInput(e.target.value)}
              placeholder="Kg"
              className="col-span-2 rounded-full bg-[#F4F6FB] border border-slate-200 px-2.5 py-2 text-[12px] font-semibold text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#4442C9]"
            />
            <button
              type="submit"
              disabled={loggingVital}
              className="col-span-3 rounded-full bg-[#4442C9] hover:bg-[#3836B0] text-white py-2 text-[12.5px] font-extrabold flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
            >
              {loggingVital ? <Loader2 className="size-3.5 animate-spin" /> : "Log"}
            </button>
          </form>

          {vitalError && <p className="text-[11.5px] font-semibold text-rose-600">{vitalError}</p>}

          <div className="space-y-1.5">
            {vitalHistory.length === 0 ? (
              <p className="rounded-2xl bg-[#F4F6FB] px-3.5 py-2.5 text-[11.5px] text-slate-500">
                No vitals logged yet — enter your BP, Sugar, or Weight above to track trends for {clinicName}.
              </p>
            ) : (
              vitalHistory.slice(0, 4).map((row) => {
                const summary = [
                  row.bp ? `BP ${row.bp}` : null,
                  row.sugar ? `Sugar ${row.sugar} mg/dL` : null,
                  row.weight ? `${row.weight} kg` : null,
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <div
                    key={row.id}
                    className="rounded-2xl bg-[#F4F6FB] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span className="font-bold text-[#0F172A] truncate">{summary}</span>
                    <span className="font-semibold text-slate-400 shrink-0">{row.dateLabel}</span>
                  </div>
                );
              })
            )}
          </div>
        </section>

        {/* Today's Medicines List */}
        {doses.length > 0 && (
          <section className="rounded-[24px] bg-white p-4 shadow-sm border border-slate-200/75 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MedicalIcon name="capsule" size={16} className="text-[#4442C9]" />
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

        {/* Daily Hydration & Care Coins Check-In */}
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
            <Wind className="size-4 text-[#4442C9] shrink-0" />
            All Care Hub tools: MedGemma AI, Clinics, Habits &amp; Store
          </span>
          <ChevronRight className="size-4 text-slate-400 shrink-0" />
        </button>
        </>
        )}
      </div>
    </div>
  );
}
