"use client";

import { useState } from "react";
import { PhoneCall, MessageCircle, FileText, Globe, ArrowRight, CheckCircle2 } from "lucide-react";

type ChannelKey = "voice" | "whatsapp" | "carepass" | "web";

const CHANNEL_PREVIEW: Record<
  ChannelKey,
  {
    label: string;
    title: string;
    subtitle: string;
    bullets: string[];
    badge: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  voice: {
    label: "Voice Calls",
    title: "24/7 Multilingual Phone & WhatsApp Calling",
    subtitle: "Maya picks up inbound calls, dials reminders, qualifies ad clicks, and hands off seamlessly.",
    bullets: [
      "Auto-switches across English, Hindi, Bengali & regional accents",
      "Real-time slot verification before confirming appointments",
      "Instant 108 emergency guidance + desk escalation boundary",
    ],
    badge: "PSTN + WhatsApp Call",
    icon: PhoneCall,
  },
  whatsapp: {
    label: "WhatsApp",
    title: "Zero-Markup WhatsApp Business Cloud API",
    subtitle: "Send instant booking confirmations, 24h/2h OPD reminders, brochures, and broadcasts.",
    bullets: [
      "0% markup on Meta WhatsApp API conversation charges",
      "Interactive doctor directory, slot picker & pay-at-clinic flow",
      "1-click OT delay alerts & waitlist slot backfill",
    ],
    badge: "Direct Meta WABA",
    icon: MessageCircle,
  },
  carepass: {
    label: "Care Pass & Rx",
    title: "Printable Digital Rx & Patient Care Pass PWA",
    subtitle: "Deliver clean 2-page prescriptions with automated medicine reminders right to the patient's phone.",
    bullets: [
      "Specialty-mapped conditions & rapid medicine protocol lookup",
      "Auto-dispatched to WhatsApp immediately after consultation",
      "Zero-login Patient Care Pass with dose timing alerts",
    ],
    badge: "Clinical Follow-Up",
    icon: FileText,
  },
  web: {
    label: "Web & Ads",
    title: "QR, Booking Links & Closed-Loop Ad Attribution",
    subtitle: "Connect Instagram, Google Ads, and walk-in QR posters straight into one live queue.",
    bullets: [
      "Mobile-first booking links mapped per clinic & doctor",
      "Verified walk-in conversions synced back to Meta CAPI",
      "5★ Google review routing with private 1–3★ feedback shield",
    ],
    badge: "Meta CAPI + Reviews",
    icon: Globe,
  },
};

const CANVAS_NODES = [
  {
    step: "Trigger",
    title: "Inbound Call or Ad Click",
    detail: "PSTN call, WhatsApp click, QR scan, or web lead arrives 24/7.",
  },
  {
    step: "Reason",
    title: "Maya Multilingual Engine",
    detail: "Detects language, reads uploaded PDF tariffs & live schedules.",
  },
  {
    step: "Action",
    title: "Lock Slot & Collect Deposit",
    detail: "Books chamber slot, updates Google Calendar & triggers Razorpay.",
  },
  {
    step: "Sync",
    title: "WhatsApp, Care Pass & Reviews",
    detail: "Sends booking card, 24h/2h reminders & post-visit 5★ feedback guard.",
  },
];

export function WorkflowAndChannelsSection() {
  const [channel, setChannel] = useState<ChannelKey>("voice");
  const current = CHANNEL_PREVIEW[channel];
  const ChannelIcon = current.icon;

  return (
    <>
      {/* Any workflow. Any tool. One canvas. */}
      <section className="bg-gray-50/60 py-20 sm:py-24 px-6 border-b border-gray-100">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-950">
              Any workflow. Any tool. One canvas.
            </h2>
            <p className="text-base text-gray-500">
              Orchestrate voice pickup, live scheduling, payments, and WhatsApp follow-through from one continuous pipeline.
            </p>
          </div>

          <div className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-10">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-stretch">
              {CANVAS_NODES.map((node, idx) => (
                <div key={node.step} className="relative flex flex-col md:flex-row items-stretch gap-3">
                  <div className="flex-1 rounded-2xl border border-gray-200 bg-gray-50/70 p-5 flex flex-col justify-between space-y-3">
                    <span className="inline-flex w-fit rounded-full bg-white border border-gray-200 px-2.5 py-0.5 text-[11px] font-medium text-gray-600">
                      0{idx + 1} · {node.step}
                    </span>
                    <div className="space-y-1">
                      <h3 className="text-sm font-semibold text-gray-950">{node.title}</h3>
                      <p className="text-xs text-gray-500 leading-relaxed">{node.detail}</p>
                    </div>
                  </div>
                  {idx < CANVAS_NODES.length - 1 && (
                    <div className="hidden md:flex items-center justify-center text-gray-300 shrink-0">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* One agent. Every channel. */}
      <section className="bg-white py-20 sm:py-24 px-6 border-b border-gray-100">
        <div className="max-w-6xl mx-auto space-y-12">
          <div className="text-center max-w-2xl mx-auto space-y-2">
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-950">
              One agent. Every channel.
            </h2>
            <p className="text-base text-gray-500">
              Keep every call, WhatsApp chat, prescription card, and booking portal unified inside one workspace.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {(Object.keys(CHANNEL_PREVIEW) as ChannelKey[]).map((key) => {
              const active = channel === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setChannel(key)}
                  className={`rounded-full px-5 py-2 text-sm font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-gray-950 text-white"
                      : "border border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:text-gray-950"
                  }`}
                >
                  {CHANNEL_PREVIEW[key].label}
                </button>
              );
            })}
          </div>

          <div className="max-w-4xl mx-auto rounded-3xl border border-gray-200 bg-gray-50/60 p-7 sm:p-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-7 space-y-4">
              <span className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white px-3 py-1 text-xs font-medium text-gray-700">
                <ChannelIcon className="w-3.5 h-3.5 text-gray-950" />
                {current.badge}
              </span>
              <h3 className="text-2xl font-semibold tracking-tight text-gray-950">{current.title}</h3>
              <p className="text-sm text-gray-600 leading-relaxed">{current.subtitle}</p>
            </div>

            <div className="md:col-span-5 rounded-2xl border border-gray-200 bg-white p-5 space-y-3">
              {current.bullets.map((b) => (
                <div key={b} className="flex items-start gap-2.5 text-xs text-gray-700 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>{b}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
