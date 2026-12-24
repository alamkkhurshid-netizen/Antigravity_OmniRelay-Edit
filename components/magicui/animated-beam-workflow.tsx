import {
  CalendarCheck,
  FileText,
  Globe,
  MessageCircle,
  PhoneCall,
  Sparkles,
  Star,
} from "lucide-react";

const INPUTS = [
  {
    icon: PhoneCall,
    title: "Voice Calls (EN · HI · BN)",
    sub: "24/7 inbound + reminders",
    accent: "text-[#087fb9] bg-[#087fb9]/10 border-[#087fb9]/20",
  },
  {
    icon: MessageCircle,
    title: "WhatsApp Cloud API",
    sub: "0% markup · Meta direct",
    accent: "text-emerald-600 bg-emerald-50 border-emerald-200",
  },
  {
    icon: Globe,
    title: "QR & Booking Links",
    sub: "Walk-ins, social & web",
    accent: "text-[#F97316] bg-[#F97316]/10 border-[#F97316]/20",
  },
];

const OUTPUTS = [
  {
    icon: CalendarCheck,
    title: "Calendar Bookings",
    sub: "Checks leaves & slots",
    badge: "Synced",
  },
  {
    icon: FileText,
    title: "2-Page Digital Rx",
    sub: "Specialty triage + .ics",
    badge: "Auto PDF",
  },
  {
    icon: Sparkles,
    title: "Care Pass PWA",
    sub: "₹0 patient VIP portal",
    badge: "WhatsApp",
  },
  {
    icon: Star,
    title: "Zero-Gating Reviews",
    sub: "Equal invite + desk alert",
    badge: "Policy-Safe",
  },
];

export function AnimatedBeamWorkflow() {
  return (
    <div
      id="beam-workflow-card"
      className="relative w-full rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6 shadow-[0_24px_70px_-25px_rgba(7,20,38,0.12)] overflow-hidden"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5 mb-5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 font-mono">
            SYNTHYCON REAL-TIME ORCHESTRATION
          </span>
        </div>
        <span className="rounded-full bg-[#071426] px-2.5 py-0.5 text-[10px] font-bold text-white font-mono">
          Maya on Myna Engine
        </span>
      </div>

      <div className="relative grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] gap-3 items-center">
        {/* Left Inputs */}
        <div className="min-w-0 space-y-2.5 relative z-10">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Customer Channels
          </div>
          {INPUTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-center gap-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3 py-2.5 shadow-xs transition hover:bg-white hover:border-[#087fb9]/40"
              >
                <div
                  className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${item.accent}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[#071426] leading-snug">
                    {item.title}
                  </div>
                  <div className="text-[11px] text-slate-500 leading-snug">
                    {item.sub}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Center Beam + Hub */}
        <div className="flex flex-col items-center justify-center py-1 relative z-10">
          <div className="hidden md:flex items-center gap-1">
            <svg width="28" height="140" viewBox="0 0 28 140" fill="none" className="shrink-0">
              <path d="M0 24 C14 24 14 70 28 70" stroke="#087fb9" strokeOpacity="0.25" strokeWidth="1.5" />
              <path d="M0 70 L28 70" stroke="#087fb9" strokeOpacity="0.25" strokeWidth="1.5" />
              <path d="M0 116 C14 116 14 70 28 70" stroke="#087fb9" strokeOpacity="0.25" strokeWidth="1.5" />
              <path d="M0 24 C14 24 14 70 28 70" stroke="#18bfc5" strokeWidth="2" className="synthycon-beam-path" />
              <path d="M0 70 L28 70" stroke="#18bfc5" strokeWidth="2" className="synthycon-beam-path" />
              <path d="M0 116 C14 116 14 70 28 70" stroke="#F97316" strokeWidth="2" className="synthycon-beam-path" />
            </svg>

            <div className="relative flex flex-col items-center justify-center rounded-2xl bg-[#071426] border border-white/15 px-3.5 py-5 text-center shadow-xl min-w-[114px]">
              <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center mb-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/logos/synthycon-symbol-reverse.svg"
                  alt="Synthycon Core"
                  className="w-5 h-5 object-contain"
                />
              </div>
              <div className="text-xs font-extrabold text-white tracking-tight">
                Synthycon AI
              </div>
              <div className="text-[10px] text-[#18bfc5] font-mono mt-0.5 leading-tight">
                RAG · Calendar
              </div>
            </div>

            <svg width="28" height="170" viewBox="0 0 28 170" fill="none" className="shrink-0">
              <path d="M0 85 C14 85 14 22 28 22" stroke="#087fb9" strokeOpacity="0.25" strokeWidth="1.5" />
              <path d="M0 85 C14 85 14 64 28 64" stroke="#087fb9" strokeOpacity="0.25" strokeWidth="1.5" />
              <path d="M0 85 C14 85 14 106 28 106" stroke="#087fb9" strokeOpacity="0.25" strokeWidth="1.5" />
              <path d="M0 85 C14 85 14 148 28 148" stroke="#087fb9" strokeOpacity="0.25" strokeWidth="1.5" />
              <path d="M0 85 C14 85 14 22 28 22" stroke="#18bfc5" strokeWidth="2" className="synthycon-beam-path" />
              <path d="M0 85 C14 85 14 64 28 64" stroke="#18bfc5" strokeWidth="2" className="synthycon-beam-path" />
              <path d="M0 85 C14 85 14 106 28 106" stroke="#10B981" strokeWidth="2" className="synthycon-beam-path" />
              <path d="M0 85 C14 85 14 148 28 148" stroke="#F97316" strokeWidth="2" className="synthycon-beam-path" />
            </svg>
          </div>

          <div className="md:hidden w-full rounded-2xl bg-[#071426] px-4 py-3 text-center shadow-lg flex items-center justify-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/brand/logos/synthycon-symbol-reverse.svg"
              alt="Synthycon Core"
              className="w-5 h-5 object-contain"
            />
            <span className="text-xs font-extrabold text-white">
              Synthycon AI Orchestration
            </span>
          </div>
        </div>

        {/* Right Outputs */}
        <div className="min-w-0 space-y-2.5 relative z-10">
          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
            Automated Execution
          </div>
          {OUTPUTS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex items-start gap-2.5 rounded-2xl border border-slate-200/80 bg-white px-3 py-2.5 shadow-xs transition hover:border-[#087fb9]/40"
              >
                <div className="w-8 h-8 rounded-lg bg-[#071426]/5 text-[#071426] flex items-center justify-center shrink-0 mt-0.5">
                  <Icon className="w-4 h-4 text-[#087fb9]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs font-bold text-[#071426] leading-snug">
                      {item.title}
                    </span>
                    <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 font-mono">
                      {item.badge}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 leading-snug mt-0.5">
                    {item.sub}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
