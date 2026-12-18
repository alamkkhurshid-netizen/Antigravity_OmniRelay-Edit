import Link from "next/link";
import { PatientExperienceSandbox } from "@/components/sandbox/patient-experience-sandbox";

export function HeroSection() {
  return (
    <section className="relative pt-24 pb-12 lg:pt-28 lg:pb-14 overflow-hidden">
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-gradient-to-b from-[#087fb9]/5 to-transparent blur-3xl -z-10 pointer-events-none rounded-full opacity-40" />

      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-[1.02fr_0.98fr] gap-10 lg:gap-10 items-center">
        <div className="flex flex-col items-center text-center lg:items-start lg:text-left z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-50 border border-slate-200/80 mb-5">
            <span className="w-1.5 h-1.5 rounded-full bg-[#18bfc5] animate-pulse" />
            <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider">
              Custom AI Voice &amp; WhatsApp Workflows · Any Business
            </span>
          </div>

          <h1 className="text-4xl lg:text-[56px] leading-[1.05] font-semibold tracking-tight text-slate-900 mb-4">
            Your front desk,<br />
            automated in your language.<br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#087fb9] to-[#18bfc5]">
              Built for any workflow.
            </span>
          </h1>

          <p className="text-base lg:text-lg text-slate-600 leading-relaxed max-w-xl mb-7">
            Launch custom AI voice calls, WhatsApp automation, bookings, and follow-ups for clinics,
            hospitality, or retail—with <strong className="text-slate-900">0% WhatsApp API markup</strong>.
            Test our live <strong className="text-slate-900">Clinic Voice Flagship Flow</strong> right
            here or customize your own business flow.
          </p>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
            <Link
              href="/login?mode=signup"
              className="w-full sm:w-auto inline-flex items-center justify-center px-6 h-11 rounded-xl bg-gradient-to-r from-[#087fb9] to-[#18bfc5] text-white text-sm font-semibold hover:opacity-90 transition-all shadow-sm hover:shadow-md hover:-translate-y-0.5"
            >
              Customize Your Workflow →
            </Link>
            <Link
              href="/clinics"
              className="w-full sm:w-auto inline-flex items-center justify-center px-5 h-11 rounded-xl bg-white text-slate-700 text-sm font-semibold border border-slate-200 hover:bg-slate-50 transition-all"
            >
              Explore Clinics OS
            </Link>
          </div>

          <div className="mt-7 flex flex-wrap items-center justify-center lg:justify-start gap-4 text-left">
            <div className="flex items-center gap-2.5">
              <div className="flex -space-x-2">
                {["AM", "SG"].map((initials) => (
                  <div
                    key={initials}
                    className="w-8 h-8 rounded-full border-2 border-white flex items-center justify-center text-[10px] font-bold text-[#087fb9] bg-[#087fb9]/10 ring-1 ring-slate-200"
                  >
                    {initials}
                  </div>
                ))}
              </div>
              <div className="flex flex-col">
                <span className="text-xs font-bold text-slate-900">EN · HI · BN Voice AI</span>
                <span className="text-[10px] text-slate-500">Real-time bilingual switching</span>
              </div>
            </div>
            <span className="hidden sm:inline text-slate-300">|</span>
            <Link
              href="/pricing#simulator"
              className="text-xs font-bold text-[#087fb9] hover:underline"
            >
              Simulate Monthly Cost (0% WA Markup) →
            </Link>
          </div>
        </div>

        {/* Interactive First-Glance Sandbox */}
        <div className="relative w-full z-10">
          <PatientExperienceSandbox surface="home" />
        </div>
      </div>
    </section>
  );
}
