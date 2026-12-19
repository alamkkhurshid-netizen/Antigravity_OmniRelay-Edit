import Image from "next/image";
import { Zap, User, Mic, MessageSquare } from "lucide-react";

const LANGUAGE_PILLS = [
  { lang: "English", hello: "Hello" },
  { lang: "Hindi", hello: "नमस्ते" },
  { lang: "Bengali", hello: "নমস্কার" },
  { lang: "Tamil", hello: "வணக்கம்" },
  { lang: "Telugu", hello: "హలో" },
  { lang: "Kannada", hello: "ಹಲೋ" },
  { lang: "Marathi", hello: "नमस्कार" },
  { lang: "Gujarati", hello: "નમસ્તે" },
  { lang: "Malayalam", hello: "ഹലോ" },
  { lang: "Punjabi", hello: "ਸਤ ਸ੍ਰੀ ਅਕਾਲ" },
];

const ACTION_ROWS = [
  "Check live doctor roster & confirm 11:30 AM slot",
  "Dispatch WhatsApp confirmation & Google Maps pin",
  "Escalate neutral feedback privately to front desk",
];

export function TechStackSection() {
  return (
    <section className="bg-white py-20 sm:py-24 px-6 border-b border-gray-100">
      <div className="max-w-6xl mx-auto space-y-12">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-950">
            Industry-leading voice tech, built for India &amp; global teams.
          </h2>
          <p className="text-base text-gray-500">
            Natural Indian accents, real-time language switching, and deterministic tool execution built into one stack.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Multilingual */}
          <div className="rounded-2xl border border-gray-200 bg-white p-7 space-y-6">
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-gray-950">Native Indian Multilingual Fluency</h3>
              <p className="text-sm text-gray-500">
                Maya auto-detects and switches seamlessly across English, Hindi, Bengali, and major regional Indian languages mid-call.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {LANGUAGE_PILLS.map((item) => (
                <div
                  key={item.lang}
                  className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs"
                >
                  <span className="font-medium text-gray-900">{item.hello}</span>
                  <span className="text-gray-400">{item.lang}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Card 2: Lowest Latency */}
          <div className="rounded-2xl border border-gray-200 bg-white p-7 space-y-6">
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-gray-950">Streaming Real-Time Orchestration</h3>
              <p className="text-sm text-gray-500">
                Streaming STT, grounded schedule lookup, and native 8 kHz telephony audio execute end-to-end tasks without IVR menus.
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

          {/* Card 3: Always-On Scale */}
          <div className="rounded-2xl border border-gray-200 bg-white p-7 flex flex-col justify-between space-y-6">
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-gray-950">Zero Missed Peak &amp; After-Hours Calls</h3>
              <p className="text-sm text-gray-500">
                Built to absorb simultaneous OPD rushes, Sunday enquiries, and evening ad clicks without hold queues.
              </p>
            </div>
            <div className="rounded-xl bg-gray-50 border border-gray-100 p-5 flex items-baseline gap-3">
              <span className="text-4xl font-semibold tracking-tight text-gray-950">24×7</span>
              <span className="text-sm text-gray-500">concurrent voice &amp; WhatsApp coverage</span>
            </div>
          </div>

          {/* Card 4: Unified Context */}
          <div className="rounded-2xl border border-gray-200 bg-white p-7 flex flex-col justify-between space-y-6">
            <div className="space-y-1.5">
              <h3 className="text-lg font-semibold text-gray-950">Unified Cross-Channel Context</h3>
              <p className="text-sm text-gray-500">
                Every voice call, WhatsApp thread, booking slot, and Digital Rx lives inside one continuous customer profile.
              </p>
            </div>
            <div className="relative rounded-xl bg-gray-50 border border-gray-100 px-6 py-5 flex items-center justify-between">
              <div className="relative z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white border border-gray-200 text-gray-700 shadow-xs">
                <User className="w-4 h-4" />
              </div>

              <div className="flex-1 border-t border-dashed border-gray-300 mx-2" />

              <div className="relative z-10 flex h-11 w-11 items-center justify-center rounded-xl bg-[#071426] shadow-sm">
                <Image
                  src="/brand/logos/synthycon-symbol-reverse.svg"
                  alt="Synthycon"
                  width={24}
                  height={24}
                  className="h-6 w-6"
                />
              </div>

              <div className="flex-1 border-t border-dashed border-gray-300 mx-2" />

              <div className="relative z-10 flex flex-col gap-2">
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-gray-200 text-[#0F766E] shadow-xs">
                  <Mic className="w-3.5 h-3.5" />
                </div>
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white border border-gray-200 text-emerald-600 shadow-xs">
                  <MessageSquare className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
