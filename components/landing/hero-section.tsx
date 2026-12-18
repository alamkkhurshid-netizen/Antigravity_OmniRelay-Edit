import Link from "next/link";
import { ArrowRight, CheckCircle2, Globe2, ShieldCheck } from "lucide-react";
import { AnimatedGridPattern } from "@/components/magicui/animated-grid-pattern";
import { PatientExperienceSandbox } from "@/components/sandbox/patient-experience-sandbox";

export function HeroSection() {
  return (
    <section className="relative pt-24 pb-14 lg:pt-28 lg:pb-16 overflow-hidden bg-gradient-to-b from-white via-[#F8FAFC] to-white border-b border-slate-200/70">
      <AnimatedGridPattern strokeColor="rgba(8, 127, 185, 0.08)" />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/3 w-[680px] h-[420px] rounded-full bg-gradient-to-tr from-[#087fb9]/10 via-[#18bfc5]/10 to-transparent blur-3xl"
      />

      <div className="relative z-10 max-w-7xl mx-auto px-6 grid lg:grid-cols-[1.02fr_0.98fr] gap-10 lg:gap-12 items-center">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#071426]/[0.04] border border-slate-200/90 mb-5">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[11px] font-bold text-[#071426] uppercase tracking-wider">
              AI Voice &amp; WhatsApp Operating Layer · Any Business
            </span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-[56px] leading-[1.04] font-semibold tracking-[-0.03em] text-[#071426] mb-5">
            Your front desk, automated in your language.{" "}
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#087fb9] to-[#18bfc5]">
              Built for any workflow.
            </span>
          </h1>

          <p className="text-base lg:text-[17px] text-slate-600 leading-relaxed max-w-xl mb-7">
            Connect multilingual AI voice calls, zero-markup WhatsApp automation, live calendar
            scheduling, and automated reviews into one operating system. Test our live{" "}
            <strong className="text-[#071426]">Clinic Voice Flagship Flow</strong> right now or
            customize your own workflow.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
            <Link
              href="/login?mode=signup"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 h-12 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-bold shadow-lg shadow-[#F97316]/20 transition-all hover:-translate-y-0.5"
            >
              <span>Customize Your Workflow</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/clinics"
              className="w-full sm:w-auto inline-flex items-center justify-center px-6 h-12 rounded-xl bg-white text-[#071426] text-sm font-semibold border border-slate-200 hover:border-slate-300 hover:bg-slate-50 transition-all shadow-xs"
            >
              Explore Clinics OS
            </Link>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-200/80 grid grid-cols-3 gap-4 w-full max-w-lg text-left">
            <div className="flex items-start gap-2">
              <Globe2 className="w-4 h-4 text-[#087fb9] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-[#071426]">EN · HI · BN</div>
                <div className="text-[11px] text-slate-500">Live language switch</div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-[#071426]">0% WA Markup</div>
                <div className="text-[11px] text-slate-500">Pay Meta directly</div>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-[#087fb9] shrink-0 mt-0.5" />
              <div>
                <div className="text-xs font-bold text-[#071426]">DPDP + DND</div>
                <div className="text-[11px] text-slate-500">Tenant isolated</div>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive First-Glance Sandbox */}
        <div className="relative w-full">
          <PatientExperienceSandbox surface="home" />
        </div>
      </div>
    </section>
  );
}
