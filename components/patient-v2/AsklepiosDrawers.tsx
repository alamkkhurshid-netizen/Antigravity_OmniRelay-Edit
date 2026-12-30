"use client";

import React, { useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  Download,
  Loader2,
  LogOut,
  PhoneCall,
  Search,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import { V2ModalSheet } from "./AsklepiosShell";
import { dateKeyIst, formatInIst, type PortalAppointment } from "./types";

const AiVoiceRemindersPanel = dynamic(
  () => import("@/components/patient/AiVoiceRemindersPanel").then((m) => m.AiVoiceRemindersPanel),
  { ssr: false }
);

export function EmergencySheet({
  open,
  onClose,
  onUrgentPingClinic,
}: {
  open: boolean;
  onClose: () => void;
  onUrgentPingClinic: () => void;
}) {
  return (
    <V2ModalSheet
      open={open}
      title="Emergency Help"
      subtitle="If someone has chest pain, trouble breathing, severe bleeding, or confusion, call emergency services immediately."
      onClose={onClose}
    >
      <div className="space-y-2.5">
        <a
          href="tel:112"
          className="w-full rounded-2xl bg-rose-600 text-white py-3.5 px-4 flex items-center justify-between font-extrabold text-[14px]"
        >
          <span>Call 112 · National Emergency</span>
          <PhoneCall className="size-4" />
        </a>
        <a
          href="tel:108"
          className="w-full rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 py-3 px-4 flex items-center justify-between font-extrabold text-[13.5px]"
        >
          <span>Call 108 · Ambulance Service</span>
          <PhoneCall className="size-4" />
        </a>
      </div>

      <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200 p-3.5 space-y-1.5 text-[12px] text-slate-700">
        <p className="font-extrabold text-[#0F172A] flex items-center gap-1.5">
          <AlertTriangle className="size-4 text-amber-600" />
          Important safety note
        </p>
        <p>
          Clinic messages are checked during OPD hours only and are not monitored like an ambulance helpline.
          Use Urgent Desk only for same-day post-visit reaction questions.
        </p>
      </div>

      <button
        type="button"
        onClick={() => {
          onClose();
          onUrgentPingClinic();
        }}
        className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 text-[13px] font-bold text-[#0F172A] hover:bg-slate-50 cursor-pointer"
      >
        Open Clinic Urgent Desk Message
      </button>
    </V2ModalSheet>
  );
}

export function ProfilePrivacySheet({
  open,
  onClose,
  patientName,
  patientPhone,
  language,
  onChangeLanguage,
  onExportJson,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  patientName: string;
  patientPhone: string;
  language: "en" | "hi" | "bn";
  onChangeLanguage: (lang: "en" | "hi" | "bn") => void;
  onExportJson: () => void;
  onSignOut: () => void;
}) {
  const [aiMasterSwitch, setAiMasterSwitch] = useState(true);
  const [waUpdates, setWaUpdates] = useState(true);

  return (
    <V2ModalSheet
      open={open}
      title={patientName}
      subtitle={patientPhone || "Verified Care Pass Account"}
      onClose={onClose}
    >
      <div className="space-y-3">
        <div className="rounded-2xl bg-[#F8FAFC] border border-slate-200/80 p-3.5 space-y-2">
          <label className="block text-[12px] font-extrabold text-[#0F172A]">
            App &amp; AI Call Language
          </label>
          <select
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value as "en" | "hi" | "bn")}
            className="w-full rounded-xl bg-white border border-slate-200 px-3 py-2 text-[13px] font-semibold"
          >
            <option value="en">English</option>
            <option value="hi">Hindi (हिन्दी)</option>
            <option value="bn">Bengali (বাংলা)</option>
          </select>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 divide-y divide-slate-100">
          <label className="flex items-center justify-between gap-3 p-3.5 cursor-pointer">
            <div>
              <p className="text-[13px] font-bold text-[#0F172A]">AI Reminder Calls</p>
              <p className="text-[11px] text-slate-500">Turn off anytime to pause voice calls</p>
            </div>
            <input
              type="checkbox"
              checked={aiMasterSwitch}
              onChange={(e) => setAiMasterSwitch(e.target.checked)}
              className="size-4 accent-[#1B63F6]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 p-3.5 cursor-pointer">
            <div>
              <p className="text-[13px] font-bold text-[#0F172A]">WhatsApp Appointment Alerts</p>
              <p className="text-[11px] text-slate-500">Slot confirmations &amp; lab upload pings</p>
            </div>
            <input
              type="checkbox"
              checked={waUpdates}
              onChange={(e) => setWaUpdates(e.target.checked)}
              className="size-4 accent-[#1B63F6]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onExportJson}
            className="rounded-2xl border border-slate-200 bg-white py-2.5 px-3 text-[12.5px] font-bold text-[#0F172A] flex items-center justify-center gap-1.5 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="size-3.5 text-[#1B63F6]" />
            Download Data
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="rounded-2xl border border-rose-200 bg-rose-50 py-2.5 px-3 text-[12.5px] font-bold text-rose-700 flex items-center justify-center gap-1.5 hover:bg-rose-100 cursor-pointer"
          >
            <LogOut className="size-3.5" />
            Sign Out
          </button>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 px-1">
          <ShieldCheck className="size-4 text-emerald-600 shrink-0" />
          <span>Encrypted in Mumbai (ap-south-1) · DPDP consent controls active</span>
        </div>
      </div>
    </V2ModalSheet>
  );
}

export function GlobalSearchSheet({
  open,
  onClose,
  items,
  onPickAction,
}: {
  open: boolean;
  onClose: () => void;
  items: Array<{ id: string; label: string; category: string; tab: "visits" | "records" | "messages" | "health" }>;
  onPickAction: (tab: "visits" | "records" | "messages" | "health") => void;
}) {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const filtered = items.filter(
    (it) => !q || it.label.toLowerCase().includes(q) || it.category.toLowerCase().includes(q)
  );

  return (
    <V2ModalSheet open={open} title="Search Care Pass" subtitle="Doctors, reports, medicines & vaccines" onClose={onClose}>
      <div className="relative">
        <Search className="size-4 text-slate-400 absolute left-3 top-3" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search HbA1c, Metformin, Dr. Sengupta..."
          className="w-full rounded-2xl bg-[#F3F6FB] border border-slate-200 pl-9 pr-3 py-2.5 text-[13px] focus:outline-none focus:border-[#1B63F6]"
        />
      </div>

      <div className="space-y-1.5 max-h-[300px] overflow-y-auto">
        {filtered.length === 0 ? (
          <p className="text-[12.5px] text-slate-500 text-center py-6">No matching items found.</p>
        ) : (
          filtered.slice(0, 12).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onClose();
                onPickAction(item.tab);
              }}
              className="w-full text-left rounded-2xl bg-[#F8FAFC] hover:bg-[#EFF5FF] border border-slate-100 px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer"
            >
              <span className="text-[13px] font-bold text-[#0F172A] truncate">{item.label}</span>
              <span className="text-[10.5px] font-extrabold uppercase text-[#1B63F6] shrink-0">
                {item.category}
              </span>
            </button>
          ))
        )}
      </div>
    </V2ModalSheet>
  );
}

