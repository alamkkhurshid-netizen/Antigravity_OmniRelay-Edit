"use client";

import { useEffect, useRef, useState } from "react";
import { Check, CheckCircle2, Copy, Mic2, PhoneForwarded, RotateCcw, Sparkles, Square, Volume2 } from "lucide-react";
import { DEFAULT_SHARED_PLIVO_DID, sanitizeClinicVirtualDid } from "@/lib/voice/forwarding";

const LANGUAGE_CHOICES = ["English", "Hindi", "Bengali", "Tamil", "Telugu", "Marathi", "Gujarati", "Kannada"];

const CARRIERS = [
  { id: "airtel", label: "Airtel", codePrefix: "**61*", suffix: "#", deactivate: "##61#" },
  { id: "jio", label: "Jio", codePrefix: "*401*", suffix: "", deactivate: "*402" },
  { id: "vi", label: "Vi (Vodafone Idea)", codePrefix: "**61*", suffix: "#", deactivate: "##61#" },
  { id: "bsnl", label: "BSNL / Landline", codePrefix: "*21*", suffix: "#", deactivate: "##21#" },
];

const SPEECH_LANG_MAP: Record<string, string> = {
  English: "en-IN",
  Hindi: "hi-IN",
  Bengali: "bn-IN",
  Tamil: "ta-IN",
  Telugu: "te-IN",
  Marathi: "mr-IN",
  Gujarati: "gu-IN",
  Kannada: "kn-IN",
};

function buildDefaultGreeting(clinicName: string, botName: string) {
  return `Namaste! Thank you for calling ${clinicName || "our clinic"}. I am ${botName || "Maya"}, your automated clinic assistant. How may I book an appointment for you today?`;
}

