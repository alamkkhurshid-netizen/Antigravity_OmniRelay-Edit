import Link from "next/link";
import { ArrowRight } from "lucide-react";

export function CtaSection() {
  return (
    <section id="demo" className="py-16 px-6 bg-white">
      <div className="relative overflow-hidden max-w-6xl mx-auto rounded-3xl bg-[#071426] border border-white/10 p-8 sm:p-12 text-center shadow-2xl">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-20 w-80 h-60 rounded-full bg-[#087fb9]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-20 w-80 h-60 rounded-full bg-[#F97316]/20 blur-3xl"
        />

        <div className="relative z-10 max-w-2xl mx-auto">
          <span className="inline-block rounded-full border border-white/15 bg-white/[0.06] px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-[#18bfc5] mb-4">
            Ready in 5 Minutes
          </span>
          <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white mb-4">
            Put Synthycon on your front desk before your next missed call.
          </h2>
          <p className="text-sm sm:text-base text-slate-300 mb-8 leading-relaxed">
            Launch your custom AI Voice + WhatsApp workflow for clinics, hospitality, or retail, with
            unlimited doctors, 0% WhatsApp API markup, and transparent INR plans.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/login?mode=signup"
              className="inline-flex items-center gap-2 px-6 h-12 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-bold shadow-lg shadow-[#F97316]/25 transition-all"
            >
              <span>Start Free Workspace</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/pricing#simulator"
              className="inline-flex items-center justify-center px-6 h-12 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white text-sm font-semibold transition-colors"
            >
              Simulate Monthly Cost
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
