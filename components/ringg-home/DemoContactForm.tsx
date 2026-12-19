"use client";

import { useState } from "react";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Loader2,
  MessageCircle,
  Sparkles,
  Video,
} from "lucide-react";

const SYNTHYCON_WHATSAPP_NUMBER = "919330483304";

const ROLES = [
  "Founder / CEO",
  "Medical Director / Doctor",
  "Operations / Clinic Head",
  "Marketing / Growth Lead",
  "Other",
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
  heading = "Book a Demo or Talk to Solutions",
  subheading = "Submit directly for a tailored walkthrough, send details straight to our WhatsApp desk (+91 93304 83304), or book a Google Meet / Zoom slot right after.",
  compact = false,
  onSuccessComplete,
}: {
  source?: string;
  heading?: string;
  subheading?: string;
  compact?: boolean;
  onSuccessComplete?: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [countryCode, setCountryCode] = useState("+91");
  const [phone, setPhone] = useState("");
  const [role, setRole] = useState<string>(ROLES[0]);
  const [companyName, setCompanyName] = useState("");
  const [website, setWebsite] = useState("");
  const [notes, setNotes] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<{ requestCode: string; e164: string } | null>(null);

  // Appointment scheduling state (Google Meet / Zoom)
  const [schedulePlatform, setSchedulePlatform] = useState<"google_meet" | "zoom">("google_meet");
  const [scheduledDate, setScheduledDate] = useState<string>(nextBusinessDayIso);
  const [scheduledTime, setScheduledTime] = useState<string>(TIME_SLOTS[1]);
  const [scheduling, setScheduling] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const [appointmentDone, setAppointmentDone] = useState<{
    platformLabel: string;
    scheduledDate: string;
    scheduledTime: string;
    googleCalendarUrl: string | null;
  } | null>(null);

  const buildWhatsAppUrl = () => {
    const cleanPhone = `${countryCode} ${phone.trim() || "(not shared)"}`;
    const lines = [
      "Hi Synthycon Team, I would like to connect regarding a live solution walkthrough.",
      `Name: ${name.trim() || "-"}`,
      `Work Email: ${email.trim() || "-"}`,
      `Phone: ${cleanPhone}`,
      `Role: ${role}`,
      `Clinic / Company: ${companyName.trim() || "-"}`,
      website.trim() ? `Website: ${website.trim()}` : null,
      notes.trim() ? `Requirement: ${notes.trim()}` : null,
      submitted ? `Ref ID: ${submitted.requestCode}` : null,
    ].filter(Boolean);
    return `https://wa.me/${SYNTHYCON_WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  const handleDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/contact-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit",
          name,
          email,
          countryCode,
          phone,
          role,
          companyName,
          website,
          notes,
          source,
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        requestCode?: string;
        e164?: string;
      };
      if (!res.ok || !json.success) {
        setError(json.error || "Please check your details and try again.");
        return;
      }
      setSubmitted({
        requestCode: json.requestCode || "DEM-SAVED",
        e164: json.e164 || `${countryCode}${phone}`,
      });
      onSuccessComplete?.();
    } catch {
      setError("Network error submitting your request. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendWhatsApp = () => {
    setError(null);
    if (name.trim().length < 2 || companyName.trim().length < 2) {
      setError("Please enter at least your name and clinic/company before sending on WhatsApp.");
      return;
    }
    const url = buildWhatsAppUrl();
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const handleScheduleMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submitted) return;
    setScheduleError(null);
    setScheduling(true);
    try {
      const res = await fetch("/api/contact-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "schedule",
          requestCode: submitted.requestCode,
          name,
          email,
          countryCode,
          phone,
          role,
          companyName,
          website,
          notes,
          source,
          schedulePlatform,
          scheduledDate,
          scheduledTime,
          timezone: "IST (Asia/Kolkata)",
        }),
      });
      const json = (await res.json()) as {
        success?: boolean;
        error?: string;
        platformLabel?: string;
        scheduledDate?: string;
        scheduledTime?: string;
        googleCalendarUrl?: string | null;
      };
      if (!res.ok || !json.success) {
        setScheduleError(json.error || "Could not schedule meeting slot.");
        return;
      }
      setAppointmentDone({
        platformLabel: json.platformLabel || (schedulePlatform === "zoom" ? "Zoom Meeting" : "Google Meet"),
        scheduledDate: json.scheduledDate || scheduledDate,
        scheduledTime: json.scheduledTime || scheduledTime,
        googleCalendarUrl: json.googleCalendarUrl ?? null,
      });
    } catch {
      setScheduleError("Network error confirming your appointment.");
    } finally {
      setScheduling(false);
    }
  };

  if (submitted) {
    return (
      <div className="space-y-5">
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5 flex items-start gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          <div className="space-y-1 text-left">
            <div className="font-mono text-[11px] font-semibold text-emerald-800">
              SUBMITTED · {submitted.requestCode}
            </div>
            <h3 className="text-base font-semibold text-gray-950">
              Thanks, {name}! Your inquiry for {companyName} is logged.
            </h3>
            <p className="text-xs text-gray-600">
              You can now book an immediate 1-on-1 walkthrough over <strong>Google Meet</strong> or <strong>Zoom</strong> below, or send it directly on WhatsApp.
            </p>
          </div>
        </div>

        {!appointmentDone ? (
          <form onSubmit={handleScheduleMeeting} className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-gray-950">
                <Video className="w-4 h-4 text-[#4F46E5]" />
                Schedule an Appointment
              </div>
              <span className="text-[11px] text-gray-500">IST (Asia/Kolkata)</span>
            </div>

            {/* Platform Switch: Google Meet vs Zoom Meeting */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSchedulePlatform("google_meet")}
                className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all cursor-pointer ${
                  schedulePlatform === "google_meet"
                    ? "border-[#0F766E] bg-teal-50 text-[#0F766E] ring-1 ring-[#0F766E]"
                    : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100"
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
                    : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100"
                }`}
              >
                <Video className="w-3.5 h-3.5" />
                Zoom Meeting
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-left">
                <span className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider flex items-center gap-1 mb-1">
                  <Calendar className="w-3 h-3" />
                  Preferred Date
                </span>
                <input
                  type="date"
                  required
                  value={scheduledDate}
                  min={new Date().toISOString().slice(0, 10)}
                  onChange={(e) => setScheduledDate(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
              </label>

              <label className="block text-left">
                <span className="text-[11px] font-semibold text-gray-600 uppercase tracking-wider flex items-center gap-1 mb-1">
                  <Clock className="w-3 h-3" />
                  Time Slot (IST)
                </span>
                <select
                  value={scheduledTime}
                  onChange={(e) => setScheduledTime(e.target.value)}
                  className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 focus:border-[#0F766E] focus:bg-white focus:outline-none"
                >
                  {TIME_SLOTS.map((slot) => (
                    <option key={slot} value={slot}>
                      {slot} IST
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {scheduleError && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {scheduleError}
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                disabled={scheduling}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
              >
                {scheduling ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Confirming Slot...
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
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-4 py-2.5 text-xs font-semibold text-emerald-900 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Send on WhatsApp
              </a>
            </div>
          </form>
        ) : (
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/60 p-5 text-left space-y-3">
            <div className="text-xs font-semibold text-[#4F46E5] uppercase tracking-wider">
              {appointmentDone.platformLabel} Scheduled
            </div>
            <p className="text-sm font-medium text-gray-900">
              {appointmentDone.scheduledDate} at {appointmentDone.scheduledTime} IST — Confirmation emailed to {email}.
            </p>
            <div className="flex flex-wrap gap-2.5 pt-1">
              {appointmentDone.googleCalendarUrl && (
                <a
                  href={appointmentDone.googleCalendarUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#071426] hover:bg-slate-800 px-4 py-2 text-xs font-semibold text-white transition-colors"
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
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-white hover:bg-emerald-50 px-4 py-2 text-xs font-semibold text-emerald-900 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Ping on WhatsApp (+91 93304 83304)
              </a>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={compact ? "space-y-4" : "space-y-5"}>
      <div className="space-y-1.5 text-left">
        <div className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
          <Sparkles className="w-3 h-3" />
          Solutions &amp; Live Demo Desk
        </div>
        <h3 className={compact ? "text-lg font-semibold text-gray-950" : "text-xl sm:text-2xl font-semibold tracking-tight text-gray-950"}>
          {heading}
        </h3>
        <p className="text-xs sm:text-[13px] text-gray-600 leading-relaxed">
          {subheading}
        </p>
      </div>

      <form onSubmit={handleDirectSubmit} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            aria-label="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name *"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
          />
          <input
            type="email"
            required
            aria-label="Work Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Work Email *"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex gap-1.5">
            <select
              aria-label="Country calling code"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className="rounded-xl border border-gray-200 bg-gray-50 px-2 py-2.5 text-xs font-semibold text-gray-800 focus:border-[#0F766E] focus:outline-none shrink-0"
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
              aria-label="Phone or WhatsApp Number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Phone / WhatsApp *"
              className="w-full min-w-0 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
            />
          </div>

          <select
            aria-label="Your Role"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
          >
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            aria-label="Clinic or Company Name"
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            placeholder="Clinic / Company Name *"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
          />
          <input
            type="text"
            aria-label="Company Website"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            placeholder="Website (optional)"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none"
          />
        </div>

        {!compact && (
          <textarea
            rows={2}
            aria-label="What would you like to automate?"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Monthly walk-ins/calls, languages, or workflow goals (optional)"
            className="w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-sm text-gray-900 placeholder:text-gray-500 focus:border-[#0F766E] focus:bg-white focus:ring-2 focus:ring-[#0F766E]/20 focus:outline-none resize-none"
          />
        )}

        {error && (
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 text-left">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="submit"
            disabled={submitting}
            className="synthycon-shimmer-btn inline-flex items-center justify-center gap-2 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] disabled:opacity-60 px-5 py-3 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Submitting...
              </>
            ) : (
              <>
                <span>Direct Submit</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleSendWhatsApp}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 px-5 py-3 text-xs sm:text-sm font-semibold text-emerald-950 transition-colors cursor-pointer"
          >
            <MessageCircle className="w-4 h-4 text-emerald-600" />
            <span>Send on WhatsApp</span>
          </button>
        </div>

        <p className="text-[11px] text-gray-500 text-center">
          After submitting, pick a <strong>Google Meet</strong> or <strong>Zoom Meeting</strong> walkthrough slot instantly.
        </p>
      </form>
    </div>
  );
}
