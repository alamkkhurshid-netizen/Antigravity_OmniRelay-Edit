"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Lock, Server, ShieldCheck, HeartPulse, ChevronDown } from "lucide-react";

const COMPLIANCE_BADGES = [
  {
    name: "GDPR Privacy Alignment",
    src: "/logos/compliance/gdpr-user.png",
    fullBleed: true,
  },
  {
    name: "HIPAA Controls Alignment",
    src: "/logos/compliance/hipaa-user.png",
    fullBleed: false,
  },
  {
    name: "ISO 27001 Cloud Infra",
    src: "/logos/compliance/iso27001-user.png",
    fullBleed: false,
  },
  {
    name: "SOC 2 Cloud Infra",
    src: "/logos/compliance/soc2-user.png",
    fullBleed: true,
  },
];

const SECURITY_CARDS = [
  {
    icon: Server,
    title: "Mumbai Core Hosting",
    desc: "Core voice servers and clinic databases run in Mumbai, India with strict row-level tenant isolation.",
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
    <section
      id="security"
      className="border-y border-slate-800 bg-[#071426] py-18 sm:py-22 px-4 sm:px-6 lg:px-8 text-white"
    >
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Full-Bleed Dark Obsidian Trust Vault with High-Contrast Compliance Seals */}
        <div className="rounded-3xl border border-white/15 bg-slate-950/60 p-7 sm:p-11 flex flex-col md:flex-row md:items-center justify-between gap-10 shadow-2xl">
          <div className="space-y-5 max-w-xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-200">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
              Clinical Privacy &amp; Governance
            </div>
            <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] text-white leading-[1.12]">
              Built for clinical privacy &amp; DPDP Act 2023.
            </h2>

            <p className="text-[15px] sm:text-base text-slate-300 leading-relaxed">
              Patient records stay isolated per clinic on encrypted Mumbai servers—or deploy a private VPC / on-premise stack powered by{" "}
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-white/20 pl-1.5 pr-2.5 py-0.5 text-sm font-semibold text-gray-950 shadow-2xs align-baseline">
                <Image
                  src="/logos/myna.png"
                  alt="Myna"
                  width={18}
                  height={18}
                  className="w-4 h-4 rounded-full object-contain"
                />
                <span>Myna</span>
              </span>{" "}
              speech models for multi-hospital groups.
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <Link
                href="/privacy"
                className="inline-flex items-center justify-center rounded-full bg-white hover:bg-slate-100 px-5 py-2.5 text-xs sm:text-sm font-semibold text-gray-950 transition-colors shadow-xs"
              >
                Trust &amp; Privacy Center
              </Link>
              <Link
                href="/data-deletion"
                className="text-xs sm:text-sm font-medium text-teal-300 hover:text-teal-200 underline underline-offset-4"
              >
                DPDP Data Deletion Policy
              </Link>
            </div>
          </div>

          {/* 2x2 User-Uploaded Compliance Seals on Crisp Elevated White Tiles */}
          <div className="space-y-2 shrink-0 self-start md:self-center">
            <div className="grid grid-cols-2 gap-4">
              {COMPLIANCE_BADGES.map((badge) => (
                <div
                  key={badge.name}
                  className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border border-white/20 bg-white p-1.5 flex items-center justify-center shadow-lg overflow-hidden"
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
            <p className="text-[10.5px] text-slate-400 text-center">
              Privacy controls &amp; infrastructure security alignment
            </p>
          </div>
        </div>

        {/* Click-to-Expand Security Safeguards */}
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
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
                      ? "border-teal-400/60 bg-white/10 text-white shadow-xs"
                      : "border-white/10 bg-white/[0.04] text-slate-200 hover:border-white/25 hover:bg-white/[0.08]"
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isOpen ? "text-teal-300" : "text-slate-300"
                      }`}
                    />
                    <span className="text-xs sm:text-[13px] font-medium">
                      {card.title}
                    </span>
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 shrink-0 transition-transform ${
                      isOpen ? "rotate-180 text-teal-300" : "text-slate-400"
                    }`}
                  />
                </button>
              );
            })}
          </div>

          {activeDetail && (
            <div className="rounded-xl border border-white/15 bg-slate-950/70 px-4 py-3 text-xs sm:text-[13px] text-slate-200 flex flex-wrap items-center gap-2">
              <span className="font-semibold text-teal-300">{activeDetail.title}:</span>
              <span>{activeDetail.desc}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