export function VoiceStep({
  clinicName,
  primaryPhone,
  assignedVirtualNumber,
  initialVoice,
  onSave,
  onBack,
}: {
  clinicName: string;
  primaryPhone: string;
  assignedVirtualNumber?: string | null;
  initialVoice?: {
    bot_name?: string;
    preset?: "maya_female" | "aarav_male";
    voice_id?: string;
    enabled_languages?: string[];
    greeting_message?: string;
    forwarding_carrier?: string;
    receptionist_phone?: string;
    forwarding_phone_number?: string;
  };
  onSave: (draftVoice: {
    bot_name: string;
    preset: "maya_female" | "aarav_male";
    voice_id: string;
    primary_language: string;
    enabled_languages: string[];
    greeting_message: string;
    forwarding_carrier: string;
    receptionist_phone: string;
    forwarding_phone_number: string;
  }) => void;
  onBack?: () => void;
}) {
  const [botName, setBotName] = useState(initialVoice?.bot_name || "Maya");
  const [voicePreset, setVoicePreset] = useState<"maya_female" | "aarav_male">(
    initialVoice?.preset === "aarav_male" || initialVoice?.bot_name === "Aarav" ? "aarav_male" : "maya_female"
  );
  const [enabledLangs, setEnabledLangs] = useState<string[]>(
    initialVoice?.enabled_languages?.length ? initialVoice.enabled_languages : ["English", "Hindi"]
  );
  const [carrier, setCarrier] = useState(initialVoice?.forwarding_carrier || "airtel");
  const [fallbackPhone, setFallbackPhone] = useState(initialVoice?.receptionist_phone || primaryPhone || "");
  const [clinicInboundPhone, setClinicInboundPhone] = useState(
    initialVoice?.forwarding_phone_number || primaryPhone || ""
  );
  const [customGreeting, setCustomGreeting] = useState<string | null>(() => {
    const initial = initialVoice?.greeting_message?.trim();
    if (!initial) return null;
    return initial === buildDefaultGreeting(clinicName, initialVoice?.bot_name || "Maya")
      ? null
      : initial;
  });
  const greeting = customGreeting ?? buildDefaultGreeting(clinicName, botName);

  const [playingSample, setPlayingSample] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [sampleStatus, setSampleStatus] = useState("");
  const [copied, setCopied] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      audioRef.current?.pause();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  function toggleLang(lang: string) {
    setEnabledLangs((prev) => {
      if (prev.includes(lang)) {
        return prev.length > 1 ? prev.filter((l) => l !== lang) : prev;
      }
      return [...prev, lang];
    });
  }

  function stopSample() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingSample(false);
  }

  async function playSampleVoice() {
    if (playingSample) {
      stopSample();
      return;
    }

    setSampleLoading(true);
    setSampleStatus("");
    try {
      const res = await fetch("/api/onboarding/voice-preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: greeting,
          language: enabledLangs[0] || "English",
          preset: voicePreset,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        audioDataUrl?: string | null;
        engine?: string;
        error?: string;
      };

      if (!res.ok) {
        setSampleStatus(json.error || "Could not load voice sample.");
        setSampleLoading(false);
        return;
      }

      if (json.audioDataUrl) {
        const audio = new Audio(json.audioDataUrl);
        audioRef.current = audio;
        audio.onended = () => setPlayingSample(false);
        audio.onerror = () => {
          setPlayingSample(false);
          setSampleStatus("Could not play audio clip.");
        };
        setPlayingSample(true);
        const speakerLabel = voicePreset === "aarav_male" ? "Aarav" : "Maya";
        setSampleStatus(
          json.engine === "cartesia" ? `Playing live ${speakerLabel} Sonic-3 voice…` : `Playing ${speakerLabel} Sarvam Indian voice…`
        );
        await audio.play();
        setSampleLoading(false);
        return;
      }

      // Clean browser speech synthesis fallback
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(greeting);
        utter.lang = SPEECH_LANG_MAP[enabledLangs[0]] || "en-IN";
        utter.rate = 1.02;
        utter.onend = () => setPlayingSample(false);
        setPlayingSample(true);
        setSampleStatus("Playing browser speech preview…");
        window.speechSynthesis.speak(utter);
      } else {
        setSampleStatus(json.error || "Audio preview unavailable in this browser.");
      }
    } catch {
      setSampleStatus("Could not load voice sample.");
    } finally {
      setSampleLoading(false);
    }
  }

  const activeCarrier = CARRIERS.find((c) => c.id === carrier) ?? CARRIERS[0];
  const cleanAssignedDid = sanitizeClinicVirtualDid(assignedVirtualNumber) || DEFAULT_SHARED_PLIVO_DID;
  const isDedicatedDid = cleanAssignedDid !== DEFAULT_SHARED_PLIVO_DID;
  const dialCode = `${activeCarrier.codePrefix}${cleanAssignedDid}${activeCarrier.suffix}`;
  const deactivateCode = activeCarrier.deactivate;

  return (
    <div className="space-y-4">
      <div>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0F766E]">
          Maya Voice AI · Auto-Configured
        </span>
        <h2 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">
          Hear &amp; confirm your AI Receptionist
        </h2>
        <p className="mt-1 text-xs sm:text-sm text-slate-500">
          Automatically set up with <b className="text-slate-700">{clinicName || "your clinic"}</b>&apos;s doctor schedules. Listen to a live patient greeting below.
        </p>
      </div>

      {/* Greeting Preview + Real Audio Sample Player */}
      <div className="rounded-xl border border-[#18bfc5]/40 bg-teal-50/60 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F766E]">
            <Sparkles className="size-3.5" /> Spoken Greeting ({clinicName || "Clinic"})
          </span>
          <div className="flex items-center gap-2">
            {customGreeting !== null && (
              <button
                type="button"
                onClick={() => setCustomGreeting(null)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="size-3" /> Reset
              </button>
            )}
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="size-3.5" /> Doctors Linked
            </span>
          </div>
        </div>

        <textarea
          rows={2}
          maxLength={320}
          value={greeting}
          onChange={(e) => setCustomGreeting(e.target.value)}
          className="w-full rounded-lg border border-teal-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-[#0F766E] focus:outline-none"
        />

        {/* Sample Voice Selector + Live Audio Preview Button */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1.5">
            {[
              { id: "maya_female" as const, label: "Female · Maya" },
              { id: "aarav_male" as const, label: "Male · Aarav" },
            ].map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => {
                  setVoicePreset(v.id);
                  if (customGreeting === null && botName === (v.id === "aarav_male" ? "Maya" : "Aarav")) {
                    setBotName(v.id === "aarav_male" ? "Aarav" : "Maya");
                  }
                }}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  voicePreset === v.id
                    ? "bg-[#0F766E] text-white"
                    : "bg-white border border-teal-200 text-slate-700 hover:bg-teal-50"
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => void playSampleVoice()}
            disabled={sampleLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2E37A4] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-[#242c8a] transition cursor-pointer disabled:opacity-60"
          >
            {playingSample ? (
              <>
                <Square className="size-3 fill-current" /> Stop Preview
              </>
            ) : (
              <>
                <Volume2 className="size-3.5" /> {sampleLoading ? "Generating…" : "Hear Sample Voice"}
              </>
            )}
          </button>
        </div>
        {sampleStatus && <p className="text-[11px] font-medium text-[#0F766E]">{sampleStatus}</p>}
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

      {/* Clinic Number to Forward + Human Transfer Number */}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="text-xs font-semibold text-slate-700">Clinic Number Forwarding to AI *</span>
          <input
            type="tel"
            value={clinicInboundPhone}
            onChange={(e) => setClinicInboundPhone(e.target.value)}
            placeholder="Clinic reception mobile / landline"
            className="mt-1 h-9 w-full rounded-xl border border-slate-300 bg-white px-3 text-xs text-slate-900"
          />
          <span className="mt-0.5 block text-[10px] text-slate-400">
            Calls forwarded from this number route straight to {clinicName || "your clinic"}.
          </span>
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
          <span className="mt-0.5 block text-[10px] text-slate-400">
            Used if a patient asks to speak to your front desk.
          </span>
        </label>
      </div>

      {/* Call Forwarding Activation Info (Plivo Shared DID 08031008500 or Dedicated VMN) */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/90 p-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-800">
            <PhoneForwarded className="size-4 text-[#2E37A4] shrink-0" />
            <span>
              {isDedicatedDid ? "Dedicated Clinic AI Line:" : "SynthyCon Plivo Line:"}{" "}
              <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[#2E37A4] border border-slate-200">
                {cleanAssignedDid}
              </code>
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

        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs">
          <span className="text-slate-600">
            Dial on <b className="text-slate-900">{clinicInboundPhone || "your clinic phone"}</b>:{" "}
            <code className="font-mono font-bold text-[#2E37A4]">{dialCode}</code>
            <span className="ml-2 text-[10px] text-slate-400">(Cancel: {deactivateCode})</span>
          </span>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(dialCode);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            }}
            className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#0F766E] hover:underline cursor-pointer"
          >
            {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
            {copied ? "Copied" : "Copy"}
          </button>
        </div>

        <p className="text-[11px] text-slate-500 leading-relaxed">
          {carrier === "jio"
            ? `Jio / iPhone note: If *401*${cleanAssignedDid} returns "Call forwarding service not successful", turn Wi-Fi Calling OFF temporarily or try *401*${cleanAssignedDid.replace(/^0/, "")}, or set it in Phone App -> Settings -> Call Forwarding -> Always -> ${cleanAssignedDid}. `
            : carrier === "bsnl"
              ? `Forwards incoming calls on ${clinicInboundPhone || "your BSNL line"} to SynthyCon Plivo (${cleanAssignedDid}) -> Maya answers as ${clinicName || "your clinic"}. If dialer code fails on iPhone/VoLTE, use Phone -> Settings -> Call Forwarding -> ${cleanAssignedDid}. `
              : `Forwards unanswered calls on ${clinicInboundPhone || "your clinic SIM"} to SynthyCon Plivo (${cleanAssignedDid}) -> Maya answers as ${clinicName || "your clinic"}. If dialer MMI says "service not successful", turn Wi-Fi Calling OFF temporarily or set it in Phone -> Settings -> Call Forwarding -> ${cleanAssignedDid}. `}
          {!isDedicatedDid &&
            ` Ensure "Clinic Number Forwarding to AI" matches the SIM forwarding to ${cleanAssignedDid} for exact clinic routing.`}
        </p>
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
          onClick={() => {
            stopSample();
            const chosenVoiceId =
              voicePreset === "aarav_male" ? "694f9389-aac1-45b6-b726-9d9369183238" : "47f3bbb1-2085-4f86-9955-261529f51946";
            onSave({
              bot_name: botName.trim() || (voicePreset === "aarav_male" ? "Aarav" : "Maya"),
              preset: voicePreset,
              voice_id: chosenVoiceId,
              primary_language: enabledLangs[0] || "English",
              enabled_languages: enabledLangs,
              greeting_message: greeting.trim(),
              forwarding_carrier: carrier,
              receptionist_phone: fallbackPhone.trim() || primaryPhone,
              forwarding_phone_number: clinicInboundPhone.trim() || primaryPhone,
            });
          }}
          className="inline-flex h-11 items-center justify-center rounded-xl bg-[#2E37A4] px-6 text-sm font-semibold text-white shadow-sm hover:bg-[#242c8a] transition cursor-pointer"
        >
          Confirm Voice AI &amp; Continue →
        </button>
      </div>
    </div>
  );
}
