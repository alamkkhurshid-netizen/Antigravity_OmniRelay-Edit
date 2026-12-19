"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Zap, User, Mic, MessageSquare, Sparkles } from "lucide-react";

const TRICOLOR_CLASSES = [
  "text-[#FF9933] drop-shadow-[0_0_12px_rgba(255,153,51,0.32)]", // India Saffron
  "text-[#000080] drop-shadow-[0_0_10px_rgba(0,0,128,0.18)]", // Ashoka Navy
  "text-[#138808] drop-shadow-[0_0_12px_rgba(19,136,8,0.28)]", // India Green
] as const;

const LANGUAGE_SHOWCASE = [
  { word: "English", tricolorIdx: 1 },
  { word: "नमस्ते", tricolorIdx: 0 },
  { word: "নমস্কার", tricolorIdx: 2 },
  { word: "25+ languages", tricolorIdx: 0 },
  { word: "தமிழ்", tricolorIdx: 1 },
  { word: "হ্যালো", tricolorIdx: 2 },
  { word: "Bonjour", tricolorIdx: 1 },
  { word: "ಹಲೋ", tricolorIdx: 0 },
  { word: "മലയാളം", tricolorIdx: 2 },
  { word: "नमस्कार", tricolorIdx: 0 },
  { word: "హలో", tricolorIdx: 1 },
  { word: "નમસ્તે", tricolorIdx: 2 },
  { word: "ਪੰਜਾਬੀ", tricolorIdx: 0 },
  { word: "Hola", tricolorIdx: 1 },
  { word: "مرحبا", tricolorIdx: 2 },
] as const;

const ORCHESTRATION_STEPS = [
  {
    code: "01 · STT",
    label: "Check live doctor roster & slot availability",
    latency: "180ms",
  },
  {
    code: "02 · SLOT",
    label: "Confirm 11:30 AM appointment & lock calendar",
    latency: "290ms",
  },
  {
    code: "03 · SYNC",
    label: "Dispatch WhatsApp confirmation & desk alert",
    latency: "540ms",
  },
];

const WAVE_HEIGHTS = [36, 62, 92, 48, 84, 100, 56, 78, 42, 88, 66, 94, 52, 40];

type MultilingualTurn = {
  id: string;
  lang: string;
  badgeClass: string;
  beamColor: string;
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
    beamColor: "#FF9933",
    incoming: "“कल सुबह 11 बजे डॉ. सेन का स्लॉट मिलेगा?”",
    incomingGloss: "Caller asks in Hindi for tomorrow 11 AM slot",
    reply: "“जी हाँ, कल सुबह 11:30 AM का स्लॉट बुक हो गया है — WhatsApp भेज दिया।”",
    replyGloss: "Synthycon understands & replies in Hindi + confirms slot",
    channel: "Voice Call + WhatsApp",
  },
  {
    id: "bn",
    lang: "Bengali · বাংলা",
    badgeClass: "bg-emerald-50 text-[#15803D] border-emerald-200",
    beamColor: "#138808",
    incoming: "“কাল সকালে ডাঃ সেনগুপ্তর অ্যাপয়েন্টমেন্ট পাওয়া যাবে?”",
    incomingGloss: "Caller asks in Bengali for tomorrow morning OPD",
    reply: "“হ্যাঁ, কাল সকাল ১১:৩০-এ আপনার স্লট কনফার্ম হয়েছে — Care Pass পাঠিয়ে দিলাম।”",
    replyGloss: "Same-language Bengali response + instant Care Pass",
    channel: "Voice Call + Care Pass",
  },
  {
    id: "en",
    lang: "English · Global",
    badgeClass: "bg-indigo-50 text-[#000080] border-indigo-200",
    beamColor: "#000080",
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
    beamColor: "#0F766E",
    incoming: "“நாளை காலை 11 மணிக்கு மருத்துவரை பார்க்க முடியுமா?”",
    incomingGloss: "Caller asks in Tamil for doctor consultation",
    reply: "“நிச்சயமாக, நாளை 11:30 AM நேரம் உறுதி செய்யப்பட்டது — WhatsApp அனுப்பியுள்ளோம்.”",
    replyGloss: "Instant Tamil understanding + confirmed booking",
    channel: "Voice Call + WhatsApp",
  },
  {
    id: "ar",
    lang: "Arabic · العربية",
    badgeClass: "bg-sky-50 text-sky-800 border-sky-200",
    beamColor: "#0284C7",
    incoming: "“هل يتوفر موعد غداً الساعة ١١ صباحاً؟”",
    incomingGloss: "Patient enquires in Arabic from MEA desk",
    reply: "“نعم، تم تأكيد موعدك غداً الساعة ١١:٣٠ صباحاً وإرسال البطاقة عبر واتساب.”",
    replyGloss: "Native Arabic reply + synced clinic itinerary",
    channel: "Global Voice + WhatsApp",
  },
];

