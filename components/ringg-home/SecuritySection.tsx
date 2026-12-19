import Link from "next/link";
import { Lock, Server, ShieldCheck, HeartPulse } from "lucide-react";

const SECURITY_CARDS = [
  {
    icon: Server,
    title: "Mumbai Core Hosting",
    desc: "Core voice processing servers and tenant databases run in Mumbai, India with strict row-level isolation.",
  },
  {
    icon: ShieldCheck,
    title: "DPDP Act 2023 Framework",
    desc: "Itemised patient consent tracking, WhatsApp opt-out suppression, audit logs, and configurable retention.",
  },
  {
    icon: Lock,
    title: "TRAI Service-Call Hygiene",
    desc: "Operational reminders and booking alerts respect DLT guidelines, quiet hours, and automated DND opt-outs.",
  },
  {
    icon: HeartPulse,
    title: "Non-Diagnostic Guardrails",
    desc: "Never gives medical diagnoses or drug advice — urgent clinical cases trigger 108 guidance and desk alerts.",
  },
];

export function SecuritySection() {
  return (
    <section id="security" className="bg-gray-50/60 py-20 sm:py-24 px-6 border-b border-gray-100">
      <div className="max-w-6xl mx-auto space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-950">
              Private when you need it.
            </h2>
            <p className="text-base text-gray-500">
              Engineered for healthcare confidentiality, telecom compliance, and full tenant isolation.
            </p>
          </div>
          <Link
            href="/privacy"
            className="text-sm font-medium text-gray-900 underline underline-offset-4 hover:text-gray-600"
          >
            Read Privacy &amp; Data Deletion Policy
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {SECURITY_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="rounded-2xl border border-gray-200 bg-white p-6 space-y-3">
                <div className="w-9 h-9 rounded-lg border border-gray-200 bg-gray-50 flex items-center justify-center text-gray-800">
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
