"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Zap, User, Mic, MessageSquare, ArrowRight } from "lucide-react";
import { MedicalIcon } from "@/components/icons/medical";

const HIGHLIGHT_CLASSES = [
  "text-[#C2410C] font-semibold",
  "text-[#4F46E5] font-semibold",
  "text-[#0F766E] font-semibold",
] as const;

const LANGUAGE_SHOWCASE = [
  { word: "English", accentIdx: 1 },
  { word: "नमस्ते", accentIdx: 0 },
  { word: "নমস্কার", accentIdx: 2 },
  { word: "EN · HI · BN", accentIdx: 0 },
  { word: "தமிழ்", accentIdx: 1 },
  { word: "হ্যালো", accentIdx: 2 },
  { word: "Bonjour", accentIdx: 1 },
  { word: "ಹಲೋ", accentIdx: 0 },
  { word: "മലയാളം", accentIdx: 2 },
  { word: "नमस्कार", accentIdx: 0 },
  { word: "హలో", accentIdx: 1 },
  { word: "નમસ્તે", accentIdx: 2 },
  { word: "ਪੰਜਾਬੀ", accentIdx: 0 },
  { word: "Hola", accentIdx: 1 },
  { word: "مرحبا", accentIdx: 2 },
] as const;

const ORCHESTRATION_STEPS = [
  {
    code: "01 · ROSTER",
    label: "Check live doctor roster & slot availability",
    latency: "Live Check",
  },
  {
    code: "02 · BOOKING",
    label: "Confirm 11:30 AM slot while caller stays on the line",
    latency: "Slot Locked",
  },
  {
    code: "03 · WHATSAPP",
    label: "Dispatch 0%-markup WhatsApp Care Pass & desk alert",
    latency: "Instant Card",
  },
];

const WAVE_HEIGHTS = [36, 62, 92, 48, 84, 100, 56, 78, 42, 88, 66, 94];

type MultilingualTurn = {
  id: string;
  lang: string;
  badgeClass: string;
  incoming: string;
  incomingGloss: string;
  reply: string;
  replyGloss: string;
  channel: string;
};

const CONTEXT_TURNS: MultilingualTurn[] = [
  {
    id: "hi",
    lang: "Hindi · हिन्दी",
    badgeClass: "bg-orange-50 text-[#C2410C] border-orange-200",
    incoming: "“कल सुबह 11 बजे डॉ. सेन का स्लॉट मिलेगा?”",
    incomingGloss: "Caller asks in Hindi for tomorrow 11 AM slot",
    reply: "“जी हाँ, कल सुबह 11:30 AM का स्लॉट बुक हो गया है। WhatsApp भेज दिया।”",
    replyGloss: "Synthycon understands & replies in Hindi + confirms slot",
    channel: "Voice Call + WhatsApp",
  },
  {
    id: "bn",
    lang: "Bengali · বাংলা",
    badgeClass: "bg-emerald-50 text-[#15803D] border-emerald-200",
    incoming: "“কাল সকালে ডাঃ সেনগুপ্তর অ্যাপয়েন্টমেন্ট পাওয়া যাবে?”",
    incomingGloss: "Caller asks in Bengali for tomorrow morning OPD",
    reply: "“হ্যাঁ, কাল সকাল ১১:৩০-এ আপনার স্লট কনফার্ম হয়েছে। Care Pass পাঠিয়ে দিলাম।”",
    replyGloss: "Same-language Bengali response + instant Care Pass",
    channel: "Voice Call + Care Pass",
  },
  {
    id: "en",
    lang: "English · Global",
    badgeClass: "bg-indigo-50 text-[#4F46E5] border-indigo-200",
    incoming: "“Can I reschedule tomorrow’s MRI scan to 4:00 PM?”",
    incomingGloss: "Global patient requests reschedule via WhatsApp/Voice",
    reply: "“Done! Moved your MRI slot to 4:00 PM tomorrow & sent prep checklist.”",
    replyGloss: "Synced to Calendar + same-language English reply",
    channel: "WhatsApp + Calendar",
  },
  {
    id: "ta",
    lang: "Tamil · தமிழ்",
    badgeClass: "bg-teal-50 text-teal-800 border-teal-200",
    incoming: "“நாளை காலை 11 மணிக்கு மருத்துவரை பார்க்க முடியுமா?”",
    incomingGloss: "Caller asks in Tamil for doctor consultation",
    reply: "“நிச்சயமாக, நாளை 11:30 AM நேரம் உறுதி செய்யப்பட்டது. WhatsApp அனுப்பியுள்ளோம்.”",
    replyGloss: "Instant Tamil understanding + confirmed booking",
    channel: "Voice Call + WhatsApp",
  },
  {
    id: "ar",
    lang: "Arabic · العربية",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
    incoming: "“هل يتوفر موعد غداً الساعة ١١ صباحاً؟”",
    incomingGloss: "Patient enquires in Arabic from MEA desk",
    reply: "“نعم، تم تأكيد موعدك غداً الساعة ١١:٣٠ صباحاً وإرسال البطاقة عبر واتساب.”",
    replyGloss: "Native Arabic reply + synced clinic itinerary",
    channel: "Global Voice + WhatsApp",
  },
];

