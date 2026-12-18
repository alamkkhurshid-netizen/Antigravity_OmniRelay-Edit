import { BrainCircuit, Search, UserCheck, Zap } from "lucide-react";

const STEPS = [
  {
    num: "01",
    icon: BrainCircuit,
    title: "Detect Intent & Language",
    desc: "Auto-recognizes English, Hindi, or Bengali within the first second of speech or WhatsApp text.",
    tag: "EN · HI · BN",
  },
  {
    num: "02",
    icon: Search,
    title: "Check Live Calendar & Rules",
    desc: "Reads real doctor sitting hours, leave exceptions, prep rules, and inventory before speaking.",
    tag: "Real-Time CRM",
  },
  {
    num: "03",
    icon: Zap,
    title: "Confirm, Dispatch & Collect",
    desc: "Books the slot, fires WhatsApp Care Pass or brochure PDF, and generates UPI/deposit links.",
    tag: "Zero Manual Work",
  },
  {
    num: "04",
    icon: UserCheck,
    title: "Follow Up & Protect 5★",
    desc: "Runs 24h/2h reminders, post-visit satisfaction calls, and escalates urgent cases to staff.",
    tag: "Closed Loop",
  },
];

export function AgenticWorkflowSection() {
  return (
    <section className="py-16 lg:py-20 bg-[#071426] text-white">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#18bfc5] block mb-2">
              Execution Loop
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
              From caller signal to booked outcome in under 60 seconds.
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-400">
            Dual-Carrier Failover · Exotel + Plivo
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div
                key={step.num}
                className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 flex flex-col justify-between hover:border-[#18bfc5]/40 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="w-9 h-9 rounded-xl bg-[#18bfc5]/15 border border-[#18bfc5]/30 text-[#18bfc5] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-mono font-bold text-slate-400">
                      {step.num}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-white mb-1.5">{step.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{step.desc}</p>
                </div>

                <div className="mt-5 pt-3 border-t border-white/10 text-[10px] font-mono font-bold uppercase tracking-wider text-[#FB923C]">
                  {step.tag}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
