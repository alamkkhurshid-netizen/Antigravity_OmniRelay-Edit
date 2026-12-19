"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileText,
  Lock,
  MessageCircle,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  Volume2,
} from "lucide-react";
import { CountryFlagSvg } from "@/components/ringg-home/CountryFlagSvg";

type SandboxMode = "standard" | "custom_clinic" | "custom_business";
type SandboxVertical = "healthcare" | "hospitality" | "retail";

type ChallengeState = {
  token: string;
  question: string;
  turnstileSiteKey: string | null;
};

type DemoResult = {
  ok: boolean;
  verified: boolean;
  callDispatched: boolean;
  callSid?: string | null;
  fallbackReason?: string | null;
  carePassUrl: string;
  whatsappDelivered?: boolean;
  businessName: string;
  doctorName?: string | null;
  vertical: string;
  workflowGoal?: string | null;
  mode: SandboxMode;
};

const STANDARD_CLINIC = "Aurelia Medicity";
const STANDARD_DOCTOR = "Dr. Aarav Sengupta (MD)";

const PATIENT_STAGES = [
  { id: "voice", label: "Voice AI Call (EN / HI / BN)", icon: PhoneCall },
  { id: "wa", label: "WhatsApp Confirmation", icon: MessageCircle },
  { id: "remind", label: "24h & 2h OPD Reminders", icon: CalendarClock },
  { id: "rx", label: "2-Page Digital Rx", icon: FileText },
  { id: "pass", label: "Care Pass & Pill Alarms", icon: Sparkles },
  { id: "review", label: "5★ Feedback Guard", icon: Star },
];