export function TechStackSection() {
  const [activeLangIdx, setActiveLangIdx] = useState(0);
  const [langAuto, setLangAuto] = useState(true);
  const [activeTurnIdx, setActiveTurnIdx] = useState(0);
  const [turnAuto, setTurnAuto] = useState(true);
  const [orchStep, setOrchStep] = useState(0);

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const langTimer = langAuto
      ? window.setInterval(() => {
          if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
          setActiveLangIdx((prev) => (prev + 1) % LANGUAGE_SHOWCASE.length);
        }, 1600)
      : null;

    const orchTimer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      setOrchStep((prev) => (prev + 1) % ORCHESTRATION_STEPS.length);
    }, 2200);

    const turnTimer = turnAuto
      ? window.setInterval(() => {
          if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
          setActiveTurnIdx((prev) => (prev + 1) % CONTEXT_TURNS.length);
        }, 3800)
      : null;

    return () => {
      if (langTimer) window.clearInterval(langTimer);
      window.clearInterval(orchTimer);
      if (turnTimer) window.clearInterval(turnTimer);
    };
  }, [langAuto, turnAuto]);

  const activeTurn = CONTEXT_TURNS[activeTurnIdx];

  return (
    <section className="border-y border-gray-200/80 bg-[#F8FAFC] py-18 sm:py-22 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-10">
        <div className="max-w-2xl space-y-2.5">
          <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
            Natural patient conversations, built for India &amp; global clinics.
          </h2>
          <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
            Patients speak naturally in English, Hindi/Hinglish, or Bengali/Banglish live. Maya detects the language mid-sentence and books verified doctor slots with zero “Press 1” phone menus.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Multilingual Fluency */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-7 flex flex-col justify-between space-y-5 shadow-2xs">
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-gray-950">
                Native Indian &amp; Global Multilingual Fluency
              </h3>
              <p className="text-sm text-gray-600">
                Live out of the box in English, Hindi &amp; Bengali, with additional Indian &amp; international packs configured on clinic request.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-5 sm:gap-x-6 gap-y-3.5 py-6 sm:py-8 px-4 min-h-[190px] rounded-xl bg-gray-50/80 border border-gray-200/70">
              {LANGUAGE_SHOWCASE.map((item, idx) => {
                const isActive = idx === activeLangIdx;
                const colorClass = isActive
                  ? `${HIGHLIGHT_CLASSES[item.accentIdx]} scale-110`
                  : "text-gray-600 hover:text-gray-950 scale-100";

                return (
                  <button
                    key={item.word}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => {
                      setActiveLangIdx(idx);
                      setLangAuto(false);
                    }}
                    className={`text-lg sm:text-[24px] leading-snug tracking-tight transition-all duration-300 cursor-pointer ${colorClass}`}
                  >
                    {item.word}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 2: Sub-Second Call Execution */}
          <div className="rounded-2xl border border-gray-200 bg-white p-6 sm:p-7 flex flex-col justify-between space-y-5 shadow-2xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-gray-950">
                  Sub-Second Slot Confirmation
                </h3>
                <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-xs font-mono font-semibold text-teal-800 shrink-0">
                  Live Check
                </span>
              </div>
              <p className="text-sm text-gray-600">
                Instant voice understanding verifies live doctor schedules and locks OPD bookings while the caller is still on the line.
              </p>
            </div>

            {/* Waveform & Execution Meter */}
            <div className="rounded-xl bg-gray-50/90 border border-gray-200/80 p-3 flex items-center gap-3 overflow-hidden">
              <div className="hidden sm:flex items-center gap-1 h-8 shrink-0">
                {WAVE_HEIGHTS.map((h, i) => {
                  const boosted = (i + orchStep * 3) % WAVE_HEIGHTS.length === 0;
                  return (
                    <span
                      key={i}
                      className={`w-1 rounded-full transition-all duration-300 ${
                        boosted ? "bg-[#0F766E]" : "bg-gray-400"
                      }`}
                      style={{ height: `${boosted ? Math.min(100, h + 18) : h}%` }}
                    />
                  );
                })}
              </div>

              <div className="flex-1 min-w-0 rounded-full border-2 border-[#071426] bg-white px-3 py-1.5 flex items-center justify-between gap-2 shadow-2xs">
                <div className="grid grid-cols-6 gap-1 shrink-0" aria-hidden="true">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`w-1 h-1 rounded-full transition-colors duration-300 ${
                        idx % 3 === orchStep ? "bg-[#4F46E5]" : "bg-teal-600/80"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-xs font-mono font-semibold text-gray-900 truncate">
                  Latency {ORCHESTRATION_STEPS[orchStep].latency}
                </span>
              </div>
            </div>

            {/* Deterministic Execution Stages */}
            <div className="space-y-2">
              {ORCHESTRATION_STEPS.map((row, idx) => {
                const isActive = idx === orchStep;
                return (
                  <button
                    key={row.code}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => setOrchStep(idx)}
                    className={`w-full text-left flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition-all cursor-pointer ${
                      isActive
                        ? "border-teal-300 bg-teal-50/70 text-gray-950 font-semibold shadow-2xs"
                        : "border-gray-200/70 bg-gray-50/70 text-gray-700 hover:border-gray-300"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                          isActive ? "bg-[#0F766E] text-white" : "bg-gray-200 text-gray-700"
                        }`}
                      >
                        <Zap className="w-3 h-3" />
                      </span>
                      <span className="truncate">{row.label}</span>
                    </span>
                    <span className="text-xs font-mono text-gray-600 shrink-0">
                      {row.code}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 3 (Full-Width): Split Same-Language Transcript Diff (replaces duplicate hub beam diagram) */}
          <div className="md:col-span-2 rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 space-y-5 shadow-2xs">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="space-y-1 max-w-xl">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
                  <MedicalIcon name="patient-portal" size={14} />
                  Bidirectional Multilingual Memory
                </div>
                <h3 className="text-lg font-semibold text-gray-950">
                  Unified Cross-Channel Context
                </h3>
                <p className="text-xs sm:text-sm text-gray-600">
                  Every call and WhatsApp chat updates one live patient profile. Maya remembers context and replies in the caller’s exact language.
                </p>
              </div>

              <div role="tablist" aria-label="Multilingual conversation examples" className="flex flex-wrap items-center gap-1.5">
                {CONTEXT_TURNS.map((t, i) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={i === activeTurnIdx}
                    onClick={() => {
                      setActiveTurnIdx(i);
                      setTurnAuto(false);
                    }}
                    className={`rounded-full px-2.5 py-1 text-xs font-medium border transition-all cursor-pointer ${
                      i === activeTurnIdx
                        ? `${t.badgeClass} shadow-2xs`
                        : "bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    {t.lang}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr] items-stretch gap-4 rounded-2xl border border-gray-200/80 bg-[#F8FAFC] p-4 sm:p-5">
              {/* Left: Caller Input */}
              <div className="rounded-xl border border-gray-200 bg-white px-4 py-3.5 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-gray-600">
                    <User className="w-3 h-3 text-gray-600" />
                    Patient Speaks / Messages
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${activeTurn.badgeClass}`}>
                    {activeTurn.lang}
                  </span>
                </div>
                <div className="text-[14px] font-semibold text-gray-950 leading-snug">
                  {activeTurn.incoming}
                </div>
                <div className="text-xs text-gray-600 mt-1.5">
                  {activeTurn.incomingGloss}
                </div>
              </div>

              {/* Center Bridge Badge */}
              <div className="flex lg:flex-col items-center justify-center gap-2 px-1 py-1">
                <div className="w-10 h-10 rounded-xl bg-[#071426] shadow-md border border-slate-800 flex items-center justify-center shrink-0">
                  <Image
                    src="/brand/logos/synthycon-symbol-reverse.svg"
                    alt="Synthycon Context Engine"
                    width={20}
                    height={20}
                    className="w-5 h-5"
                  />
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-white border border-gray-200 px-2.5 py-0.5 text-xs font-medium text-gray-700 whitespace-nowrap shadow-2xs">
                  <Mic className="w-3 h-3 text-teal-600 shrink-0" />
                  <span>{activeTurn.channel}</span>
                  <ArrowRight className="w-2.5 h-2.5 text-gray-500" />
                </span>
              </div>

              {/* Right: Verified Output */}
              <div className="rounded-xl border border-teal-200/90 bg-white px-4 py-3.5 shadow-xs flex flex-col justify-between">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
                    <MessageSquare className="w-3 h-3 text-[#0F766E]" />
                    Same-Language Reply + Slot Synced
                  </span>
                  <span className={`rounded-full border px-2 py-0.5 text-xs font-semibold ${activeTurn.badgeClass}`}>
                    {activeTurn.lang}
                  </span>
                </div>
                <div className="text-[14px] font-semibold text-gray-950 leading-snug">
                  {activeTurn.reply}
                </div>
                <div className="text-xs text-gray-600 mt-1.5">
                  {activeTurn.replyGloss}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
