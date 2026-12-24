"use client";

import React from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  Calendar,
  Coins,
  Download,
  HeartPulse,
  PhoneCall,
  Pill,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UploadCloud,
} from "lucide-react";
import type {
  PatientChatContext,
  PatientChatMessage,
  PatientChatScope,
} from "@/components/patient/patient-whatsapp-chat";
import { formatInIst, type DoseItemV2, type VitalReadingV2 } from "./types";

export function AsklepiosMessagesScreen({
  doctorName,
  clinicName,
  chatScope,
  onChangeScope,
  messages,
  chatContext,
  chatDraft,
  onChatDraftChange,
  onSendMessage,
  onQuickPrompt,
  chatLoading,
  chatSending,
  chatError,
  vitals,
  onOpenUpload,
  onOpenEmergency,
  chatEndRef,
}: {
  doctorName: string;
  clinicName: string;
  chatScope: PatientChatScope;
  onChangeScope: (scope: PatientChatScope) => void;
  messages: PatientChatMessage[];
  chatContext: PatientChatContext | null;
  chatDraft: string;
  onChatDraftChange: (val: string) => void;
  onSendMessage: (e: React.FormEvent) => void;
  onQuickPrompt: (text: string) => void;
  chatLoading: boolean;
  chatSending: boolean;
  chatError: string;
  vitals: VitalReadingV2;
  onOpenUpload: () => void;
  onOpenEmergency: () => void;
  chatEndRef: React.RefObject<HTMLDivElement | null>;
}) {
  const isDoctorFree = chatContext?.is_within_free_window !== false;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[20px] font-extrabold tracking-tight text-[#0F172A]">Messages</h1>
          <p className="text-[12px] text-slate-500">
            Separate threads for doctor follow-ups &amp; clinic reception
          </p>
        </div>
      </div>

      {/* Emergency Notice Bar */}
      <div className="rounded-2xl bg-rose-50 border border-rose-200/80 px-3 py-2 flex items-center justify-between gap-2 text-[11.5px] text-rose-900">
        <span className="flex items-center gap-1.5 font-semibold">
          <AlertTriangle className="size-3.5 text-rose-600 shrink-0" />
          Not for medical emergencies.
        </span>
        <button
          type="button"
          onClick={onOpenEmergency}
          className="font-extrabold text-rose-700 underline shrink-0 cursor-pointer"
        >
          Call 112
        </button>
      </div>

      {/* Thread Switcher */}
      <div className="grid grid-cols-3 rounded-2xl bg-white border border-slate-200/80 p-1 gap-1">
        {[
          { id: "doctor_direct" as const, label: "Doctor", icon: Stethoscope },
          { id: "clinic_desk" as const, label: "Reception", icon: Building2 },
          { id: "emergency" as const, label: "Urgent Desk", icon: AlertTriangle },
        ].map((t) => {
          const Icon = t.icon;
          const active = chatScope === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeScope(t.id)}
              className={`py-2 px-2 rounded-xl text-[11.5px] font-extrabold flex items-center justify-center gap-1 transition cursor-pointer ${
                active
                  ? t.id === "emergency"
                    ? "bg-rose-600 text-white"
                    : "bg-[#1B63F6] text-white"
                  : "text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="size-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* Active Thread Banner */}
      <div className="rounded-[22px] bg-white border border-slate-200/80 p-3.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/patient-v2/doctor-avatar.jpg"
            alt={doctorName}
            className="size-10 rounded-xl object-cover border border-slate-200 shrink-0"
          />
          <div className="min-w-0">
            <h2 className="text-[13.5px] font-extrabold text-[#0F172A] truncate">
              {chatScope === "clinic_desk" ? `${clinicName} · Reception` : doctorName}
            </h2>
            <p className="text-[11px] font-semibold text-emerald-700 truncate">
              {chatScope === "doctor_direct"
                ? isDoctorFree
                  ? "Free 24h follow-up window active"
                  : "Follow-up window closed · Use Reception"
                : chatScope === "emergency"
                  ? `${chatContext?.emergency_remaining ?? 2} urgent pings left today`
                  : "Bookings, fees & timings desk"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenUpload}
          className="inline-flex items-center gap-1 rounded-xl bg-[#EFF5FF] text-[#1B63F6] px-2.5 py-1.5 text-[11px] font-extrabold shrink-0 cursor-pointer"
        >
          <UploadCloud className="size-3.5" />
          Share File
        </button>
      </div>

      {/* Embedded Asklepios Vitals Snapshot Card inside Doctor Chat */}
      {chatScope === "doctor_direct" && (
        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 p-3 flex items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#1B63F6]">
              Shared Vitals Snapshot
            </p>
            <p className="text-[13px] font-extrabold text-[#0F172A]">
              BP {vitals.bp || "120/78"} mmHg · Sugar {vitals.sugar || "98"} mg/dL
            </p>
          </div>
          <span className="rounded-full bg-white border border-slate-200 px-2.5 py-1 text-[10.5px] font-bold text-slate-600 shrink-0">
            Auto-synced
          </span>
        </div>
      )}

      {/* Messages Container */}
      <div className="rounded-[24px] bg-white border border-slate-200/80 p-3.5 space-y-3 min-h-[260px] max-h-[340px] overflow-y-auto">
        {chatLoading ? (
          <p className="text-center text-[12.5px] text-slate-400 py-10">Loading conversation...</p>
        ) : messages.length === 0 ? (
          <div className="text-center py-8 space-y-2">
            <p className="text-[13px] font-bold text-slate-700">Start a conversation</p>
            <p className="text-[11.5px] text-slate-500">
              Ask about medicine timings, scan preparation, or share your latest lab report.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isOut = msg.direction === "outgoing";
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isOut ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    isOut
                      ? "bg-[#1B63F6] text-white rounded-br-sm"
                      : "bg-[#F3F6FB] text-[#0F172A] rounded-bl-sm border border-slate-200/60"
                  }`}
                >
                  {msg.senderLabel && !isOut && (
                    <p className="text-[10.5px] font-extrabold text-[#1B63F6] mb-0.5">
                      {msg.senderLabel}
                    </p>
                  )}
                  <p>{msg.text}</p>
                </div>
                <span className="mt-1 text-[10px] text-slate-400 px-1">
                  {formatInIst(msg.timestamp, true)}
                </span>
              </div>
            );
          })
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Quick Reply Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
        {[
          "Medicine dose question",
          "Share blood report",
          "Confirm visit timing",
        ].map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => onQuickPrompt(chip)}
            className="shrink-0 rounded-full bg-white border border-slate-200 px-3 py-1 text-[11px] font-bold text-slate-700 hover:border-[#1B63F6] cursor-pointer"
          >
            {chip}
          </button>
        ))}
      </div>

      {chatError && (
        <p className="text-[12px] font-semibold text-rose-600 px-1">{chatError}</p>
      )}

      {/* Composer */}
      <form onSubmit={onSendMessage} className="flex items-center gap-2">
        <input
          type="text"
          value={chatDraft}
          onChange={(e) => onChatDraftChange(e.target.value)}
          placeholder={
            chatScope === "clinic_desk"
              ? "Ask reception about slots or fees..."
              : "Write a follow-up note..."
          }
          className="flex-1 rounded-2xl bg-white border border-slate-200 px-3.5 py-2.5 text-[13px] text-[#0F172A] focus:outline-none focus:border-[#1B63F6]"
        />
        <button
          type="submit"
          disabled={chatSending || !chatDraft.trim()}
          aria-label="Send message"
          className="size-10 rounded-2xl bg-[#1B63F6] text-white flex items-center justify-center disabled:opacity-45 hover:bg-[#1552D1] shrink-0 cursor-pointer"
        >
          <Send className="size-4" />
        </button>
      </form>
    </div>
  );
}

