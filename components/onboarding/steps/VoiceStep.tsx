"use client";

import { useState } from "react";
import { CheckCircle2, Mic2, PhoneForwarded, Sparkles } from "lucide-react";

const LANGUAGE_CHOICES = ["English", "Hindi", "Bengali", "Tamil", "Telugu", "Marathi", "Gujarati", "Kannada"];

const CARRIERS = [
  { id: "airtel", label: "Airtel", codePrefix: "**61*" },
  { id: "jio", label: "Jio", codePrefix: "*401*" },
  { id: "vi", label: "Vi (Vodafone Idea)", codePrefix: "**61*" },
  { id: "bsnl", label: "BSNL / Landline", codePrefix: "*21*" },
];

export function VoiceStep({
  clinicName,
  primaryPhone,
  initialVoice,
  onSave,
  onBack,
}: {
  clinicName: string;
  primaryPhone: string;
  initialVoice?: {
    bot_name?: string;
    enabled_languages?: string[];
    greeting_message?: string;
    forwarding_carrier?: string;
    receptionist_phone?: string;
  };
  onSave: (draftVoice: {
    bot_name: string;
    primary_language: string;
    enabled_languages: string[];
    greeting_message: string;
    forwarding_carrier: string;
    receptionist_phone: string;
  }) => void;
  onBack?: () => void;
}) {
  const [botName, setBotName] = useState(initialVoice?.bot_name || "Maya");
  const [enabledLangs, setEnabledLangs] = useState<string[]>(
    initialVoice?.enabled_languages?.length ? initialVoice.enabled_languages : ["English", "Hindi"]
  );
  const [carrier, setCarrier] = useState(initialVoice?.forwarding_carrier || "airtel");
  const [fallbackPhone, setFallbackPhone] = useState(initialVoice?.receptionist_phone || primaryPhone || "");
  const [greeting, setGreeting] = useState(
    initialVoice?.greeting_message ||
      `Namaste! Thank you for calling ${clinicName || "our clinic"}. I am ${initialVoice?.bot_name || "Maya"}, your clinic assistant. How may I book an appointment for you today?`
  );

  function toggleLang(lang: string) {
    setEnabledLangs((prev) => {
      if (prev.includes(lang)) {
        return prev.length > 1 ? prev.filter((l) => l !== lang) : prev;
      }
      return [...prev, lang];
    });
  }

  const activeCarrier = CARRIERS.find((c) => c.id === carrier) ?? CARRIERS[0];

  return (
    <div className="space-y-4">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Maya Voice AI · Auto-Configured
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Your AI Receptionist is ready
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          Pre-scripted from your clinic name and doctor schedules—just pick languages &amp; reception number.
        </p>
      </div>

      {/* Zero-Settings Auto-Preview Banner */}
      <div className="rounded-xl border border-[#18bfc5]/40 bg-teal-50/60 p-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F766E]">
            <Sparkles className="size-3.5" /> Auto-Built Greeting Preview
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
            <CheckCircle2 className="size-3.5" /> Doctor Schedules Linked
          </span>
        </div>
        <textarea
          rows={2}
          value={greeting}
          onChange={(e) => setGreeting(e.target.value)}
          className="w-full rounded-lg border border-teal-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#0F766E] focus:outline-none"
        />
      </div>

      {/* Languages */}
      <div>
        <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
          <Mic2 className="size-3.5 text-[#2E37A4]" /> Spoken Patient Languages (Auto-Switches Live)
        </span>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {LANGUAGE_CHOICES.map((lang) => {
            const active = enabledLangs.includes(lang);
            return (
              <button
                key={lang}
                type="button"
                onClick={() => toggleLang(lang)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer ${
                  active
                    ? "bg-[#2E37A4] text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                }`}
              >
                {lang}
              </button>
            );
          })}
        </div>
      </div>

      {/* Carrier + Escalation Number */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-semibold text-slate-700">Agent Persona Name</span>
          <input
            type="text"
            value={botName}
            onChange={(e) => setBotName(e.target.value)}
            className="mt-1 h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
          />
        </label>

        <label className="block">
          <span className="text-xs font-semibold text-slate-700">Human Transfer Desk Phone *</span>
          <input
            type="tel"
            value={fallbackPhone}
            onChange={(e) => setFallbackPhone(e.target.value)}
            placeholder="+91 98300 00000"
            className="mt-1 h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
          />
        </label>
      </div>

      {/* Carrier Smart Forwarding Preview */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-700">
          <PhoneForwarded className="size-4 text-[#2E37A4] shrink-0" />
          <span>
            Unanswered calls forward to {botName || "Maya"} ({activeCarrier.label}: <code className="font-mono font-bold text-slate-900">{activeCarrier.codePrefix}&lt;MayaNumber&gt;#</code>)
          </span>
        </div>
        <select
          value={carrier}
          onChange={(e) => setCarrier(e.target.value)}
          className="h-8 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
        >
          {CARRIERS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between pt-2">
        {onBack ? (
          <button type="button" onClick={onBack} className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer">
            ← Back
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={() =>
            onSave({
              bot_name: botName.trim() || "Maya",
              primary_language: enabledLangs[0] || "English",
              enabled_languages: enabledLangs,
              greeting_message: greeting.trim(),
              forwarding_carrier: carrier,
              receptionist_phone: fallbackPhone.trim() || primaryPhone,
            })
          }
          className="inline-flex h-11 items-center justify-center rounded-xl bg-[#2E37A4] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#242c8a] transition cursor-pointer"
        >
          Confirm Voice AI &amp; Continue →
        </button>
      </div>
    </div>
  );
}
