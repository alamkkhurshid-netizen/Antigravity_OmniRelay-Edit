import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, CheckCircle2, PhoneCall, ShieldCheck, Sparkles, Star } from "lucide-react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in — Synthycon Workspace",
  description:
    "Sign in or create your Synthycon workspace for Hospital & Clinic OPD operations, missed-call recovery, 0% markup WhatsApp, and Care Pass.",
};

export default function LoginPage() {
  return (
    <main className="min-h-screen grid bg-[#F8FAFC] lg:grid-cols-2 font-sans selection:bg-gray-900 selection:text-white">
      {/* Left: Crisp Form Column (shadcn login-02 / login-04 layout) */}
      <section className="flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white lg:border-r border-gray-200/80">
        <div className="flex items-center justify-between gap-4">
          <Link href="/" className="inline-flex items-center gap-2.5">
            <Image
              src="/brand/logos/synthycon-logo.svg"
              alt="Synthycon"
              width={136}
              height={28}
              priority
              className="h-7 w-auto"
            />
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-gray-950 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </Link>
        </div>

        <div className="my-10 flex items-center justify-center">
          <LoginForm />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500 pt-4 border-t border-gray-100">
          <span>© 2026 Synthycon · Therasynergy Biomedex</span>
          <a
            href="mailto:connect@synthycon.com"
            className="font-medium text-gray-700 hover:text-gray-950 transition-colors"
          >
            connect@synthycon.com
          </a>
        </div>
      </section>

      {/* Right: Dark #071426 Outcome Telemetry Panel (mirrors Homepage dark panels) */}
      <section className="hidden lg:flex relative flex-col justify-between overflow-hidden bg-[#071426] p-12 xl:p-16 text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-teal-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 -left-16 h-80 w-80 rounded-full bg-indigo-500/15 blur-3xl"
        />

        <div className="relative z-10 space-y-5 max-w-lg">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-200">
            <Sparkles className="w-3.5 h-3.5 text-teal-300" />
            Hospital &amp; Clinic Revenue Engine
          </div>

          <h1 className="text-4xl xl:text-[42px] font-semibold tracking-[-0.03em] leading-[1.12] text-white">
            Every missed ring turned into an attended visit and repeat care.
          </h1>

          <p className="text-[15px] text-slate-300 leading-relaxed">
            One calm workspace uniting multilingual call pickup, live doctor schedules, 0% markup WhatsApp journeys, Digital Rx, and 5★ Google review growth.
          </p>
        </div>

        {/* Clean Stacked Live Workspace Snapshot Cards */}
        <div className="relative z-10 space-y-4 max-w-lg">
          <div className="rounded-2xl border border-white/15 bg-white/[0.05] p-5 backdrop-blur-sm space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-teal-300">
                <PhoneCall className="w-3.5 h-3.5" />
                Live Reception Impact
              </span>
              <span className="rounded-full bg-emerald-400/15 border border-emerald-400/30 px-2.5 py-0.5 text-[10.5px] font-semibold text-emerald-300">
                96.4% Calls Answered
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3 text-left pt-1">
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Pickup</div>
                <div className="text-lg font-bold text-white mt-0.5">&lt; 600ms</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">WhatsApp</div>
                <div className="text-lg font-bold text-teal-300 mt-0.5">0% Markup</div>
              </div>
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">Reviews</div>
                <div className="text-lg font-bold text-white mt-0.5 inline-flex items-center gap-1">
                  4.8 <Star className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs text-slate-300">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0" />
              <span>Mumbai Core Hosting · DPDP Ready</span>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-300 shrink-0" />
              <span>Tenant Isolated · Audit Logged</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
