import Link from "next/link";
import { ArrowRight, FileText, MessageCircle, Mic, Star } from "lucide-react";

const MODULES = [
  {
    icon: Mic,
    title: "Maya Voice Receptionist",
    badge: "Inbound + Outbound",
    desc: "Answers missed & after-hours calls naturally in English, Hindi, and Bengali, handles slot rescheduling, and runs 24h/2h reminder campaigns.",
    href: "/solutions/ai-voice-receptionist",
  },
  {
    icon: FileText,
    title: "2-Page Digital Rx & Triage",
    badge: "736 Specialty Conditions",
    desc: "Issue structured 2-page prescriptions in seconds with specialty-mapped diagnoses, OTC + custom formulary lookup, and one-tap WhatsApp delivery.",
    href: "/clinics",
  },
  {
    icon: MessageCircle,
    title: "Zero-Markup WhatsApp & Care Pass",
    badge: "Direct Meta Billing",
    desc: "Give patients a ₹0 Care Pass PWA with offline .ics medicine alarms and lab report uploads—while paying Meta directly with 0% markup.",
    href: "/pricing#simulator",
  },
  {
    icon: Star,
    title: "5★ Google Review Shield",
    badge: "Automated Day-After Call",
    desc: "Checks post-visit satisfaction via AI voice/WhatsApp: routes happy 4–5★ patients straight to Google Maps and escalates issues privately.",
    href: "/clinics",
  },
];

export function ExecutiveAgentsSection() {
  return (
    <section
      id="agents"
      className="py-16 lg:py-20 bg-[#F8FAFC] border-y border-slate-200/70"
    >
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <span className="text-[11px] font-bold uppercase tracking-widest text-[#087fb9] block mb-2">
              Production Modules
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#071426]">
              Everything built to run your front desk end-to-end.
            </h2>
          </div>
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#087fb9] hover:text-[#071426]"
          >
            Simulate your monthly cost <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            return (
              <Link
                key={mod.title}
                href={mod.href}
                className="group rounded-2xl bg-white border border-slate-200/80 p-6 flex flex-col justify-between shadow-xs hover:border-[#087fb9]/50 hover:shadow-md transition-all"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-4">
                    <div className="w-10 h-10 rounded-xl bg-[#071426] text-[#18bfc5] flex items-center justify-center">
                      <Icon className="w-5 h-5" />
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600">
                      {mod.badge}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#071426] mb-2">
                    {mod.title}
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{mod.desc}</p>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 inline-flex items-center gap-1.5 text-xs font-bold text-[#087fb9] group-hover:text-[#F97316] transition-colors">
                  <span>Inspect module</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
