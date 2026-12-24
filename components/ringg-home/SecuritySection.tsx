"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Lock, Server, ShieldCheck, HeartPulse, ChevronDown } from "lucide-react";

const INFRA_AND_ALIGNMENT_BADGES = [
  {
    name: "ISO 27001 (Infra)",
    note: "Infra providers",
    src: "/logos/compliance/iso27001-user.png",
  },
  {
    name: "SOC 2 (Infra)",
    note: "Own audit 2027",
    src: "/logos/compliance/soc2-user.png",
  },
  {
    name: "GDPR Controls",
    note: "Design aligned",
    src: "/logos/compliance/gdpr-user.png",
  },
  {
    name: "HIPAA Controls",
    note: "Controls only",
    src: "/logos/compliance/hipaa-user.png",
  },
];

const SECURITY_CARDS = [
  {
    icon: Server,
    title: "Mumbai Core Hosting",
    desc: "Core voice servers and clinic databases run in Mumbai, India with strict row-level isolation per clinic. Call recordings purge automatically after 30 days.",
  },
  {
    icon: ShieldCheck,
    title: "DPDP Act 2023",
    desc: "Itemised consent tracking, WhatsApp opt-out suppression, audit logs, and configurable data retention aligned with India's DPDP Act.",
  },
  {
    icon: Lock,
    title: "TRAI Service-Call Hygiene",
    desc: "Reminders and alerts follow DLT guidelines, quiet hours (09:00–21:00 IST), and automated DND opt-outs.",
  },
  {
    icon: HeartPulse,
    title: "Non-Diagnostic Guardrails",
    desc: "Emergencies bypass the booking agent immediately: Maya stops the flow, instructs the caller to dial 108, and rings your desk.",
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
        {/* Full-Bleed Dark Obsidian Trust & Infrastructure Transparency Card */}
        <div className="rounded-3xl border border-white/15 bg-slate-950/60 p-7 sm:p-11 grid md:grid-cols-12 gap-8 items-start shadow-2xl">
          <div className="md:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-teal-200">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-300" />
              Clinical Privacy &amp; Honest Infrastructure Disclosures
            </div>
            <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] text-white leading-[1.12]">
              Built for Mumbai data residency &amp; transparent governance.
            </h2>

            <p className="text-[15px] sm:text-base text-slate-300 leading-relaxed">
              Synthycon is built deliberately on the administrative side of clinic operations—orchestrating{" "}
              <strong className="text-white font-semibold">Maya on the Myna Voice Engine</strong>{" "}
              (powered by Sarvam, Deepgram, Gemini, Cartesia &amp; Groq) without diagnosing, advising, or gating reviews.
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <Link
                href="/security"
                className="inline-flex items-center justify-center rounded-full bg-white hover:bg-slate-100 px-5 py-2.5 text-xs sm:text-sm font-semibold text-gray-950 transition-colors shadow-xs"
              >
                Security &amp; Compliance Page
              </Link>
              <Link
                href="/privacy"
                className="text-xs sm:text-sm font-medium text-teal-300 hover:text-teal-200 underline underline-offset-4"
              >
                Privacy Policy
              </Link>
              <Link
                href="/data-deletion"
                className="text-xs sm:text-sm font-medium text-slate-300 hover:text-white underline underline-offset-4"
              >
                DPDP Data Deletion
              </Link>
            </div>
          </div>

          {/* Honest 4-Part Disclosure Block (replaces uncertified seals) */}
          <div className="md:col-span-5 rounded-2xl border border-white/15 bg-white/[0.04] p-5 space-y-3.5 text-xs text-slate-300 leading-relaxed">
            <div>
              <div className="font-semibold text-teal-300">Where your data lives</div>
              <div>
                Voice orchestration and clinic databases run in Mumbai, India, with row-level tenant isolation per clinic. Call recordings purge automatically after 30 days.
              </div>
            </div>
            <div>
              <div className="font-semibold text-teal-300">Whose certifications these are</div>
              <div>
                Synthycon runs on <strong className="text-white">Supabase, Vercel, Plivo &amp; Razorpay</strong> — cloud infrastructure independently certified to SOC 2 Type II and ISO 27001. Those certificates belong to them.
              </div>
            </div>
            <div>
              <div className="font-semibold text-amber-300">What we are not yet</div>
              <div>
                Synthycon itself is not yet independently certified and does not issue HIPAA BAAs. Our own SOC 2 audit is planned for 2027. We would rather tell you plainly than show a badge we did not earn.
              </div>
            </div>
            <div className="pt-2 border-t border-white/10 text-slate-200">
              <strong className="text-white">THERASYNERGY BIOMEDEX LLP</strong> · LLPIN: ACJ-4420 · Gandhi Nagar, Kolkata 700114 ·{" "}
              <Link href="/contact" className="text-teal-300 underline">Contact</Link>
            </div>

            {/* Subtle understated 4-logo reference row with explicit infra/alignment scope */}
            <div className="pt-2 border-t border-white/10">
              <div className="text-xs text-slate-400 mb-2">
                Partner infra standards &amp; control alignment (not Synthycon entity certifications):
              </div>
              <div className="grid grid-cols-2 gap-2">
                {INFRA_AND_ALIGNMENT_BADGES.map((badge) => (
                  <div
                    key={badge.name}
                    title={`${badge.name} — ${badge.note}`}
                    className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.06] px-2 py-1.5"
                  >
                    <div className="h-7 w-7 rounded bg-white p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
                      <Image
                        src={badge.src}
                        alt={badge.name}
                        width={28}
                        height={28}
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="min-w-0 leading-tight">
                      <div className="text-xs font-medium text-slate-200 truncate">{badge.name.replace(" (Infra)", "")}</div>
                      <div className="text-xs text-slate-400 truncate">{badge.note}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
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
