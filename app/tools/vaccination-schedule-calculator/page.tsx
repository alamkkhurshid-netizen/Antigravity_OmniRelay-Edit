import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, ShieldAlert } from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import { IapVaccineCalculator } from "@/components/seo/iap-vaccine-calculator";
import {
  SITE,
  breadcrumb,
  graph,
  JsonLd,
  orgRef,
  orgStub,
  webPage,
} from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "Free IAP & Govt UIP Vaccination Schedule Calculator India (2026) | Synthycon",
  description:
    "Calculate birth-to-12-year pediatric immunization due dates using Indian IAP ACVIP and Government of India UIP schedules. Informational estimator — verify doses with your pediatrician.",
  keywords: [
    "IAP vaccination schedule calculator",
    "pediatric immunization chart India",
    "child vaccine due date calculator",
    "UIP vaccination schedule calculator India",
  ],
  alternates: {
    canonical: "/tools/vaccination-schedule-calculator",
  },
};

const PAGE_PATH = "/tools/vaccination-schedule-calculator";

export default function VaccinationCalculatorToolPage() {
  const toolGraph = graph([
    orgStub(),
    webPage({
      path: PAGE_PATH,
      name: "Free IAP & Govt UIP Vaccination Schedule Calculator India",
      description:
        "Birth-to-12-year pediatric vaccination milestone estimator sourced to Indian Academy of Pediatrics ACVIP & Government of India UIP guidelines.",
      dateModified: "2026-12-26",
    }),
    breadcrumb(PAGE_PATH, [
      { name: "Home", path: "" },
      { name: "For Clinics", path: "/clinics" },
      { name: "IAP Vaccination Schedule Calculator" },
    ]),
    {
      "@type": "WebApplication",
      "@id": `${SITE}${PAGE_PATH}#app`,
      name: "Synthycon IAP & Govt UIP Vaccination Schedule Calculator",
      applicationCategory: "HealthApplication",
      operatingSystem: "Any",
      url: `${SITE}${PAGE_PATH}`,
      publisher: orgRef(),
      isAccessibleForFree: true,
    },
  ]);

  return (
    <main id="main-content" className="min-h-screen bg-white text-slate-900">
      <JsonLd data={toolGraph} />
      <Navigation />

      <section className="mx-auto max-w-5xl px-6 pb-16 pt-28">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
          <Link href="/" className="hover:text-[#087fb9]">Home</Link>
          <span>/</span>
          <Link href="/clinics" className="hover:text-[#087fb9]">For Clinics</Link>
          <span>/</span>
          <span className="text-slate-800">IAP Vaccination Schedule Calculator</span>
        </div>

        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          IAP ACVIP &amp; Govt. UIP Vaccination Schedule Calculator
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-lg">
          Enter a child&apos;s date of birth to preview upcoming immunization milestones across the{" "}
          <strong>Indian Academy of Pediatrics (IAP ACVIP 2023–2024)</strong> or{" "}
          <strong>Government of India Universal Immunization Programme (UIP)</strong> schedule.
        </p>

        <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-950">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
          <span>
            <strong>Not medical advice:</strong> This free estimator plots standard age-based milestone windows for parent awareness and clinic scheduling reference. Vaccine brand selection, catch-up dosing, and medical exemptions must always be confirmed by a qualified pediatrician.
          </span>
        </div>

        <IapVaccineCalculator />

        <div className="mt-14 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 space-y-3">
            <h2 className="text-lg font-bold text-slate-900">
              How Pediatric Clinics Use This Inside Synthycon
            </h2>
            <ul className="space-y-2 text-sm text-slate-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                <span>Automatically triggers T-5d &amp; due-day WhatsApp reminders on 0% Meta markup.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                <span>Tracks Batch / Lot numbers and expiry inside pediatric clinic inventory.</span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                <span>Generates QR-verified Digital Vaccine Passports inside Care Pass.</span>
              </li>
            </ul>
            <Link
              href="/solutions/vaccination-followup-automation"
              className="inline-flex items-center gap-1.5 text-sm font-bold text-[#087fb9] hover:underline pt-1"
            >
              Explore Closed-Loop Pediatric Immunization <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 space-y-3">
            <h2 className="text-lg font-bold text-slate-900">
              Schedule References &amp; Revision Date
            </h2>
            <p className="text-sm leading-relaxed text-slate-600">
              Milestones reflect the <strong>IAP Advisory Committee on Vaccines and Immunization Practices (ACVIP 2023–2024)</strong> recommended schedule alongside the <strong>Ministry of Health &amp; Family Welfare UIP</strong> baseline schedule.
            </p>
            <p className="text-xs text-slate-500">
              Calculator dataset verified: <time dateTime="2026-12-26">26 December 2026</time>.
            </p>
          </div>
        </div>
      </section>

      <FooterSection />
    </main>
  );
}
