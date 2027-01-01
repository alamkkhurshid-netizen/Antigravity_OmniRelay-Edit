"use client";

import { useEffect, useState } from "react";
import {
  PhoneCall,
  MessageCircle,
  FileText,
  Globe,
  CheckCircle2,
  ArrowDown,
} from "lucide-react";

type ChannelKey = "voice" | "whatsapp" | "carepass" | "web";

type ChannelWorkflowConfig = {
  label: string;
  badge: string;
  title: string;
  subtitle: string;
  bullets: string[];
  nodes: Array<{ step: string; title: string; detail: string }>;
  icon: React.ComponentType<{ className?: string }>;
};

const CHANNEL_WORKFLOWS: Record<ChannelKey, ChannelWorkflowConfig> = {
  voice: {
    label: "Voice Calls",
    badge: "PSTN + WhatsApp Call",
    title: "24/7 Multilingual Phone & WhatsApp Calling",
    subtitle:
      "Maya picks up inbound calls, dials reminders, qualifies ad clicks, and hands off to reception with full call context.",
    bullets: [
      "Auto-switches across English, Hindi, Bengali & regional accents",
      "Real-time slot verification before confirming appointments",
      "Emergencies bypass booking: tells callers to dial 108 and transfers to desk",
    ],
    nodes: [
      { step: "Trigger", title: "Inbound or Reminder Call", detail: "Patient dials reception or triggers missed-call recovery." },
      { step: "Reason", title: "Maya Multilingual Engine", detail: "Detects script, checks live PDF tariffs & doctor roster." },
      { step: "Action", title: "Lock Slot & Deposit", detail: "Confirms chamber time & sends optional Razorpay link." },
      { step: "Sync", title: "WhatsApp + Review Invite", detail: "Sends clinic map pin, 24h reminders & post-visit check-in." },
    ],
    icon: PhoneCall,
  },
  whatsapp: {
    label: "WhatsApp",
    badge: "Direct Meta WABA",
    title: "Zero-Markup WhatsApp Business Cloud API",
    subtitle:
      "Send instant booking confirmations, 24h/2h OPD reminders, brochures, and broadcasts.",
    bullets: [
      "0% markup on Meta WhatsApp API conversation charges",
      "Interactive doctor directory, slot picker & pay-at-clinic flow",
      "1-click OT delay alerts & waitlist slot backfill",
    ],
    nodes: [
      { step: "Trigger", title: "WhatsApp Message or Scan", detail: "Patient taps Click-to-WhatsApp ad or reception QR poster." },
      { step: "Reason", title: "Slot & Brochure Lookup", detail: "Shares doctor schedule, fee schedule & PDF brochure." },
      { step: "Action", title: "1-Tap Booking Confirmed", detail: "Reserves verified time slot without front-desk friction." },
      { step: "Sync", title: "Calendar & Reminder Queue", detail: "Triggers automated 24h/2h reminders directly on Meta API." },
    ],
    icon: MessageCircle,
  },
  carepass: {
    label: "Care Pass & Rx",
    badge: "Clinical Follow-Up",
    title: "Printable Digital Rx & Patient Care Pass",
    subtitle:
      "Deliver clean 2-page prescriptions with automated medicine reminders right to the patient’s phone.",
    bullets: [
      "Specialty-mapped conditions & rapid medicine protocol lookup",
      "Auto-dispatched to WhatsApp immediately after consultation",
      "Zero-login Patient Care Pass with dose timing alerts",
    ],
    nodes: [
      { step: "Trigger", title: "Doctor Issues Digital Rx", detail: "Clinician completes consultation in Doctor Workspace." },
      { step: "Reason", title: "Parse Medications & Follow-up", detail: "Extracts dosage schedules, lab tests & return date." },
      { step: "Action", title: "Generate 2-Page PDF + Pass", detail: "Builds verified QR Care Passport linked to mobile ID." },
      { step: "Sync", title: "Voice & WhatsApp Adherence", detail: "Activates pill reminders & post-visit review invites." },
    ],
    icon: FileText,
  },
  web: {
    label: "Web & Ads",
    badge: "Meta CAPI + Reviews",
    title: "QR, Booking Links & Closed-Loop Ad Attribution",
    subtitle:
      "Connect Instagram, Google Ads, and walk-in QR posters straight into one live queue.",
    bullets: [
      "Mobile-first booking links mapped per clinic & doctor",
      "Verified walk-in conversions synced back to Meta CAPI",
      "Post-visit service recovery alerts + one-tap Google review invitations",
    ],
    nodes: [
      { step: "Trigger", title: "Ad Click or QR Scan", detail: "Visitor arrives from Google, Instagram, or clinic standee." },
      { step: "Reason", title: "Match Doctor & Locality", detail: "Pre-fills clinic location, timings & fee transparency." },
      { step: "Action", title: "Instant Token Issued", detail: "Confirms appointment & delivers WhatsApp arrival pass." },
      { step: "Sync", title: "ROAS Closed-Loop Feedback", detail: "Reports verified clinic walk-in conversion back to ad engine." },
    ],
    icon: Globe,
  },
};