export function TechStackSection() {
  const [activeLangIdx, setActiveLangIdx] = useState(0);
  const [activeTurnIdx, setActiveTurnIdx] = useState(0);
  const [orchStep, setOrchStep] = useState(0);

  useEffect(() => {
    const langTimer = window.setInterval(() => {
      setActiveLangIdx((prev) => (prev + 1) % LANGUAGE_SHOWCASE.length);
    }, 1150);

    const orchTimer = window.setInterval(() => {
      setOrchStep((prev) => (prev + 1) % ORCHESTRATION_STEPS.length);
    }, 1800);

    const turnTimer = window.setInterval(() => {
      setActiveTurnIdx((prev) => (prev + 1) % CONTEXT_TURNS.length);
    }, 3400);

    return () => {
      window.clearInterval(langTimer);
      window.clearInterval(orchTimer);
      window.clearInterval(turnTimer);
    };
  }, []);

  const activeTurn = CONTEXT_TURNS[activeTurnIdx];

  return (
    <section className="bg-white py-20 sm:py-24 px-5 sm:px-8 border-b border-gray-100">
      <div className="max-w-6xl mx-auto space-y-12">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-950">
            Industry-leading voice tech, built for India &amp; global teams.
          </h2>
          <p className="text-base text-gray-500">
            Natural multilingual accents, automatic India tricolor cycling fluency, and
            real-time cross-channel context built into one stack.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Large Ringg-Style Open Typography + Automatic India Tricolor Loop */}
          <div className="rounded-2xl border border-gray-200 bg-white p-7 flex flex-col justify-between space-y-6">
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-gray-950">
                Native Indian &amp; Global Multilingual Fluency
              </h3>
              <p className="text-sm text-gray-500">
                Maya auto-detects and switches seamlessly across Hindi, Bengali, Tamil, English,
                and global languages mid-call.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4 py-7 sm:py-9 px-5 min-h-[195px] rounded-xl bg-gray-50/70 border border-gray-100">
              {LANGUAGE_SHOWCASE.map((item, idx) => {
                const isActive = idx === activeLangIdx;
                const colorClass = isActive
                  ? `${TRICOLOR_CLASSES[item.tricolorIdx]} font-semibold scale-110`
                  : "text-gray-400 hover:text-gray-600 scale-100";

                return (
                  <button
                    key={item.word}
                    type="button"
                    onClick={() => setActiveLangIdx(idx)}
                    className={`text-xl sm:text-[26px] leading-snug tracking-tight transition-all duration-300 cursor-pointer ${colorClass}`}
                  >
                    {item.word}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 2: Streaming Real-Time Orchestration (Live Waveform -> Dot-Matrix Scanner -> Action Execution) */}
          <div className="rounded-2xl border border-gray-200 bg-white p-7 flex flex-col justify-between space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-gray-950">
                  Streaming Real-Time Orchestration
                </h3>
                <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[10.5px] font-mono font-semibold text-teal-800">
                  &lt; 600ms End-to-End
                </span>
              </div>
              <p className="text-sm text-gray-500">
                Streaming STT, grounded schedule lookup, and native 8 kHz telephony audio execute
                end-to-end tasks without IVR menus.
              </p>
            </div>

            {/* Live Waveform -> Ringg-Style Scanner Bar */}
            <div className="rounded-xl bg-gray-50/90 border border-gray-200/80 p-3 flex items-center gap-3 overflow-hidden">
              <div className="flex items-center gap-1 h-9 shrink-0">
                {WAVE_HEIGHTS.map((h, i) => {
                  const boosted = (i + orchStep * 3) % WAVE_HEIGHTS.length === 0;
                  return (
                    <span
                      key={i}
                      className={`w-1 rounded-full transition-all duration-300 ${
                        boosted ? "bg-[#0F766E]" : "bg-gray-400/75"
                      }`}
                      style={{ height: `${boosted ? Math.min(100, h + 18) : h}%` }}
                    />
                  );
                })}
              </div>

              <div className="flex-1 min-w-0 rounded-full border-2 border-gray-950 bg-white px-3 py-1.5 flex items-center justify-between gap-2 shadow-2xs">
                <div className="grid grid-cols-6 gap-1 shrink-0" aria-hidden="true">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <span
                      key={idx}
                      className={`w-1 h-1 rounded-full transition-colors duration-300 ${
                        idx % 3 === orchStep ? "bg-[#FF9933]" : "bg-teal-600/80"
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] font-mono font-semibold text-gray-900 truncate">
                  {ORCHESTRATION_STEPS[orchStep].latency}
                </span>
              </div>
            </div>

            {/* Animated Deterministic Execution Stages */}
            <div className="space-y-2">
              {ORCHESTRATION_STEPS.map((row, idx) => {
                const isActive = idx === orchStep;
                return (
                  <button
                    key={row.code}
                    type="button"
                    onClick={() => setOrchStep(idx)}
                    className={`w-full text-left flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-xs transition-all cursor-pointer ${
                      isActive
                        ? "border-teal-300 bg-teal-50/70 text-gray-950 font-semibold shadow-2xs"
                        : "border-gray-100 bg-gray-50/70 text-gray-600 hover:border-gray-200"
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
                    <span className="text-[10px] font-mono text-gray-400 shrink-0">
                      {row.code}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 3 (Full-Width): Unified Cross-Channel Context + Top-to-Bottom Bidirectional Same-Language Flow */}
          <div className="md:col-span-2 rounded-2xl border border-gray-200 bg-white p-6 sm:p-8 space-y-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="space-y-1 max-w-xl">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-teal-700">
                  <Sparkles className="w-3.5 h-3.5" />
                  Bidirectional Multilingual Memory
                </div>
                <h3 className="text-lg font-semibold text-gray-950">
                  Unified Cross-Channel Context
                </h3>
                <p className="text-xs sm:text-sm text-gray-500">
                  Any language streams in on the left; Synthycon resolves slot &amp; profile
                  context in the center and replies in the exact same language on the right.
                </p>
              </div>

              {/* Compact Interactive Language Switcher */}
              <div className="flex flex-wrap items-center gap-1.5">
                {CONTEXT_TURNS.map((t, i) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTurnIdx(i)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-medium border transition-all cursor-pointer ${
                      i === activeTurnIdx
                        ? `${t.badgeClass} shadow-2xs`
                        : "bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100"
                    }`}
                  >
                    {t.lang}
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Horizontal Flow: LEFT (Incoming) -> CENTER (Synthycon Hub) -> RIGHT (Same-Language Reply) */}
            <div className="relative rounded-2xl border border-gray-200/80 bg-[#F8FAFC] p-4 sm:p-5 overflow-hidden">
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_168px_1fr] items-center gap-3 lg:gap-2 relative">
                {/* LEFT: Incoming Language Query */}
                <div className="rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                      <User className="w-3 h-3 text-gray-500" />
                      Incoming
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${activeTurn.badgeClass}`}>
                      {activeTurn.lang}
                    </span>
                  </div>
                  <div className="text-[13.5px] font-semibold text-gray-950 leading-snug">
                    {activeTurn.incoming}
                  </div>
                  <div className="text-[11px] text-gray-500 mt-0.5">
                    {activeTurn.incomingGloss}
                  </div>
                </div>

                {/* CENTER: Synthycon Hub with Horizontal Animated Beams */}
                <div className="flex flex-col items-center justify-center py-2 lg:py-0">
                  <div className="relative flex items-center justify-center w-full h-12">
                    <svg
                      viewBox="0 0 168 48"
                      fill="none"
                      className="hidden lg:block w-full h-12"
                    >
                      <path
                        id="ctx-beam-in"
                        d="M 0 24 L 62 24"
                        stroke={activeTurn.beamColor}
                        strokeOpacity="0.55"
                        strokeWidth="2"
                        strokeDasharray="4 4"
                      />
                      <path
                        id="ctx-beam-out"
                        d="M 106 24 L 168 24"
                        stroke={activeTurn.beamColor}
                        strokeOpacity="0.7"
                        strokeWidth="2"
                        strokeDasharray="4 4"
                      />
                      <circle r="3" fill={activeTurn.beamColor}>
                        <animateMotion dur="1.1s" repeatCount="indefinite">
                          <mpath href="#ctx-beam-in" />
                        </animateMotion>
                      </circle>
                      <circle r="3" fill={activeTurn.beamColor}>
                        <animateMotion dur="1.1s" repeatCount="indefinite">
                          <mpath href="#ctx-beam-out" />
                        </animateMotion>
                      </circle>
                    </svg>

                    <div className="lg:absolute lg:inset-0 flex items-center justify-center pointer-events-none">
                      <div className="w-11 h-11 rounded-xl bg-[#071426] shadow-md border border-slate-800 flex items-center justify-center">
                        <Image
                          src="/brand/logos/synthycon-symbol-reverse.svg"
                          alt="Synthycon Context Engine"
                          width={22}
                          height={22}
                          className="w-5 h-5"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white border border-gray-200 px-2.5 py-0.5 text-[10px] font-medium text-gray-600 shadow-2xs whitespace-nowrap">
                    <Mic className="w-3 h-3 text-teal-600 shrink-0" />
                    <MessageSquare className="w-3 h-3 text-emerald-600 shrink-0" />
                    <span>{activeTurn.channel}</span>
                  </div>
                </div>

                {/* RIGHT: Matched Same-Language Reply */}
                <div className="rounded-xl border border-teal-200/80 bg-white px-4 py-3 shadow-xs">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-teal-700">
                      <MessageSquare className="w-3 h-3 text-teal-600" />
                      Same-Language Reply
                    </span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${activeTurn.badgeClass}`}>
                      {activeTurn.lang}
                    </span>
                  </div>
                  <div className="text-[13.5px] font-semibold text-gray-950 leading-snug">
                    {activeTurn.reply}
                  </div>
                  <div className="text-[11px] text-gray-500 mt-0.5">
                    {activeTurn.replyGloss}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
