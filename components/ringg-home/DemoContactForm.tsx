"use client";

import { useState } from "react";
import Image from "next/image";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Video,
} from "lucide-react";

const SYNTHYCON_WHATSAPP_NUMBER = "919330483304";

const SOLUTION_OPTIONS = [
  "Voice Reception",
  "WhatsApp + Care Pass",
  "Full Clinic / Hospital OS",
  "Pay-As-You-Go / Other",
] as const;

const COUNTRY_CODES = [
  { code: "+91", label: "🇮🇳 +91" },
  { code: "+1", label: "🇺🇸 +1" },
  { code: "+44", label: "🇬🇧 +44" },
  { code: "+971", label: "🇦🇪 +971" },
  { code: "+880", label: "🇧🇩 +880" },
  { code: "+65", label: "🇸🇬 +65" },
  { code: "+61", label: "🇦🇺 +61" },
] as const;

const TIME_SLOTS = [
  "10:30 AM",
  "12:00 PM",
  "03:00 PM",
  "04:30 PM",
  "06:00 PM",
] as const;

function nextBusinessDayIso(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  if (d.getDay() === 0) d.setDate(d.getDate() + 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function DemoContactForm({
  source = "book_a_demo",
  heading = "Contact Information",
  subheading = "Fill up the form and our Team will get back to you within 24 hours.",
  defaultMode = "details",
  compact = false,
  onSuccessComplete,
}: {
  source?: string;
  heading?: string;
  subheading?: string;
  defaultMode?: "details" | "schedule";
  compact?: boolean;
  onSuccessComplete?: () => void;
}) {
  const [entryMode, setEntryMode] = useState<"details" | "schedule">(defaultMode);

  // Shared key info collected in both modes
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [phone, setPhone] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [solutionType, setSolutionType] = useState<string>(SOLUTION_OPTIONS[0]);
  const [message, setMessage] = useState("");

  // Google Meet / Zoom scheduling state
  const [schedulePlatform, setSchedulePlatform] = useState<"google_meet" | "zoom">("google_meet");
  const [scheduledDate, setScheduledDate] = useState<string>(nextBusinessDayIso);
  const [scheduledTime, setScheduledTime] = useState<string>(TIME_SLOTS[1]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{
    requestCode: string;
    e164: string;
    fullName: string;
  } | null>(null);
  const [appointmentDone, setAppointmentDone] = useState<{
    platformLabel: string;
    scheduledDate: string;
    scheduledTime: string;
    googleCalendarUrl: string | null;
  } | null>(null);

  const combinedName = `${firstName.trim()} ${lastName.trim()}`.trim();

  const buildWhatsAppUrl = () => {
    const cleanPhone = `${countryCode} ${phone.trim() || "(not shared)"}`;
    const lines = [
      "Hi Synthycon Team, I would like to connect for a demo / consultation.",
      `Name: ${combinedName || "-"}`,
      `Mail: ${email.trim() || "-"}`,
      `Phone: ${cleanPhone}`,
      `Clinic / Company: ${companyName.trim() || "-"}`,
      `Solution Needed: ${solutionType}`,
      entryMode === "schedule" || appointmentDone
        ? `Preferred Call: ${schedulePlatform === "zoom" ? "Zoom Meeting" : "Google Meet"} on ${scheduledDate} at ${scheduledTime} IST`
        : null,
      message.trim() ? `Message: ${message.trim()}` : null,
      submitted ? `Ref ID: ${submitted.requestCode}` : null,
    ].filter(Boolean);
    return `https://wa.me/${SYNTHYCON_WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const fullName = combinedName;
      const orgName = companyName.trim() || `${firstName.trim() || "Synthycon"} Workspace`;
      const isScheduleSubmit = entryMode === "schedule" || Boolean(submitted);

      const res = await fetch("/api/contact-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: isScheduleSubmit ? "schedule" : "submit",
          requestCode: submitted?.requestCode,
          name: fullName,
          email,
          countryCode,
          phone,
          role: solutionType,
          companyName: orgName,
          notes: message,
          source,
          ...(isScheduleSubmit
            ? {
                schedulePlatform,
                scheduledDate,
                scheduledTime,
                timezone: "IST (Asia/Kolkata)",
              }
            : {}),
        }),
      });

      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        requestCode?: string;
        e164?: string;
        platformLabel?: string;
        scheduledDate?: string;
        scheduledTime?: string;
        googleCalendarUrl?: string | null;
      };

      if (!res.ok || !json.success) {
        setError(json.error || "Please check your details and try again.");
        return;
      }

      setSubmitted({
        requestCode: json.requestCode || submitted?.requestCode || "DEM-SAVED",
        e164: json.e164 || `${countryCode}${phone}`,
        fullName,
      });

      if (isScheduleSubmit) {
        setAppointmentDone({
          platformLabel:
            json.platformLabel || (schedulePlatform === "zoom" ? "Zoom Meeting" : "Google Meet"),
          scheduledDate: json.scheduledDate || scheduledDate,
          scheduledTime: json.scheduledTime || scheduledTime,
          googleCalendarUrl: json.googleCalendarUrl ?? null,
        });
      }

      onSuccessComplete?.();
    } catch {
      setError("Network error submitting your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendWhatsApp = () => {
    setError(null);
    if (firstName.trim().length < 2) {
      setError("Please enter your first name before sending on WhatsApp.");
      return;
    }
    window.open(buildWhatsAppUrl(), "_blank", "noopener,noreferrer");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 rounded-3xl border border-gray-200 bg-white overflow-hidden shadow-2xl shadow-slate-900/10">
      {/* Left Branded Contact Information Panel with Background Synthycon Watermark */}
      <div
        className={`lg:col-span-5 relative flex flex-col justify-between overflow-hidden bg-gradient-to-br from-[#2E1065] via-[#4F46E5] to-[#0F766E] text-white text-left ${
          compact ? "p-6 sm:p-7" : "p-7 sm:p-9"
        }`}
      >
        <Image
          src="/brand/logos/synthycon-symbol-reverse.svg"
          alt=""
          width={260}
          height={260}
          aria-hidden="true"
          className="pointer-events-none select-none absolute -bottom-10 -left-10 w-60 h-60 opacity-[0.09] -rotate-12"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -right-14 h-52 w-52 rounded-full bg-rose-300/30"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-10 right-14 h-28 w-28 rounded-full bg-indigo-400/35 backdrop-blur-xs"
        />

        <div className="relative z-10 space-y-6">
          <div className="space-y-2">
            <h3 className="text-2xl sm:text-[26px] font-semibold tracking-tight text-white">
              {heading}
            </h3>
            <p className="text-xs sm:text-sm text-indigo-100/90 leading-relaxed max-w-xs">
              {subheading}
            </p>
          </div>

          <div className="space-y-4 pt-2 text-sm">
            <a
              href={buildWhatsAppUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3.5 text-white/95 hover:text-white transition-colors group"
            >
              <Phone className="w-4 h-4 text-rose-300 shrink-0" />
              <span className="font-medium underline-offset-4 group-hover:underline">
                +91 93304 83304
              </span>
              <span className="rounded-full bg-emerald-400/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-200">
                WhatsApp
              </span>
            </a>

            <a
              href="mailto:connect@synthycon.com"
              className="flex items-center gap-3.5 text-white/95 hover:text-white transition-colors group"
            >
              <Mail className="w-4 h-4 text-rose-300 shrink-0" />
              <span className="font-medium underline-offset-4 group-hover:underline">
                connect@synthycon.com
              </span>
            </a>

            <div className="flex items-center gap-3.5 text-white/90">
              <MapPin className="w-4 h-4 text-rose-300 shrink-0" />
              <span>Kolkata, West Bengal, India</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 pt-8 flex flex-wrap items-center gap-2.5 text-[11px] font-medium text-indigo-100">
          <span className="rounded-full bg-white/15 px-3 py-1 backdrop-blur-xs">
            Google Meet &amp; Zoom Ready
          </span>
          <span className="rounded-full bg-white/15 px-3 py-1 backdrop-blur-xs">
            0% WhatsApp Markup
          </span>
        </div>
      </div>

      {/* Right Panel: Direct 2-Option Selector (Schedule a Call vs Share Your Details) */}
      <div className={`lg:col-span-7 bg-white ${compact ? "p-6 sm:p-7" : "p-7 sm:p-9"}`}>
        {!submitted ? (
          <div className="space-y-5 text-left">
            {/* 2 Direct Mode Options Right Upfront */}
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-gray-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setEntryMode("schedule");
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2.5 px-3 text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
                  entryMode === "schedule"
                    ? "bg-white text-[#4F46E5] shadow-xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                <span>Schedule a Call</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEntryMode("details");
                  setError(null);
                }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2.5 px-3 text-xs sm:text-[13px] font-semibold transition-all cursor-pointer ${
                  entryMode === "details"
                    ? "bg-white text-[#071426] shadow-xs"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Share Your Details</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Google Meet / Zoom + Date + Time when in Schedule a Call mode */}
              {entryMode === "schedule" && (
                <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-3.5 space-y-3">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSchedulePlatform("google_meet")}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                        schedulePlatform === "google_meet"
                          ? "border-[#0F766E] bg-white text-[#0F766E] ring-1 ring-[#0F766E]"
                          : "border-gray-200 bg-white/70 text-gray-700 hover:bg-white"
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      Google Meet
                    </button>
                    <button
                      type="button"
                      onClick={() => setSchedulePlatform("zoom")}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
                        schedulePlatform === "zoom"
                          ? "border-[#4F46E5] bg-white text-[#4F46E5] ring-1 ring-[#4F46E5]"
                          : "border-gray-200 bg-white/70 text-gray-700 hover:bg-white"
                      }`}
                    >
                      <Video className="w-3.5 h-3.5" />
                      Zoom Meeting
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block">
                      <span className="text-[11px] font-semibold text-gray-600 flex items-center gap-1 mb-1">
                        <Calendar className="w-3 h-3" />
                        Date *
                      </span>
                      <input
                        type="date"
                        required
                        value={scheduledDate}
                        min={new Date().toISOString().slice(0, 10)}
                        onChange={(e) => setScheduledDate(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs sm:text-sm text-gray-900 focus:border-[#4F46E5] focus:outline-none"
                      />
                    </label>

                    <label className="block">
                      <span className="text-[11px] font-semibold text-gray-600 flex items-center gap-1 mb-1">
                        <Clock className="w-3 h-3" />
                        Time Slot (IST) *
                      </span>
                      <select
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                        className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs sm:text-sm text-gray-900 focus:border-[#4F46E5] focus:outline-none"
                      >
                        {TIME_SLOTS.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot} IST
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                </div>
              )}

              {/* Key Information Collected in Both Modes */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-semibold text-gray-700">First Name *</span>
                  <input
                    type="text"
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="James"
                    className="mt-1 w-full border-0 border-b border-gray-300 bg-transparent px-0 py-1.5 text-sm text-gray-950 placeholder:text-gray-400 focus:border-[#4F46E5] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-gray-700">Last Name</span>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="Smith"
                    className="mt-1 w-full border-0 border-b border-gray-300 bg-transparent px-0 py-1.5 text-sm text-gray-950 placeholder:text-gray-400 focus:border-[#4F46E5] focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-semibold text-gray-700">Mail *</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="eg. hello@yourclinic.com"
                    className="mt-1 w-full border-0 border-b border-gray-300 bg-transparent px-0 py-1.5 text-sm text-gray-950 placeholder:text-gray-400 focus:border-[#4F46E5] focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-gray-700">Phone *</span>
                  <div className="mt-1 flex items-center gap-1.5 border-b border-gray-300 focus-within:border-[#4F46E5]">
                    <select
                      aria-label="Country calling code"
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="bg-transparent py-1.5 text-xs font-semibold text-gray-800 focus:outline-none shrink-0"
                    >
                      {COUNTRY_CODES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="93304 83304"
                      className="w-full min-w-0 border-0 bg-transparent px-0 py-1.5 text-sm text-gray-950 placeholder:text-gray-400 focus:outline-none"
                    />
                  </div>
                </label>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-gray-700">Clinic or Business Name *</span>
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Neoclinic Specialty Centre"
                  className="mt-1 w-full border-0 border-b border-gray-300 bg-transparent px-0 py-1.5 text-sm text-gray-950 placeholder:text-gray-400 focus:border-[#4F46E5] focus:outline-none"
                />
              </label>

              <div className="space-y-2 pt-0.5">
                <span className="block text-xs font-semibold text-gray-800">
                  What solution do you need?
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {SOLUTION_OPTIONS.map((opt) => {
                    const selected = solutionType === opt;
                    return (
                      <label
                        key={opt}
                        className="flex items-center gap-1.5 text-xs text-gray-800 cursor-pointer"
                      >
                        <input
                          type="radio"
                          name={`solution-${source}`}
                          value={opt}
                          checked={selected}
                          onChange={() => setSolutionType(opt)}
                          className="h-3.5 w-3.5 accent-[#4F46E5] cursor-pointer"
                        />
                        <span className={selected ? "font-semibold text-[#4F46E5]" : ""}>
                          {opt}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="block">
                <span className="text-xs font-semibold text-gray-700">Message</span>
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Write your message.."
                  className="mt-1 w-full border-0 border-b border-gray-300 bg-transparent px-0 py-1.5 text-sm text-gray-950 placeholder:text-gray-400 focus:border-[#4F46E5] focus:outline-none resize-none"
                />
              </label>

              {error && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {error}
                </p>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleSendWhatsApp}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-4 py-3 text-xs sm:text-sm font-semibold text-emerald-950 transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4 text-emerald-600" />
                  <span>Send on WhatsApp</span>
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="synthycon-shimmer-btn inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 px-6 py-3 text-xs sm:text-sm font-semibold text-white shadow-md shadow-indigo-500/20 transition-colors cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {entryMode === "schedule" ? "Scheduling..." : "Sending..."}
                    </>
                  ) : (
                    <>
                      <span>
                        {entryMode === "schedule"
                          ? `Schedule ${schedulePlatform === "zoom" ? "Zoom" : "Google Meet"}`
                          : "Direct Submit & Mail Us"}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        ) : (
          <div className="space-y-5 text-left">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 flex items-start gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-mono text-[11px] font-semibold text-emerald-800">
                  {appointmentDone ? `APPOINTMENT CONFIRMED · ${submitted.requestCode}` : `MAILED & LOGGED · ${submitted.requestCode}`}
                </div>
                <h3 className="text-base font-semibold text-gray-950">
                  {appointmentDone
                    ? `${appointmentDone.platformLabel} scheduled for ${appointmentDone.scheduledDate} at ${appointmentDone.scheduledTime} IST.`
                    : `Thank you, ${submitted.fullName}! Our team received your details.`}
                </h3>
              </div>
            </div>

            {!appointmentDone ? (
              <form onSubmit={handleSubmit} className="rounded-2xl border border-gray-200 bg-gray-50/70 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-gray-950">
                    <Video className="w-4 h-4 text-[#4F46E5]" />
                    Want to also book a Google Meet or Zoom slot?
                  </div>
                  <span className="text-[11px] text-gray-500">IST</span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSchedulePlatform("google_meet")}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                      schedulePlatform === "google_meet"
                        ? "border-[#0F766E] bg-teal-50 text-[#0F766E] ring-1 ring-[#0F766E]"
                        : "border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    Google Meet
                  </button>
                  <button
                    type="button"
                    onClick={() => setSchedulePlatform("zoom")}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                      schedulePlatform === "zoom"
                        ? "border-[#4F46E5] bg-indigo-50 text-[#4F46E5] ring-1 ring-[#4F46E5]"
                        : "border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                    }`}
                  >
                    <Video className="w-3.5 h-3.5" />
                    Zoom Meeting
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider flex items-center gap-1 mb-1">
                      <Calendar className="w-3 h-3" />
                      Date
                    </span>
                    <input
                      type="date"
                      required
                      value={scheduledDate}
                      min={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#4F46E5] focus:outline-none"
                    />
                  </label>

                  <label className="block">
                    <span className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider flex items-center gap-1 mb-1">
                      <Clock className="w-3 h-3" />
                      Time (IST)
                    </span>
                    <select
                      value={scheduledTime}
                      onChange={(e) => setScheduledTime(e.target.value)}
                      className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 focus:border-[#4F46E5] focus:outline-none"
                    >
                      {TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot} IST
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {error && (
                  <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {error}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Confirming...
                      </>
                    ) : (
                      <>
                        <span>Confirm {schedulePlatform === "zoom" ? "Zoom" : "Google Meet"} Slot</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                  <a
                    href={buildWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-4 py-2.5 text-xs font-semibold text-emerald-900 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Send on WhatsApp
                  </a>
                </div>
              </form>
            ) : (
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 space-y-3">
                <div className="text-xs font-semibold text-[#4F46E5] uppercase tracking-wider">
                  {appointmentDone.platformLabel} Confirmation Sent
                </div>
                <p className="text-sm text-gray-700">
                  Invite details emailed to <strong>{email}</strong> and logged with our solutions desk.
                </p>
                <div className="flex flex-wrap gap-2.5 pt-1">
                  {appointmentDone.googleCalendarUrl && (
                    <a
                      href={appointmentDone.googleCalendarUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#071426] hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white transition-colors"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      Add to Google Calendar
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <a
                    href={buildWhatsAppUrl()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Ping on WhatsApp (+91 93304 83304)
                  </a>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