const CHANNEL_ORDER: ChannelKey[] = ["voice", "whatsapp", "carepass", "web"];

export function WorkflowAndChannelsSection() {
  const [channel, setChannel] = useState<ChannelKey>("voice");
  const [autoCycle, setAutoCycle] = useState(true);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (!autoCycle || hovered) return;
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    const timer = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      setChannel((prev) => {
        const idx = CHANNEL_ORDER.indexOf(prev);
        return CHANNEL_ORDER[(idx + 1) % CHANNEL_ORDER.length];
      });
    }, 3600);
    return () => window.clearInterval(timer);
  }, [autoCycle, hovered]);

  const current = CHANNEL_WORKFLOWS[channel];
  const ChannelIcon = current.icon;

  return (
    <section
      className="border-y border-gray-200/80 bg-[#F8FAFC] py-18 sm:py-22 px-4 sm:px-6 lg:px-8"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="max-w-6xl mx-auto space-y-10">
        {/* Unified Header + Channel Switcher */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
              One agent. Every channel. One canvas.
            </h2>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              Orchestrate voice pickup, WhatsApp, Care Pass delivery, and closed-loop ad attribution inside one unified workflow engine.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Channel workflows"
            className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-gray-200 bg-white p-1.5 shadow-2xs"
          >
            {CHANNEL_ORDER.map((key) => {
              const item = CHANNEL_WORKFLOWS[key];
              const isActive = channel === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => {
                    setChannel(key);
                    setAutoCycle(false);
                  }}
                  className={`rounded-xl px-3.5 py-2 text-xs sm:text-[13px] font-medium transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                    isActive
                      ? "bg-[#071426] text-white shadow-xs"
                      : "text-gray-700 hover:bg-gray-100 hover:text-gray-950"
                  }`}
                >
                  {isActive && autoCycle && (
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
                  )}
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Unified Single Frame: Left Live 4-Step Pipeline + Right Channel Capabilities */}
        <div className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-9 shadow-xs grid grid-cols-1 lg:grid-cols-[1.05fr_1fr] gap-8 items-stretch">
          {/* Left: Dynamic 4-Step Canvas for Active Channel */}
          <div className="rounded-2xl border border-gray-200/80 bg-[#F8FAFC] p-5 flex flex-col justify-between space-y-2">
            {current.nodes.map((node, idx) => (
              <div key={node.step}>
                <div className="rounded-xl border border-gray-200/90 bg-white px-4 py-3 shadow-2xs flex items-start gap-3">
                  <span className="shrink-0 rounded-md bg-[#071426] text-white px-2 py-0.5 text-xs font-mono font-semibold mt-0.5">
                    0{idx + 1} · {node.step}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-gray-950">{node.title}</div>
                    <p className="text-xs text-gray-600 mt-0.5 leading-snug">{node.detail}</p>
                  </div>
                </div>
                {idx < current.nodes.length - 1 && (
                  <div className="flex justify-center py-0.5">
                    <ArrowDown className="w-3.5 h-3.5 text-teal-600/70" />
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Right: Active Channel Guarantee Panel */}
          <div className="flex flex-col justify-between space-y-6 py-1">
            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200/80 text-teal-700 flex items-center justify-center">
                  <ChannelIcon className="w-5 h-5" />
                </div>
                <span className="inline-flex w-fit rounded-full border border-gray-200 bg-gray-50 px-3 py-1 text-xs font-medium text-gray-700">
                  {current.badge}
                </span>
              </div>

              <h3 className="text-2xl font-semibold text-gray-950 tracking-tight">
                {current.title}
              </h3>
              <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
                {current.subtitle}
              </p>
            </div>

            <div className="rounded-2xl border border-gray-200/80 bg-gray-50/70 p-5 space-y-3">
              {current.bullets.map((bullet) => (
                <div key={bullet} className="flex items-start gap-2.5 text-sm text-gray-800">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 mt-0.5 shrink-0" />
                  <span>{bullet}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