export function QuickVitalsSheet({
  open,
  onClose,
  bp,
  sugar,
  weight,
  onChangeBp,
  onChangeSugar,
  onChangeWeight,
  saving,
  error,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  bp: string;
  sugar: string;
  weight: string;
  onChangeBp: (v: string) => void;
  onChangeSugar: (v: string) => void;
  onChangeWeight: (v: string) => void;
  saving: boolean;
  error: string;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <V2ModalSheet open={open} title="Log Vitals" subtitle="Syncs instantly to your clinic record" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <label className="block text-[12px] font-bold text-slate-700 mb-1">Blood Pressure (e.g. 120/78)</label>
          <input
            type="text"
            value={bp}
            onChange={(e) => onChangeBp(e.target.value)}
            placeholder="120/78"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[12px] font-bold text-slate-700 mb-1">Sugar (mg/dL)</label>
            <input
              type="number"
              value={sugar}
              onChange={(e) => onChangeSugar(e.target.value)}
              placeholder="98"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-bold text-slate-700 mb-1">Weight (kg)</label>
            <input
              type="number"
              step="0.1"
              value={weight}
              onChange={(e) => onChangeWeight(e.target.value)}
              placeholder="71.0"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
            />
          </div>
        </div>
        {error && <p className="text-[12px] font-semibold text-rose-600">{error}</p>}
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-2xl bg-[#1B63F6] text-white py-2.5 text-[13px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {saving && <Loader2 className="size-4 animate-spin" />}
          Save Vitals
        </button>
      </form>
    </V2ModalSheet>
  );
}

export function UploadReportSheet({
  open,
  onClose,
  title,
  onChangeTitle,
  docType,
  onChangeDocType,
  doctorName,
  onChangeDoctorName,
  selectedFile,
  onSelectFile,
  uploading,
  error,
  success,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  onChangeTitle: (v: string) => void;
  docType: "lab_report" | "prescription" | "imaging" | "other";
  onChangeDocType: (v: "lab_report" | "prescription" | "imaging" | "other") => void;
  doctorName: string;
  onChangeDoctorName: (v: string) => void;
  selectedFile: File | null;
  onSelectFile: (f: File | null) => void;
  uploading: boolean;
  error: string;
  success: string;
  onSubmit: (e: React.FormEvent) => void;
}) {
  return (
    <V2ModalSheet
      open={open}
      title="Upload Report or Prescription"
      subtitle="Compressed automatically & analyzed by AI Lab Reader"
      onClose={onClose}
    >
      <form onSubmit={onSubmit} className="space-y-3">
        <div>
          <label className="block text-[12px] font-bold text-slate-700 mb-1">Report Title</label>
          <input
            type="text"
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            placeholder="e.g. HbA1c Blood Report"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[12px] font-bold text-slate-700 mb-1">Type</label>
            <select
              value={docType}
              onChange={(e) => onChangeDocType(e.target.value as typeof docType)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
            >
              <option value="lab_report">Lab Report</option>
              <option value="prescription">Prescription</option>
              <option value="imaging">Scan / X-ray</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-[12px] font-bold text-slate-700 mb-1">Share with Doctor</label>
            <input
              type="text"
              value={doctorName}
              onChange={(e) => onChangeDoctorName(e.target.value)}
              placeholder="Dr. Sengupta"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
            />
          </div>
        </div>
        <div>
          <span className="block text-[12px] font-bold text-slate-700 mb-1">File (Image or PDF)</span>
          <label className="w-full flex items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-3 py-2.5 text-[12px] cursor-pointer hover:bg-slate-100 transition">
            <span className="inline-flex items-center rounded-full bg-[#1B63F6] px-3 py-1 text-[11px] font-bold text-white shrink-0">
              Choose File
            </span>
            <span className="truncate text-slate-600 font-medium">
              {selectedFile ? selectedFile.name : "Tap to select Image or PDF"}
            </span>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => {
                onSelectFile(e.target.files?.[0] || null);
                e.target.value = "";
              }}
              className="sr-only"
            />
          </label>
        </div>
        {error && <p className="text-[12px] font-semibold text-rose-600">{error}</p>}
        {success && <p className="text-[12px] font-semibold text-emerald-700">{success}</p>}
        <button
          type="submit"
          disabled={uploading}
          className="w-full rounded-2xl bg-[#1B63F6] text-white py-2.5 text-[13px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
        >
          {uploading ? <Loader2 className="size-4 animate-spin" /> : <UploadCloud className="size-4" />}
          Upload &amp; Analyze
        </button>
      </form>
    </V2ModalSheet>
  );
}

export function RescheduleModalSheet({
  appt,
  dates,
  selectedDate,
  onSelectDate,
  slots,
  loadingSlots = false,
  confirming = false,
  selectedSlot,
  onSelectSlot,
  onClose,
  onConfirm,
}: {
  appt: PortalAppointment | null;
  dates: Date[];
  selectedDate: string;
  onSelectDate: (isoDate: string) => void;
  slots: Array<{ starts_at: string; label: string }>;
  loadingSlots?: boolean;
  confirming?: boolean;
  selectedSlot: string;
  onSelectSlot: (iso: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <V2ModalSheet
      open={Boolean(appt)}
      title="Change Visit Time"
      subtitle={appt ? `${appt.provider} · Currently ${formatInIst(appt.starts_at, true)}` : undefined}
      onClose={onClose}
    >
      <div className="space-y-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {dates.slice(0, 7).map((d) => {
            const iso = dateKeyIst(d);
            const active = selectedDate === iso;
            return (
              <button
                key={iso}
                type="button"
                onClick={() => onSelectDate(iso)}
                className={`shrink-0 rounded-xl px-3 py-2 text-[11.5px] font-bold border cursor-pointer ${
                  active
                    ? "bg-[#1B63F6] text-white border-[#1B63F6]"
                    : "bg-white text-slate-700 border-slate-200"
                }`}
              >
                {d.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", timeZone: "Asia/Kolkata" })}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {loadingSlots ? (
            <p className="col-span-3 text-[12px] text-slate-500 text-center py-4">
              Loading available slots...
            </p>
          ) : slots.length === 0 ? (
            <p className="col-span-3 text-[12px] text-slate-500 text-center py-4">
              No times available on this date.
            </p>
          ) : (
            slots.map((s) => (
              <button
                key={s.starts_at}
                type="button"
                onClick={() => onSelectSlot(s.starts_at)}
                className={`rounded-xl py-2 text-[12px] font-bold border cursor-pointer ${
                  selectedSlot === s.starts_at
                    ? "bg-[#EFF5FF] text-[#1B63F6] border-[#1B63F6]"
                    : "bg-white text-slate-700 border-slate-200"
                }`}
              >
                {s.label}
              </button>
            ))
          )}
        </div>

        <button
          type="button"
          disabled={!selectedSlot || confirming}
          onClick={onConfirm}
          className="w-full rounded-2xl bg-[#1B63F6] text-white py-2.5 text-[13px] font-extrabold disabled:opacity-45 cursor-pointer"
        >
          {confirming ? "Updating..." : "Confirm New Time"}
        </button>
      </div>
    </V2ModalSheet>
  );
}

export function AiDialerModalSheet({
  open,
  onClose,
  patientName,
  presetRequest,
}: {
  open: boolean;
  onClose: () => void;
  patientName: string;
  presetRequest?: { templateId: string; scheduleTime?: string; nonce: number } | null;
}) {
  return (
    <V2ModalSheet
      open={open}
      title="AI Reminder Call Coach"
      subtitle="₹20 free trial wallet · ₹3.99/min only after trial"
      onClose={onClose}
    >
      <AiVoiceRemindersPanel defaultName={patientName} presetRequest={presetRequest} />
    </V2ModalSheet>
  );
}
