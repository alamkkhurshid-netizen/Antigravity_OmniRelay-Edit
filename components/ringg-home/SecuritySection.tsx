"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Lock, Server, ShieldCheck, HeartPulse, ChevronDown } from "lucide-react";

const COMPLIANCE_BADGES = [
  {
    name: "GDPR Compliant",
    src: "/logos/compliance/gdpr-user.png",
    fullBleed: true,
  },
  {
    name: "HIPAA Compliant",
    src: "/logos/compliance/hipaa-user.png",
    fullBleed: false,
  },
  {
    name: "ISO 27001 Certified",
    src: "/logos/compliance/iso27001-user.png",
    fullBleed: false,
  },
  {
    name: "AICPA SOC 2",
    src: "/logos/compliance/soc2-user.png",
    fullBleed: true,
  },
];

const SECURITY_CARDS = [
  {
    icon: Server,
    title: "Mumbai Core Hosting",
    desc: "Core voice servers and tenant databases run in Mumbai, India with strict row-level isolation.",
  },
  {
    icon: ShieldCheck,
    title: "DPDP Act 2023",
    desc: "Itemised consent tracking, WhatsApp opt-out suppression, audit logs, and configurable retention.",
  },
  {
    icon: Lock,
    title: "TRAI Service-Call Hygiene",
    desc: "Reminders and alerts follow DLT guidelines, quiet hours, and automated DND opt-outs.",
  },
  {
    icon: HeartPulse,
    title: "Non-Diagnostic Guardrails",
    desc: "Never gives diagnoses or drug advice — urgent cases trigger 108 guidance and desk alerts.",
  },
];

export function SecuritySection() {
  const [expandedTitle, setExpandedTitle] = useState<string>("Mumbai Core Hosting");
  const activeDetail = SECURITY_CARDS.find((c) => c.title === expandedTitle);

  return (
    <section id="security" className="bg-white py-20 sm:py-24 px-5 sm:px-8 border-b border-gray-100">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Ringg-Style Split Card with Highlighted Myna Stack & Original Transparent Compliance Seals */}
        <div className="rounded-3xl border border-gray-200 bg-[#FAFAFA] p-7 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-10">
          <div className="space-y-5 max-w-lg">
            <h2 className="text-3xl sm:text-[42px] font-semibold tracking-tight text-gray-950 leading-[1.1]">
              Private when you need it.
            </h2>

            <p className="text-[15px] sm:text-base text-gray-600 leading-relaxed">
              Synthycon Voice deploys the whole stack on-premise or in your private cloud, with a
              small language model,{" "}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 pl-1.5 pr-2.5 py-0.5 text-sm font-semibold text-teal-900 shadow-2xs align-baseline">
                <Image
                  src="/logos/myna.png"
                  alt="Myna"
                  width={18}
                  height={18}
                  className="w-4 h-4 rounded-full object-contain"
                />
                <span>Myna</span>
              </span>{" "}
              speech-to-text and a text-to-speech model, all hosted in-house.
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <Link
                href="/privacy"
                className="inline-flex items-center justify-center rounded-full border border-gray-300 bg-white hover:bg-gray-50 px-5 py-2 text-xs sm:text-sm font-medium text-gray-900 transition-colors shadow-2xs"
              >
                Trust &amp; Privacy Center
              </Link>
              <Link
                href="/data-deletion"
                className="text-xs sm:text-sm font-medium text-gray-600 hover:text-gray-950 underline underline-offset-4"
              >
                DPDP Data Deletion Policy
              </Link>
            </div>
          </div>

          {/* 2x2 User-Uploaded Compliance Seals */}
          <div className="grid grid-cols-2 gap-4 shrink-0 self-start md:self-center">
            {COMPLIANCE_BADGES.map((badge) => (
              <div
                key={badge.name}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border border-gray-200/80 bg-white p-1.5 flex items-center justify-center shadow-2xs hover:border-gray-300 transition-colors overflow-hidden"
                title={badge.name}
              >
                <Image
                  src={badge.src}
                  alt={badge.name}
                  width={112}
                  height={112}
                  className={
                    badge.fullBleed
                      ? "w-full h-full object-cover rounded-xl"
                      : "w-full h-full object-contain p-1"
                  }
                />
              </div>
            ))}
          </div>
        </div>

        {/* Compact Single-Row Click-to-Expand Security Safeguards */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {SECURITY_CARDS.map((card) => {
              const Icon = card.icon;
              const isOpen = expandedTitle === card.title;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => setExpandedTitle(isOpen ? "" : card.title)}
                  aria-expanded={isOpen}
                  className={`text-left rounded-xl border px-3.5 py-3 flex items-center justify-between gap-2 transition-all cursor-pointer ${
                    isOpen
                      ? "border-gray-900 bg-gray-950 text-white shadow-xs"
                      : "border-gray-200 bg-white text-gray-900 hover:border-gray-300"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isOpen ? "text-teal-400" : "text-gray-600"
                      }`}
                    />
                    <span className="text-xs sm:text-[13px] font-medium truncate">
                      {card.title}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                      isOpen ? "rotate-180 text-teal-300" : "text-gray-400"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {activeDetail && (
            <div className="rounded-xl border border-gray-200/80 bg-gray-50/80 px-4 py-2.5 text-xs sm:text-[13px] text-gray-700 flex items-center gap-2">
              <span className="font-semibold text-gray-950">{activeDetail.title}:</span>
              <span>{activeDetail.desc}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