export function AsklepiosHealthScreen({
  vitals,
  doses,
  careCoins,
  hydrationMl,
  isDemo,
  onAddHydration,
  onToggleDose,
  onOpenQuickVitals,
  onOpenScanRx,
  onOpenAiDialer,
}: {
  vitals: VitalReadingV2;
  doses: DoseItemV2[];
  careCoins: number;
  hydrationMl: number;
  isDemo: boolean;
  onAddHydration: () => void;
  onToggleDose: (id: string, name: string) => void;
  onOpenQuickVitals: () => void;
  onOpenScanRx: () => void;
  onOpenAiDialer: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-[20px] font-extrabold tracking-tight text-[#0F172A]">My Health &amp; AI Coach</h1>
          <p className="text-[12px] text-slate-500">
            Track vitals, medicine alarms &amp; AI voice reminders
          </p>
        </div>
        <div className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200 px-3 py-1 text-[12px] font-extrabold text-amber-800">
          <Coins className="size-3.5 text-amber-600" />
          {careCoins} Coins
        </div>
      </div>

      {/* Flagship AI Voice Call Scheduler Card */}
      <section className="rounded-[24px] bg-gradient-to-br from-[#1B63F6] to-[#1E40AF] text-white p-4 shadow-md space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10.5px] font-bold">
              <Sparkles className="size-3 text-sky-200" />
              AI Voice Reminder Service
            </span>
            <h2 className="text-[16px] font-extrabold leading-snug">
              Custom Wake-Up, Medicine &amp; Habit Calls
            </h2>
            <p className="text-[11.5px] text-blue-100">
              English, Hindi &amp; Bengali · Call 1 reminder + Call 2 follow-up check · Free ₹20 starter credit
            </p>
          </div>
          <span className="size-10 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
            <PhoneCall className="size-5" />
          </span>
        </div>

        <div className="flex items-center justify-between gap-2 rounded-2xl bg-white/10 px-3 py-2 text-[11.5px]">
          <span>Rate after free trial: ₹3.99/min</span>
          <span className="font-extrabold">Opt-out anytime</span>
        </div>

        <button
          type="button"
          onClick={onOpenAiDialer}
          className="w-full rounded-2xl bg-white text-[#1B63F6] py-2.5 text-[13px] font-extrabold hover:bg-blue-50 transition cursor-pointer"
        >
          Configure AI Reminder Calls &amp; Wallet
        </button>
      </section>

      {/* Vitals & Systolic Trend Card */}
      <section className="rounded-[24px] bg-white border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Activity className="size-4 text-[#7C3AED]" />
            <h2 className="text-[14.5px] font-extrabold text-[#0F172A]">Blood Pressure &amp; Sugar Trend</h2>
          </div>
          <button
            type="button"
            onClick={onOpenQuickVitals}
            className="inline-flex items-center gap-1 rounded-full bg-[#EFF5FF] text-[#1B63F6] px-3 py-1 text-[11.5px] font-extrabold cursor-pointer"
          >
            <Plus className="size-3.5" />
            Log Reading
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-2xl bg-[#F8FAFC] p-2.5">
            <p className="text-[10.5px] font-bold text-slate-500">BP</p>
            <p className="text-[16px] font-black text-[#0F172A]">{vitals.bp || "120/78"}</p>
            <p className="text-[10px] text-emerald-700 font-bold">mmHg</p>
          </div>
          <div className="rounded-2xl bg-[#F8FAFC] p-2.5">
            <p className="text-[10.5px] font-bold text-slate-500">Fasting Sugar</p>
            <p className="text-[16px] font-black text-[#0F172A]">{vitals.sugar || "98"}</p>
            <p className="text-[10px] text-slate-500 font-bold">mg/dL</p>
          </div>
          <div className="rounded-2xl bg-[#F8FAFC] p-2.5">
            <p className="text-[10.5px] font-bold text-slate-500">Weight</p>
            <p className="text-[16px] font-black text-[#0F172A]">{vitals.weight || "71.0"}</p>
            <p className="text-[10px] text-slate-500 font-bold">kg</p>
          </div>
        </div>

        {/* Clean SVG BP trend sparkline */}
        <div className="rounded-2xl bg-[#F7F5FF] border border-violet-100 p-3">
          <svg viewBox="0 0 280 68" className="w-full h-16 overflow-visible" aria-hidden="true">
            <path
              d="M8 46 C48 38, 76 42, 112 30 C148 18, 192 26, 232 20 L272 16"
              fill="none"
              stroke="#7C3AED"
              strokeWidth="2.8"
              strokeLinecap="round"
            />
            {[
              { x: 8, y: 46 },
              { x: 76, y: 41 },
              { x: 148, y: 22 },
              { x: 214, y: 22 },
              { x: 272, y: 16 },
            ].map((pt, i) => (
              <circle
                key={i}
                cx={pt.x}
                cy={pt.y}
                r="4"
                fill="#7C3AED"
                stroke="#FFFFFF"
                strokeWidth="2"
              />
            ))}
          </svg>
          <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
            <span>Mon 128/82</span>
            <span>Wed 124/80</span>
            <span className="text-[#7C3AED]">Today {vitals.bp || "120/78"}</span>
          </div>
        </div>
      </section>

      {/* Medicine Alarms & Calendar ICS Export */}
      <section className="rounded-[24px] bg-white border border-slate-200/80 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Pill className="size-4 text-[#1B63F6]" />
            <h2 className="text-[14.5px] font-extrabold text-[#0F172A]">Daily Medicine Alarms</h2>
          </div>
          <a
            href={`/api/patient/alarm-ics${isDemo ? "?demo=1" : ""}`}
            className="inline-flex items-center gap-1 rounded-full bg-[#F3F6FB] px-2.5 py-1 text-[11px] font-bold text-[#1B63F6]"
          >
            <Download className="size-3" />
            Sync Calendar
          </a>
        </div>

        <div className="space-y-2">
          {doses.map((d) => (
            <div
              key={d.id}
              className="rounded-2xl bg-[#F8FAFC] border border-slate-100 px-3 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-[13px] font-bold text-[#0F172A] truncate">{d.name}</p>
                <p className="text-[11px] text-slate-500 truncate">{d.timing}</p>
              </div>
              <button
                type="button"
                onClick={() => onToggleDose(d.id, d.name)}
                className={`rounded-full px-3 py-1 text-[11px] font-extrabold shrink-0 cursor-pointer ${
                  d.taken
                    ? "bg-emerald-600 text-white"
                    : "bg-white border border-slate-200 text-slate-700"
                }`}
              >
                {d.taken ? "Taken" : "Take"}
              </button>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={onAddHydration}
            className="text-[12px] font-bold text-[#1B63F6] inline-flex items-center gap-1 cursor-pointer"
          >
            <HeartPulse className="size-3.5" />
            Water today: {hydrationMl} ml (+250)
          </button>
          <button
            type="button"
            onClick={onOpenScanRx}
            className="text-[12px] font-bold text-slate-600 hover:text-[#1B63F6] inline-flex items-center gap-1 cursor-pointer"
          >
            <Calendar className="size-3.5" />
            Scan new Rx
          </button>
        </div>

        <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/70 px-3 py-2 flex items-center gap-2 text-[11px] text-emerald-900">
          <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
          <span>Phone calendar (.ics) &amp; AI Voice Reminders work together cleanly.</span>
        </div>
      </section>
    </div>
  );
}
