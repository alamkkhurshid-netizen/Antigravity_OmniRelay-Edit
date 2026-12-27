import type { Metadata } from "next";
import Image from "next/image";
import { ArrowLeft, CheckCircle2, ShieldCheck, Sparkles, Star } from "lucide-react";
import { MainSiteLink } from "@/components/brand";
import { LoginFeatureShowcase } from "@/components/ringg-home/LoginFeatureShowcase";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in — Synthycon Workspace",
  description:
    "Sign in or create your Synthycon workspace for Hospital & Clinic OPD operations, missed-call recovery, 0% markup WhatsApp, and Care Pass.",
};

export default function LoginPage() {
  return (
    <main id="main-content" className="min-h-dvh lg:h-dvh lg:overflow-hidden grid bg-[#F8FAFC] lg:grid-cols-2 font-sans selection:bg-gray-900 selection:text-white">
      {/* Left: Compact Form Column Fitting Cleanly Within 100dvh */}
      <section className="flex flex-col justify-between p-5 sm:p-7 lg:px-12 lg:py-5 bg-white lg:border-r border-gray-200/80 lg:overflow-y-auto">
        <div className="flex items-center justify-between gap-4">
          <MainSiteLink className="inline-flex items-center gap-2.5">
            <Image
              src="/brand/logos/synthycon-logo.svg"
              alt="Synthycon"
              width={136}
              height={28}
              priority
              className="h-7 w-auto"
            />
          </MainSiteLink>

          <MainSiteLink className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-gray-950 transition-colors">
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Home</span>
          </MainSiteLink>
        </div>

        <div className="my-3 lg:my-2 flex items-center justify-center">
          <LoginForm />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-500 pt-3 border-t border-gray-100">
          <span>© 2026 Synthycon · Therasynergy Biomedex</span>
          <a
            href="mailto:support@synthycon.com"
            className="font-medium text-gray-700 hover:text-gray-950 transition-colors"
          >
            support@synthycon.com
          </a>
        </div>
      </section>

      {/* Right: Dark #071426 Panel with Animated Top 5 Synthycon Capabilities */}
      <section className="hidden lg:flex relative flex-col justify-between overflow-hidden bg-[#071426] p-8 xl:px-12 xl:py-8 text-white">
        <Image
          src="/brand/logos/synthycon-symbol-reverse.svg"
          alt=""
          width={360}
          height={360}
          aria-hidden="true"
          className="pointer-events-none select-none absolute -bottom-16 -right-16 w-80 h-80 opacity-[0.04] -rotate-12"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 right-0 h-72 w-72 rounded-full bg-teal-500/15 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 -left-16 h-72 w-72 rounded-full bg-indigo-500/15 blur-3xl"
        />

        <div className="relative z-10 space-y-3 max-w-lg">
          <div className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-200">
            <Sparkles className="w-3.5 h-3.5 text-teal-300" />
            Hospital &amp; Clinic Revenue Engine
          </div>

          <h1 className="text-3xl xl:text-[38px] font-semibold tracking-[-0.03em] leading-[1.12] text-white">
            Every missed ring turned into an attended visit and repeat care.
          </h1>

          <p className="text-sm text-slate-300 leading-relaxed">
            One calm workspace uniting multilingual call pickup, live doctor schedules, 0% markup WhatsApp journeys, Digital Rx, and 5★ Google review growth.
          </p>
        </div>

        {/* Animated Top 5 Synthycon Features & Benefits Showcase */}
        <div className="relative z-10 max-w-lg my-auto py-3">
          <LoginFeatureShowcase />
        </div>

        {/* Compact Bottom Telemetry & Security Strip */}
        <div className="relative z-10 space-y-2.5 max-w-lg">
          <div className="grid grid-cols-3 gap-2.5 text-left">
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Languages</div>
              <div className="text-base font-bold text-white mt-0.5">EN · HI · BN</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">WhatsApp</div>
              <div className="text-base font-bold text-teal-300 mt-0.5">0% Markup</div>
            </div>
            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-2.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Reviews</div>
              <div className="text-base font-bold text-white mt-0.5 inline-flex items-center gap-1">
                4.8 <Star className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs text-slate-300">
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0" />
              <span>Mumbai Core · DPDP Ready</span>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-300 shrink-0" />
              <span>Tenant Isolated · Audited</span>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
