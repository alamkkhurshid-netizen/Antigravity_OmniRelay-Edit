import Link from "next/link";
import Image from "next/image";
import { Lock, Server, ShieldCheck, HeartPulse } from "lucide-react";

const COMPLIANCE_BADGES = [
  {
    name: "GDPR Ready",
    src: "/logos/compliance/gdpr-badge.svg",
  },
  {
    name: "HIPAA Aligned",
    src: "/logos/compliance/hipaa-badge.svg",
  },
  {
    name: "AICPA SOC 2 Controls",
    src: "/logos/compliance/aicpa-soc2.svg",
  },
  {
    name: "ISO 27001 Standards",
    src: "/logos/compliance/iso-27001.png",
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
    title: "DPDP Act 2023 Framework",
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
  return (
    <section id="security" className="bg-white py-20 sm:py-24 px-5 sm:px-8 border-b border-gray-100">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Ringg-Style Main Split Card with Highlighted Myna Stack & Original 2x2 Compliance Badges */}
        <div className="rounded-3xl border border-gray-200 bg-[#FAFAFA] p-7 sm:p-12 flex flex-col md:flex-row md:items-center justify-between gap-10">
          <div className="space-y-5 max-w-lg">
            <h2 className="text-3xl sm:text-[42px] font-semibold tracking-tight text-gray-950 leading-[1.1]">
              Private when you need it.
            </h2>

            <p className="text-[15px] sm:text-base text-gray-600 leading-relaxed">
              Synthycon Voice deploys the whole stack on-premise or in your private cloud, with a
              small language model,{" "}
              <span className="inline-flex items-center rounded-md bg-teal-50 border border-teal-200 px-2 py-0.5 text-sm font-semibold text-teal-800 shadow-2xs">
                Myna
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

          {/* 2x2 Original Compliance Badges */}
          <div className="grid grid-cols-2 gap-4 shrink-0 self-start md:self-center">
            {COMPLIANCE_BADGES.map((badge) => (
              <div
                key={badge.name}
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl border border-gray-200/90 bg-white p-4 flex items-center justify-center shadow-2xs hover:border-gray-300 transition-colors"
                title={badge.name}
              >
                <Image
                  src={badge.src}
                  alt={badge.name}
                  width={84}
                  height={84}
                  className="w-full h-full object-contain"
                />
              </div>
            ))}
          </div>
        </div>

        {/* 4 Concise Posture Notes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {SECURITY_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="rounded-2xl border border-gray-200/80 bg-white p-5 space-y-2.5">
                <div className="w-8 h-8 rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-center text-gray-800">
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-semibold text-gray-950">{card.title}</h3>
                <p className="text-xs text-gray-500 leading-relaxed">{card.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
