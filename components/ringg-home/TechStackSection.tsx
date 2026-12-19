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
  { word: "15+ languages", tricolorIdx: 0 },
  { word: "தமிழ்", tricolorIdx: 1 },
  { word: "হ্যালো", tricolorIdx: 2 },
  { word: "Bonjour", tricolorIdx: 1 },
  { word: "ಹಲೋ", tricolorIdx: 0 },
  { word: "नमस्कार", tricolorIdx: 2 },
  { word: "హలో", tricolorIdx: 0 },
  { word: "નમસ્તે", tricolorIdx: 2 },
  { word: "Hola", tricolorIdx: 1 },
  { word: "مرحبا", tricolorIdx: 2 },
] as const;

const ACTION_ROWS = [
  "Check live doctor roster & confirm 11:30 AM slot",
  "Dispatch WhatsApp confirmation & Google Maps pin",
  "Escalate neutral feedback privately to front desk",
];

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

  useEffect(() => {
    const langTimer = window.setInterval(() => {
      setActiveLangIdx((prev) => (prev + 1) % LANGUAGE_SHOWCASE.length);
    }, 1150);

    const turnTimer = window.setInterval(() => {
      setActiveTurnIdx((prev) => (prev + 1) % CONTEXT_TURNS.length);
    }, 3400);

    return () => {
      window.clearInterval(langTimer);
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

            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 py-3 px-2 rounded-xl bg-gray-50/70 border border-gray-100">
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
                    className={`text-lg sm:text-[21px] tracking-tight transition-all duration-300 cursor-pointer ${colorClass}`}
                  >
                    {item.word}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Card 2: Streaming Real-Time Orchestration */}
          <div className="rounded-2xl border border-gray-200 bg-white p-7 space-y-6">
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-gray-950">
                Streaming Real-Time Orchestration
              </h3>
              <p className="text-sm text-gray-500">
                Streaming STT, grounded schedule lookup, and native 8 kHz telephony audio execute
                end-to-end tasks without IVR menus.
              </p>
            </div>
            <div className="space-y-2.5">
              {ACTION_ROWS.map((row) => (
                <div
                  key={row}
                  className="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-50/80 px-3.5 py-2.5 text-xs font-medium text-gray-700"
                >
                  <span className="w-5 h-5 rounded-full bg-gray-950 text-white flex items-center justify-center shrink-0">
                    <Zap className="w-3 h-3" />
                  </span>
                  <span>{row}</span>
                </div>
              ))}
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
              <div className="grid grid-cols-1 lg:grid-cols-[1fr_132px_1fr] items-center gap-3 lg:gap-2 relative">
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
                <div className="relative flex flex-col items-center justify-center py-2 lg:py-0">
                  <svg
                    viewBox="0 0 132 48"
                    fill="none"
                    className="hidden lg:block w-full h-12"
                  >
                    <path
                      id="ctx-beam-in"
                      d="M 0 24 L 44 24"
                      stroke={activeTurn.beamColor}
                      strokeOpacity="0.55"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                    />
                    <path
                      id="ctx-beam-out"
                      d="M 88 24 L 132 24"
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

                  <div className="lg:absolute lg:inset-0 flex flex-col items-center justify-center pointer-events-none">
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

                  <div className="mt-1.5 lg:mt-2 flex items-center gap-1 text-[10px] font-medium text-gray-500">
                    <Mic className="w-3 h-3 text-teal-600" />
                    <MessageSquare className="w-3 h-3 text-emerald-600" />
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
