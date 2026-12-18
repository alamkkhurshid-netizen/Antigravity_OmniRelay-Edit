"use client";

import { useState } from "react";
import { AnimatedBeamWorkflow } from "@/components/magicui/animated-beam-workflow";

const DELIVERABLES = [
  {
    key: "KNOWLEDGE RAG",
    title: "Instant Document & Roster Grounding",
    desc: "Upload doctor rosters, fees, SOPs, service menus, or PDF brochures. Synthycon indexes your data automatically so Voice AI and WhatsApp never hallucinate pricing or timings.",
    metric: "100% factual tariff & schedule lookup",
  },
  {
    key: "META WABA DIRECT",
    title: "Meta Embedded Signup · 0% Markup",
    desc: "Connect your official WhatsApp Business Account in 1 click. Utility templates, 24h reminders, and Digital Rx PDFs bill directly from Meta to you with zero Synthycon per-message overcharge.",
    metric: "₹0.12 Utility · Paid directly to Meta",
  },
  {
    key: "HUMAN HANDOFF",
    title: "Shared Team Inbox & Warm Call Transfer",
    desc: "When a caller needs urgent help or a receptionist, Maya bridges the call straight to your desk phone and halts AI minute billing—while keeping full transcripts in your shared CRM.",
    metric: "Stops AI billing on transfer",
  },
  {
    key: "5-MIN ONBOARDING",
    title: "Zero-Code Multi-Branch Setup",
    desc: "Import rosters via CSV, configure department routing, and test your phone number inside our live sandbox before forwarding your business DID.",
    metric: "No engineering team required",
  },
];

export function DeliverablesSection() {
  const [flow, setFlow] = useState(0);
  const current = DELIVERABLES[flow];

  return (
    <section
      id="solutions"
      className="py-16 lg:py-20 bg-[#F8FAFC] border-y border-slate-200/70"
    >
      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-8 lg:gap-10 items-center">
        <div className="lg:col-span-5">
          <span className="text-[11px] font-bold text-[#087fb9] tracking-widest uppercase block mb-2">
            Unified Architecture
          </span>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#071426] leading-tight mb-6">
            Every channel, connected into{" "}
            <span className="text-slate-400">one source of truth.</span>
          </h2>

          <div className="flex flex-wrap gap-2 mb-6">
            {DELIVERABLES.map((d, i) => (
              <button
                key={d.key}
                type="button"
                onClick={() => setFlow(i)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                  flow === i
                    ? "bg-[#071426] text-white shadow-sm"
                    : "bg-white border border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                {d.key}
              </button>
            ))}
          </div>

          <div className="rounded-2xl bg-white border border-slate-200/90 p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-mono font-bold text-[#087fb9]">
                0{flow + 1} / ARCHITECTURE
              </span>
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                {current.metric}
              </span>
            </div>
            <h3 className="text-lg font-bold text-[#071426] mb-2">{current.title}</h3>
            <p className="text-sm text-slate-600 leading-relaxed">{current.desc}</p>
          </div>
        </div>

        <div className="lg:col-span-7 min-w-0">
          <AnimatedBeamWorkflow />
        </div>
      </div>
    </section>
  );
}
