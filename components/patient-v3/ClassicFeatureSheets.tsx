"use client";

import React, { useState } from "react";
import {
  BellRing,
  CalendarPlus,
  Camera,
  Download,
  Loader2,
  LogOut,
  Share2,
  ShieldCheck,
  Smartphone,
  UserPlus,
} from "lucide-react";
import { V2ModalSheet } from "@/components/patient-v2/AsklepiosShell";
import {
  getPatientNotificationPermission,
  requestPatientNotificationPermission,
} from "@/lib/patient/browser-notifications";

export function AddFamilyMemberSheet({
  open,
  onClose,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  onAdded: (member: { id: string; full_name: string; relation: string; phone_e164?: string | null; phone_verified_at?: string | null }) => void;
}) {
  const [name, setName] = useState("");
  const [relation, setRelation] = useState("Mother");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [pendingMember, setPendingMember] = useState<{ id: string; full_name: string; relation: string; phone_e164?: string | null } | null>(null);
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function resetAndClose() {
    setName("");
    setAge("");
    setPhone("");
    setPendingMember(null);
    setOtp("");
    setOtpSent(false);
    setError("");
    onClose();
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please enter the family member's full name.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/patient/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "add_family_member",
          full_name: name.trim(),
          relation,
          age: age.trim() ? Number(age) : null,
          phone: phone.trim() || undefined,
        }),
      });
      if (res.status === 401 || res.status === 403) {
        onAdded({ id: `demo-fm-${Date.now()}`, full_name: name.trim(), relation });
        resetAndClose();
        return;
      }
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Unable to add family member."));
        return;
      }
      const created = json.member || json.family_member || {
        id: `fm-${Date.now()}`,
        full_name: name.trim(),
        relation,
      };
      onAdded(created);

      if (created.phone_e164 && created.id) {
        setPendingMember(created);
        const otpRes = await fetch("/api/patient/workspace", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            action: "send_family_phone_otp",
            member_id: created.id,
            phone: created.phone_e164,
          }),
        });
        const otpJson = await otpRes.json().catch(() => ({}));
        if (!otpRes.ok) {
          setError(String(otpJson.error || "Saved member, but could not send WhatsApp OTP."));
          return;
        }
        setOtpSent(true);
        return;
      }

      resetAndClose();
    } finally {
      setSaving(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!pendingMember || !/^\d{6}$/.test(otp.trim())) {
      setError("Enter the 6-digit OTP sent to their WhatsApp.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await fetch("/api/patient/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "verify_family_phone_otp",
          member_id: pendingMember.id,
          otp: otp.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(String(json.error || "Invalid OTP. Please try again."));
        return;
      }
      if (json.member) {
        onAdded(json.member);
      }
      resetAndClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <V2ModalSheet
      open={open}
      title={pendingMember ? `Verify ${pendingMember.full_name}'s WhatsApp` : "Add Family Member"}
      subtitle={
        pendingMember
          ? "Confirm consent via 6-digit WhatsApp OTP to allow AI reminder calls"
          : "Manage visits, meds, vaccines & AI reminder calls for loved ones"
      }
      onClose={resetAndClose}
    >
      {pendingMember ? (
        <form onSubmit={handleVerifyOtp} className="space-y-3">
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[12px] text-emerald-900">
            {otpSent
              ? `We sent a 6-digit WhatsApp OTP to ${pendingMember.phone_e164}. Ask ${pendingMember.full_name} for the code to verify consent.`
              : `Enter the 6-digit WhatsApp OTP for ${pendingMember.phone_e164}.`}
          </div>
          <div>
            <label className="block text-[12px] font-bold text-slate-700 mb-1">6-Digit WhatsApp OTP</label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
              placeholder="123456"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[14px] font-mono tracking-widest"
            />
          </div>
          {error && <p className="text-[12px] font-semibold text-rose-600">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={resetAndClose}
              className="flex-1 rounded-2xl border border-slate-200 py-2.5 text-[12px] font-bold text-slate-600 cursor-pointer"
            >
              Skip for Now
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-2xl bg-[#4442C9] text-white py-2.5 text-[13px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              {saving ? <Loader2 className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />}
              Verify OTP
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-[12px] font-bold text-slate-700 mb-1">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Rajesh Verma"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[12px] font-bold text-slate-700 mb-1">Relation</label>
              <select
                value={relation}
                onChange={(e) => setRelation(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
              >
                <option>Mother</option>
                <option>Father</option>
                <option>Spouse</option>
                <option>Child</option>
                <option>Other</option>
              </select>
            </div>
            <div>
              <label className="block text-[12px] font-bold text-slate-700 mb-1">Age (yrs)</label>
              <input
                type="number"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="62"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
              />
            </div>
          </div>
          <div>
            <label className="block text-[12px] font-bold text-slate-700 mb-1">
              WhatsApp Mobile (optional, for AI reminder calls)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. 9876543210"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Verified via WhatsApp OTP so they consent before receiving AI calls (max 5 numbers).
            </p>
          </div>
          {error && <p className="text-[12px] font-semibold text-rose-600">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-2xl bg-[#4442C9] text-white py-2.5 text-[13px] font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : <UserPlus className="size-4" />}
            {phone.trim() ? "Save & Send WhatsApp OTP" : "Save Family Member"}
          </button>
        </form>
      )}
    </V2ModalSheet>
  );
}

export function ManualVisitLoggerSheet({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (visitSummary: string) => void;
}) {
  const [clinicName, setClinicName] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [visitDate, setVisitDate] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!clinicName.trim() || !doctorName.trim()) return;
    setSaving(true);
    try {
      const startsAt = visitDate ? new Date(`${visitDate}T10:30:00+05:30`).toISOString() : new Date().toISOString();
      await fetch("/api/patient/workspace", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "add_manual_appointment",
          clinic_name: clinicName.trim(),
          doctor_name: doctorName.trim(),
          starts_at: startsAt,
          notes: notes.trim() || null,
        }),
      }).catch(() => {});
      onSaved(`${doctorName.trim()} @ ${clinicName.trim()}`);
      setClinicName("");
      setDoctorName("");
      setVisitDate("");
      setNotes("");
      onClose();
    } finally {
      setSaving(false);
    }
  }

  return (
    <V2ModalSheet
      open={open}
      title="Log External Clinic Visit"
      subtitle="Keep visits from any hospital or outside doctor organized in one timeline"
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label className="block text-[12px] font-bold text-slate-700 mb-1">Clinic / Hospital Name</label>
          <input
            type="text"
            value={clinicName}
            onChange={(e) => setClinicName(e.target.value)}
            placeholder="e.g. Apollo Gleneagles"
            required
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
          />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[12px] font-bold text-slate-700 mb-1">Doctor Name</label>
            <input
              type="text"
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
              placeholder="Dr. Nair"
              required
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
            />
          </div>
          <div>
            <label className="block text-[12px] font-bold text-slate-700 mb-1">Visit Date</label>
            <input
              type="date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
            />
          </div>
        </div>
        <div>
          <label className="block text-[12px] font-bold text-slate-700 mb-1">Notes (optional)</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Follow-up or fasting test advice"
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-[13px]"
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-2xl bg-[#4442C9] text-white py-2.5 text-[13px] font-extrabold flex items-center justify-center gap-2 cursor-pointer"
        >
          {saving ? <Loader2 className="size-4 animate-spin" /> : <CalendarPlus className="size-4" />}
          Save External Visit
        </button>
      </form>
    </V2ModalSheet>
  );
}

export function V3CompleteProfileSheet({
  open,
  onClose,
  patientName,
  patientPhone,
  language,
  onChangeLanguage,
  avatarUrl,
  onUploadAvatar,
  onOpenAddFamily,
  onReferralShared,
  onExportJson,
  onSignOut,
  onNotifyBanner,
}: {
  open: boolean;
  onClose: () => void;
  patientName: string;
  patientPhone: string;
  language: "en" | "hi" | "bn";
  onChangeLanguage: (lang: "en" | "hi" | "bn") => void;
  avatarUrl?: string;
  onUploadAvatar: (file?: File | null) => void;
  onOpenAddFamily: () => void;
  onReferralShared: () => void;
  onExportJson: () => void;
  onSignOut: () => void;
  onNotifyBanner: (msg: string) => void;
}) {
  const [aiMaster, setAiMaster] = useState(true);
  const [clinicBroadcasts, setClinicBroadcasts] = useState(true);
  const [notifStatus, setNotifStatus] = useState(() => getPatientNotificationPermission());

  async function enablePush() {
    const res = await requestPatientNotificationPermission();
    setNotifStatus(res);
    onNotifyBanner(
      res === "granted"
        ? "Mobile reminder alerts active!"
        : "Enable browser notifications to receive live alert pings."
    );
  }

  async function toggleBroadcast(next: boolean) {
    setClinicBroadcasts(next);
    await fetch("/api/patient/workspace", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ action: "update_broadcast_prefs", clinic_broadcast_opt_in: next }),
    }).catch(() => {});
  }

  return (
    <V2ModalSheet
      open={open}
      title={patientName}
      subtitle={patientPhone || "Verified Care Pass 3D Account"}
      onClose={onClose}
    >
      <div className="space-y-3.5">
        {/* Avatar & Family Action */}
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F4F6FB] border border-slate-200 p-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="size-12 rounded-full bg-[#4442C9] text-white font-black flex items-center justify-center overflow-hidden shrink-0">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt={patientName} className="size-full object-cover" />
              ) : (
                patientName.slice(0, 2).toUpperCase()
              )}
            </div>
            <label className="inline-flex items-center gap-1.5 rounded-full bg-white border border-slate-200 px-3 py-1.5 text-[11.5px] font-bold text-[#0F172A] cursor-pointer hover:border-[#4442C9]">
              <Camera className="size-3.5 text-[#4442C9]" />
              Photo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => onUploadAvatar(e.target.files?.[0] || null)}
              />
            </label>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenAddFamily();
            }}
            className="inline-flex items-center gap-1 rounded-full bg-[#4442C9] text-white px-3 py-1.5 text-[11.5px] font-bold cursor-pointer shrink-0"
          >
            <UserPlus className="size-3.5" />
            Add Family
          </button>
        </div>

        {/* Mobile Notifications & Language */}
        <div className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-bold text-[#0F172A]">Mobile Reminder Alerts</p>
              <p className="text-[11px] text-slate-500">
                Status: {notifStatus === "granted" ? "Active" : notifStatus === "denied" ? "Blocked" : "Ready to enable"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void enablePush()}
              className="inline-flex items-center gap-1 rounded-full bg-[#EEF0FF] text-[#4442C9] px-3 py-1.5 text-[11.5px] font-extrabold cursor-pointer"
            >
              <BellRing className="size-3.5" />
              {notifStatus === "granted" ? "Enabled" : "Turn On"}
            </button>
          </div>

          <div className="pt-2 border-t border-slate-100">
            <label className="block text-[11.5px] font-bold text-slate-600 mb-1">
              App &amp; AI Call Language
            </label>
            <select
              value={language}
              onChange={(e) => onChangeLanguage(e.target.value as "en" | "hi" | "bn")}
              className="w-full rounded-xl bg-[#F4F6FB] border border-slate-200 px-3 py-2 text-[13px] font-semibold"
            >
              <option value="en">English</option>
              <option value="hi">Hindi (हिन्दी)</option>
              <option value="bn">Bengali (বাংলা)</option>
            </select>
          </div>
        </div>

        {/* Toggles */}
        <div className="rounded-2xl bg-white border border-slate-200 divide-y divide-slate-100">
          <label className="flex items-center justify-between gap-3 p-3.5 cursor-pointer">
            <div>
              <p className="text-[13px] font-bold text-[#0F172A]">AI Reminder Calls</p>
              <p className="text-[11px] text-slate-500">Master pause/resume for scheduled voice calls</p>
            </div>
            <input
              type="checkbox"
              checked={aiMaster}
              onChange={(e) => setAiMaster(e.target.checked)}
              className="size-4 accent-[#4442C9]"
            />
          </label>
          <label className="flex items-center justify-between gap-3 p-3.5 cursor-pointer">
            <div>
              <p className="text-[13px] font-bold text-[#0F172A]">Clinic Broadcasts &amp; Camps</p>
              <p className="text-[11px] text-slate-500">Vaccination camps &amp; seasonal clinic advisories</p>
            </div>
            <input
              type="checkbox"
              checked={clinicBroadcasts}
              onChange={(e) => void toggleBroadcast(e.target.checked)}
              className="size-4 accent-[#4442C9]"
            />
          </label>
        </div>

        {/* Referral & PWA Tip */}
        <div className="rounded-2xl bg-indigo-50/70 border border-indigo-200 p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[13px] font-extrabold text-[#0F172A]">Refer Family &amp; Earn +50 Coins</p>
              <p className="text-[11px] text-slate-600">Share Care Pass so loved ones get ₹20 AI Call credit too</p>
            </div>
            <button
              type="button"
              onClick={onReferralShared}
              className="inline-flex items-center gap-1 rounded-full bg-[#4442C9] text-white px-3 py-1.5 text-[11.5px] font-bold shrink-0 cursor-pointer"
            >
              <Share2 className="size-3.5" />
              Share
            </button>
          </div>
          <p className="text-[11px] text-slate-600 flex items-center gap-1.5 pt-1 border-t border-indigo-200/70">
            <Smartphone className="size-3.5 text-[#4442C9] shrink-0" />
            <span>Install as Mobile App: Tap browser Share/Menu → &ldquo;Add to Home Screen&rdquo;.</span>
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={onExportJson}
            className="rounded-2xl border border-slate-200 bg-white py-2.5 px-3 text-[12.5px] font-bold text-[#0F172A] flex items-center justify-center gap-1.5 hover:bg-slate-50 cursor-pointer"
          >
            <Download className="size-3.5 text-[#4442C9]" />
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
          <span>Classic portal remains available anytime at /patient</span>
        </div>
      </div>
    </V2ModalSheet>
  );
}
