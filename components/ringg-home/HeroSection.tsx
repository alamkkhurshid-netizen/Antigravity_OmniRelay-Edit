"use client";

import { useState } from "react";
import { ArrowRight, Phone, X } from "lucide-react";
import { PatientExperienceSandbox } from "@/components/sandbox/patient-experience-sandbox";

const CAPABILITY_STRIP = [
  "PSTN & WhatsApp Voice",
  "0% WhatsApp Markup",
  "Live Calendar Sync",
  "2-Page Digital Rx",
  "Care Pass PWA",
  "5★ Google Review Guard",
];

export function HeroSection() {
  const [phoneInput, setPhoneInput] = useState("");
  const [sandboxModalOpen, setSandboxModalOpen] = useState(false);

  const handleTrySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSandboxModalOpen(true);
  };

  return (
    <section id="hero-try" className="bg-white pt-16 pb-16 sm:pt-24 sm:pb-20 px-6 border-b border-gray-100">
      <div className="max-w-5xl mx-auto text-center space-y-8">
        <div className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-gray-50 px-3.5 py-1 text-xs font-medium text-gray-600">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Multilingual Voice AI &amp; Zero-Markup WhatsApp OS
        </div>

        <h1 className="text-4xl sm:text-6xl font-semibold tracking-[-0.03em] leading-[1.08] text-gray-950 max-w-3xl mx-auto">
          AI voice agents that deliver outcomes
        </h1>

        <p className="text-base sm:text-xl text-gray-500 max-w-2xl mx-auto leading-relaxed">
          Qualify more leads, automate bookings, and resolve support requests on voice, WhatsApp, chat and web.
        </p>

        {/* Ringg-style inline Phone Number + Try an agent pill */}
        <form
          onSubmit={handleTrySubmit}
          className="max-w-lg mx-auto rounded-full border border-gray-200 bg-white p-1.5 pl-4 shadow-sm hover:border-gray-300 transition-colors flex items-center gap-2"
        >
          <Phone className="w-4 h-4 text-gray-400 shrink-0" />
          <input
            type="tel"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="Enter your phone number (e.g. 9831XXXXXX)"
            aria-label="Phone number"
            className="flex-1 min-w-0 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
          />
          <button
            type="submit"
            className="shrink-0 inline-flex items-center gap-1.5 rounded-full bg-gray-950 hover:bg-gray-800 px-5 py-2.5 text-sm font-medium text-white transition-colors cursor-pointer"
          >
            Try an agent
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </form>

        <p className="text-xs text-gray-400">
          Experience Maya live in English, Hindi, or Bengali — powered by Synthycon&apos;s protected demo desk.
        </p>

        {/* Clean monochrome capability strip */}
        <div className="pt-8 border-t border-gray-100">
          <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-gray-400 mb-5">
            One unified operating stack built for clinics, hospitals &amp; service teams
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3 text-sm font-medium text-gray-500">
            {CAPABILITY_STRIP.map((item) => (
              <span key={item} className="whitespace-nowrap">
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Live Protected Sandbox Modal */}
      {sandboxModalOpen && (
        <div
          className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => setSandboxModalOpen(false)}
        >
          <div
            className="relative w-full max-w-2xl my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setSandboxModalOpen(false)}
              aria-label="Close test call sandbox"
              className="absolute -top-3 -right-3 z-20 rounded-full bg-white border border-gray-200 p-2 text-gray-700 shadow-md hover:bg-gray-50 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <PatientExperienceSandbox surface="home" initialPhone={phoneInput} />
          </div>
        </div>
      )}
    </section>
  );
}