export function PatientExperienceSandbox({
  surface = "clinic",
  initialPhone = "",
  initialCountryCode = "+91",
}: {
  surface?: "home" | "clinic";
  initialPhone?: string;
  initialCountryCode?: string;
}) {
  const [homeTab, setHomeTab] = useState<"clinic_flagship" | "custom_workflow">(
    "clinic_flagship"
  );
  const [clinicMode, setClinicMode] = useState<"standard" | "custom">("standard");
  const [vertical, setVertical] = useState<SandboxVertical>("hospitality");
  const [businessName, setBusinessName] = useState("");
  const [doctorName, setDoctorName] = useState("");
  const [workflowGoal, setWorkflowGoal] = useState("");
  const [countryCode, setCountryCode] = useState(initialCountryCode);
  const [phone, setPhone] = useState(initialPhone);
  const [visitorName, setVisitorName] = useState("");
  const [honeypot, setHoneypot] = useState("");

  // Anti-bot challenge state
  const [challenge, setChallenge] = useState<ChallengeState | null>(null);
  const [challengeAnswer, setChallengeAnswer] = useState("");

  // OTP Verification + Execution state
  const [step, setStep] = useState<"input" | "otp" | "done">("input");
  const [challengeId, setChallengeId] = useState("");
  const [maskedPhone, setMaskedPhone] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<DemoResult | null>(null);
  const [speakingSample, setSpeakingSample] = useState(false);

  async function refreshChallenge() {
    try {
      const res = await fetch("/api/sandbox/challenge", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as ChallengeState;
        setChallenge(data);
        setChallengeAnswer("");
      }
    } catch {
      // Non-blocking
    }
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/sandbox/challenge", { cache: "no-store" })
      .then((res) => (res.ok ? (res.json() as Promise<ChallengeState>) : null))
      .then((data) => {
        if (!cancelled && data) {
          setChallenge(data);
          setChallengeAnswer("");
        }
      })
      .catch(() => {
        // Non-blocking
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const effectiveMode: SandboxMode =
    surface === "home" && homeTab === "custom_workflow"
      ? "custom_business"
      : clinicMode === "custom"
      ? "custom_clinic"
      : "standard";

  const previewClinicName = useMemo(() => {
    if (effectiveMode === "standard") return STANDARD_CLINIC;
    return businessName.trim() || (effectiveMode === "custom_clinic" ? "Your Clinic" : "Your Business");
  }, [effectiveMode, businessName]);

  const previewDoctorName = useMemo(() => {
    if (effectiveMode === "standard") return STANDARD_DOCTOR;
    if (effectiveMode === "custom_clinic") return doctorName.trim() || "Dr. Sharma";
    return null;
  }, [effectiveMode, doctorName]);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!phone.trim()) {
      setError("Enter your active 10-digit WhatsApp + Call mobile number.");
      return;
    }
    if (effectiveMode === "custom_clinic" && !businessName.trim()) {
      setError("Enter your Clinic Name to customize the voice call.");
      return;
    }
    if (effectiveMode === "custom_business" && !businessName.trim()) {
      setError("Enter your Business Name to customize the workflow demo.");
      return;
    }
    if (!challenge?.turnstileSiteKey && !challengeAnswer.trim()) {
      setError("Solve the quick human security check first.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/sandbox/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          phone,
          countryCode,
          mode: effectiveMode,
          vertical: effectiveMode === "custom_business" ? vertical : "healthcare",
          businessName: effectiveMode === "standard" ? STANDARD_CLINIC : businessName.trim(),
          doctorName:
            effectiveMode === "standard"
              ? STANDARD_DOCTOR
              : effectiveMode === "custom_clinic"
              ? doctorName.trim() || STANDARD_DOCTOR
              : null,
          workflowGoal: effectiveMode === "custom_business" ? workflowGoal.trim() : null,
          challengeToken: challenge?.token,
          challengeAnswer,
          company_website: honeypot,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        error?: string;
        challengeId?: string;
        maskedPhone?: string;
      };
      if (!res.ok || !json.ok || !json.challengeId) {
        setError(json.error || "Could not send WhatsApp verification code.");
        await refreshChallenge();
        return;
      }
      setChallengeId(json.challengeId);
      setMaskedPhone(json.maskedPhone || phone);
      setStep("otp");
    } catch {
      setError("Network error while sending WhatsApp code. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyAndLaunch(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError("Enter the 6-digit code sent to your WhatsApp.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/sandbox/live-demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId,
          otpCode: otpCode.trim(),
          phone,
          countryCode,
          visitorName: visitorName.trim() || "Guest",
        }),
      });
      const json = (await res.json()) as DemoResult & { error?: string };
      if (!res.ok || !json.ok) {
        setError(json.error || "Verification failed.");
        return;
      }
      setResult(json);
      setStep("done");
    } catch {
      setError("Network error verifying your demo.");
    } finally {
      setBusy(false);
    }
  }

  function playBrowserSample() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    if (speakingSample) {
      setSpeakingSample(false);
      return;
    }
    const text =
      effectiveMode === "custom_business"
        ? `Hello! Welcome to ${previewClinicName}, powered by Synthycon AI. This is a live custom workflow demonstration. You can ask to book an appointment, check order status, or switch effortlessly between English, Hindi, and Bengali.`
        : `Hello! This is Maya, your AI receptionist at ${previewClinicName}. Your appointment confirmation with ${previewDoctorName || STANDARD_DOCTOR} and your Synthycon Care Pass with sample Digital Prescription are ready on WhatsApp.`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-IN";
    utter.rate = 0.98;
    utter.onend = () => setSpeakingSample(false);
    utter.onerror = () => setSpeakingSample(false);
    setSpeakingSample(true);
    window.speechSynthesis.speak(utter);
  }

  const instantCarePassHref = useMemo(() => {
    const sp = new URLSearchParams({
      demo: "1",
      clinic: previewClinicName,
      doctor: previewDoctorName || STANDARD_DOCTOR,
      vertical: effectiveMode === "custom_business" ? vertical : "healthcare",
    });
    if (workflowGoal.trim()) sp.set("goal", workflowGoal.trim());
    if (visitorName.trim()) sp.set("name", visitorName.trim());
    return `/patient?${sp.toString()}`;
  }, [previewClinicName, previewDoctorName, effectiveMode, vertical, workflowGoal, visitorName]);

  const fallbackBanner = (reason?: string | null) => {
    if (!reason) return null;
    if (reason === "global_browser_preview") {
      return "Worldwide WhatsApp Verified! Direct PSTN demo calling currently routes via India (+91 primary) — your Care Pass WhatsApp link and instant cached browser voice preview are unlocked below!";
    }
    if (reason === "already_used") {
      return "Your mobile number already used its 1 complimentary live voice call — instant Care Pass & browser audio preview are unlocked below at zero wait!";
    }
    if (reason === "dnd_blocked") {
      return "Your mobile number is registered on TRAI NDNC DND, so automated outbound calling is paused by regulation — your interactive Care Pass & browser demo are ready below!";
    }
    return "Live voice lines reached today's sandbox limit — explore the full WhatsApp Care Pass & Digital Rx interactively below!";
  };

  const isDark = surface === "clinic";

  return (
    <div
      id="live-sandbox"
      className={`relative rounded-3xl border p-5 sm:p-6 shadow-2xl ${
        isDark
          ? "bg-[#0B1F3A]/95 border-white/15 text-white"
          : "bg-white border-slate-200 text-slate-900"
      }`}
    >
      {/* Top Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 border-b border-current/10">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse" />
          <span
            className={`text-[11px] font-extrabold uppercase tracking-wider ${
              isDark ? "text-[#18bfc5]" : "text-[#087fb9]"
            }`}
          >
            Live Interactive Experience Sandbox
          </span>
        </div>
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
            isDark
              ? "bg-white/10 text-slate-200"
              : "bg-emerald-50 text-emerald-800 border border-emerald-200"
          }`}
        >
          <Lock className="w-3 h-3" />
          WhatsApp-Verified · 1 Free Call / Number
        </span>
      </div>

      {/* Main Page Mode Tabs (Flagship Clinic vs Custom Domain Workflow) */}
      {surface === "home" ? (
        <div className="mt-3.5 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setHomeTab("clinic_flagship");
              setError("");
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition ${
              homeTab === "clinic_flagship"
                ? "bg-white text-[#0B1F3A] shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Stethoscope className="w-3.5 h-3.5 text-[#087fb9]" />
            <span>Clinic Voice Flagship</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setHomeTab("custom_workflow");
              setError("");
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 px-2 text-xs font-bold transition ${
              homeTab === "custom_workflow"
                ? "bg-white text-[#0B1F3A] shadow-sm"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Building2 className="w-3.5 h-3.5 text-[#F97316]" />
            <span>Custom Business Flow</span>
          </button>
        </div>
      ) : null}

      {/* Standard Preset vs Custom Toggle for Clinic Flow */}
      {effectiveMode !== "custom_business" && step === "input" && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setClinicMode("standard");
              setError("");
            }}
            className={`rounded-xl border px-3 py-2 text-left transition ${
              clinicMode === "standard"
                ? isDark
                  ? "border-[#18bfc5] bg-[#18bfc5]/15"
                  : "border-[#087fb9] bg-[#087fb9]/5"
                : isDark
                ? "border-white/10 bg-white/5 opacity-75 hover:opacity-100"
                : "border-slate-200 bg-slate-50 opacity-80 hover:opacity-100"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-extrabold">{STANDARD_CLINIC}</span>
              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">
                Cached Preset
              </span>
            </div>
            <div className={`text-[10px] mt-0.5 ${isDark ? "text-slate-300" : "text-slate-500"}`}>
              {STANDARD_DOCTOR} · Instant low-latency flow
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setClinicMode("custom");
              setError("");
            }}
            className={`rounded-xl border px-3 py-2 text-left transition ${
              clinicMode === "custom"
                ? isDark
                  ? "border-[#FB923C] bg-[#F97316]/15"
                  : "border-[#F97316] bg-[#F97316]/5"
                : isDark
                ? "border-white/10 bg-white/5 opacity-75 hover:opacity-100"
                : "border-slate-200 bg-slate-50 opacity-80 hover:opacity-100"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <span className="text-[11px] font-extrabold">Your Own Clinic</span>
              <span className="rounded bg-[#F97316]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#FB923C]">
                Custom
              </span>
            </div>
            <div className={`text-[10px] mt-0.5 ${isDark ? "text-slate-300" : "text-slate-500"}`}>
              Enter Clinic &amp; Doctor name live
            </div>
          </button>
        </div>
      )}

      {/* 6-Stage Loop Visual Map */}
      <div className="mt-3.5 grid grid-cols-3 gap-1.5">
        {PATIENT_STAGES.map((stage, i) => {
          const Icon = stage.icon;
          const active =
            step === "done" &&
            (result?.callDispatched || stage.id !== "voice");
          return (
            <div
              key={stage.id}
              className={`rounded-xl px-2 py-1.5 border text-[10px] flex items-center gap-1.5 ${
                active
                  ? isDark
                    ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-200"
                    : "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : isDark
                  ? "bg-white/[0.04] border-white/10 text-slate-300"
                  : "bg-slate-50 border-slate-200/70 text-slate-600"
              }`}
            >
              <Icon className="w-3 h-3 shrink-0 text-[#18bfc5]" />
              <span className="truncate font-semibold">
                {i + 1}. {stage.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Step 1: Inputs & Anti-Bot Protection */}
      {step === "input" && (
        <form onSubmit={handleRequestOtp} className="mt-4 space-y-2.5">
          {/* Honeypot field hidden from human visitors */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
            aria-hidden="true"
            className="hidden"
            name="company_website"
          />

          {effectiveMode === "custom_clinic" && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Your Clinic Name *"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                maxLength={60}
                className={`w-full rounded-xl border px-3 py-2 text-xs font-medium outline-none ${
                  isDark
                    ? "bg-[#071426] border-white/15 text-white placeholder:text-slate-400 focus:border-[#18bfc5]"
                    : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-[#087fb9]"
                }`}
              />
              <input
                type="text"
                placeholder="Sample Doctor Name"
                value={doctorName}
                onChange={(e) => setDoctorName(e.target.value)}
                maxLength={60}
                className={`w-full rounded-xl border px-3 py-2 text-xs font-medium outline-none ${
                  isDark
                    ? "bg-[#071426] border-white/15 text-white placeholder:text-slate-400 focus:border-[#18bfc5]"
                    : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-[#087fb9]"
                }`}
              />
            </div>
          )}

          {effectiveMode === "custom_business" && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={vertical}
                  onChange={(e) => setVertical(e.target.value as SandboxVertical)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#087fb9]"
                >
                  <option value="hospitality">Hotels &amp; Restaurants</option>
                  <option value="retail">Retail, Salons &amp; D2C</option>
                  <option value="healthcare">Clinics &amp; Diagnostics</option>
                </select>
                <input
                  type="text"
                  placeholder="Your Business Name *"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  maxLength={60}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#087fb9]"
                />
              </div>
              <input
                type="text"
                placeholder="Workflow Goal (e.g., Table booking, order status & WhatsApp confirmations)"
                value={workflowGoal}
                onChange={(e) => setWorkflowGoal(e.target.value)}
                maxLength={120}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 placeholder:text-slate-400 outline-none focus:border-[#087fb9]"
              />
            </div>
          )}

          <div className="grid sm:grid-cols-[1.35fr_0.65fr] gap-2">
            <div className="flex gap-1.5">
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-2.5 shrink-0 ${
                  isDark
                    ? "bg-[#071426] border-white/20 text-white"
                    : "bg-slate-50 border-slate-300 text-slate-900"
                }`}
              >
                <CountryFlagSvg code={countryCode} />
                <select
                  aria-label="Country code"
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="bg-transparent text-xs font-semibold outline-none cursor-pointer"
                >
                  <option value="+91" className="text-slate-900">+91</option>
                  <option value="+1" className="text-slate-900">+1</option>
                  <option value="+44" className="text-slate-900">+44</option>
                  <option value="+971" className="text-slate-900">+971</option>
                  <option value="+880" className="text-slate-900">+880</option>
                  <option value="+65" className="text-slate-900">+65</option>
                  <option value="+61" className="text-slate-900">+61</option>
                </select>
              </div>
              <input
                type="tel"
                inputMode="tel"
                placeholder="WhatsApp / Mobile *"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className={`w-full rounded-xl border px-3 py-2.5 text-xs font-semibold outline-none ${
                  isDark
                    ? "bg-[#071426] border-white/20 text-white placeholder:text-slate-400 focus:border-[#18bfc5]"
                    : "bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-[#087fb9]"
                }`}
              />
            </div>
            <input
              type="text"
              placeholder="Your Name (optional)"
              value={visitorName}
              onChange={(e) => setVisitorName(e.target.value)}
              maxLength={40}
              className={`w-full rounded-xl border px-3 py-2.5 text-xs font-medium outline-none ${
                isDark
                  ? "bg-[#071426] border-white/15 text-white placeholder:text-slate-400 focus:border-[#18bfc5]"
                  : "bg-slate-50 border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-[#087fb9]"
              }`}
            />
          </div>

          {/* Human Verification Row */}
          {!challenge?.turnstileSiteKey && (
            <div
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 ${
                isDark ? "bg-white/[0.04] border-white/10" : "bg-slate-50 border-slate-200"
              }`}
            >
              <div className="flex items-center gap-2 text-[11px] font-semibold">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                <span>Bot Guard:</span>
                <span className="font-mono font-bold text-[#18bfc5]">
                  {challenge?.question || "Loading..."}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  inputMode="numeric"
                  placeholder="Ans"
                  value={challengeAnswer}
                  onChange={(e) => setChallengeAnswer(e.target.value)}
                  className={`w-16 rounded-lg border px-2 py-1 text-center text-xs font-bold outline-none ${
                    isDark
                      ? "bg-[#071426] border-white/20 text-white"
                      : "bg-white border-slate-300 text-slate-900"
                  }`}
                />
                <button
                  type="button"
                  onClick={() => void refreshChallenge()}
                  aria-label="Refresh security challenge"
                  className="p-1 rounded-lg opacity-70 hover:opacity-100"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-[11px] font-semibold text-rose-400">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-[#F97316] hover:bg-[#EA580C] disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-lg shadow-[#F97316]/25 transition cursor-pointer"
            >
              <span>{busy ? "Sending WhatsApp Code..." : "Verify WhatsApp & Run All-in-One Demo"}</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={playBrowserSample}
              title="Listen to sample voice script in browser"
              className={`inline-flex items-center gap-1.5 px-3 h-11 rounded-xl border text-xs font-bold transition cursor-pointer ${
                isDark
                  ? "border-white/15 bg-white/5 hover:bg-white/10 text-slate-200"
                  : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700"
              }`}
            >
              <Volume2 className={`w-4 h-4 ${speakingSample ? "text-[#18bfc5] animate-pulse" : ""}`} />
              <span>{speakingSample ? "Stop" : "Sample"}</span>
            </button>
          </div>
        </form>
      )}

      {/* Step 2: Enter WhatsApp OTP Code */}
      {step === "otp" && (
        <form onSubmit={handleVerifyAndLaunch} className="mt-4 space-y-3">
          <div
            className={`rounded-xl border p-3 text-xs ${
              isDark
                ? "bg-[#18bfc5]/10 border-[#18bfc5]/30 text-slate-200"
                : "bg-[#087fb9]/5 border-[#087fb9]/25 text-slate-700"
            }`}
          >
            We just sent a <strong>6-digit Demo Code</strong> &amp;{" "}
            <strong>{previewClinicName} Care Pass</strong> link to WhatsApp{" "}
            <strong>{maskedPhone}</strong>. Enter the code below to launch your live call:
          </div>

          <input
            type="text"
            inputMode="numeric"
            maxLength={6}
            placeholder="Enter 6-digit WhatsApp code"
            value={otpCode}
            onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
            className={`w-full rounded-xl border px-4 py-3 text-center text-lg font-extrabold tracking-[0.35em] outline-none ${
              isDark
                ? "bg-[#071426] border-white/25 text-white placeholder:text-slate-500 placeholder:tracking-normal placeholder:text-xs"
                : "bg-slate-50 border-slate-300 text-slate-900 placeholder:text-slate-400 placeholder:tracking-normal placeholder:text-xs"
            }`}
          />

          {error && (
            <p className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3 py-2 text-[11px] font-semibold text-rose-400">
              {error}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-2 h-11 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
            >
              <span>{busy ? "Launching Voice Call..." : "Confirm Code & Call Me Live"}</span>
              <PhoneCall className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setStep("input");
                setOtpCode("");
                setError("");
              }}
              className={`px-3 h-11 rounded-xl border text-xs font-bold ${
                isDark ? "border-white/15 text-slate-300" : "border-slate-200 text-slate-600"
              }`}
            >
              Back
            </button>
          </div>
        </form>
      )}

      {/* Step 3: Live Experience Launched */}
      {step === "done" && result && (
        <div className="mt-4 space-y-3">
          <div
            className={`rounded-xl border p-3.5 text-xs space-y-1.5 ${
              result.callDispatched
                ? isDark
                  ? "bg-emerald-500/15 border-emerald-400/40 text-emerald-100"
                  : "bg-emerald-50 border-emerald-200 text-emerald-900"
                : isDark
                ? "bg-amber-500/15 border-amber-400/35 text-amber-100"
                : "bg-amber-50 border-amber-200 text-amber-900"
            }`}
          >
            <div className="flex items-center gap-2 font-extrabold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              {result.callDispatched
                ? `Maya is dialing ${maskedPhone} for ${result.businessName} right now!`
                : "Verified! Full Interactive Loop Unlocked"}
            </div>
            <p className="text-[11px] opacity-90 leading-relaxed">
              {result.callDispatched
                ? "Answer your phone to test bilingual conversation (English, Hindi, Bengali) & instant slot rescheduling. Your WhatsApp message also includes the Care Pass link."
                : fallbackBanner(result.fallbackReason)}
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-2">
            <a
              href={result.carePassUrl || instantCarePassHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 h-10 rounded-xl bg-[#087fb9] hover:bg-[#076a9b] text-white text-xs font-bold transition"
            >
              <span>Open Care Pass &amp; Digital Rx</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={playBrowserSample}
              className={`inline-flex items-center justify-center gap-2 h-10 rounded-xl border text-xs font-bold transition cursor-pointer ${
                isDark
                  ? "border-white/20 bg-white/5 hover:bg-white/10 text-white"
                  : "border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800"
              }`}
            >
              <Volume2 className="w-3.5 h-3.5 text-[#18bfc5]" />
              <span>{speakingSample ? "Stop Voice Sample" : "Replay Sample Voice Script"}</span>
            </button>
          </div>
        </div>
      )}

      {/* Instant non-call preview link */}
      <div className="mt-3 pt-2.5 border-t border-current/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <span className={isDark ? "text-slate-400" : "text-slate-500"}>
          Preview Care Pass &amp; 2-Page Digital Rx instantly:
        </span>
        <a
          href={instantCarePassHref}
          className={`inline-flex items-center gap-1 font-bold hover:underline ${
            isDark ? "text-[#18bfc5]" : "text-[#087fb9]"
          }`}
        >
          Open {previewClinicName} Preview
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>
    </div>
  );
}
