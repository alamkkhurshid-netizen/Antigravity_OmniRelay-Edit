import Link from "next/link";
import {
  CheckCircle2,
  ShieldCheck,
  Stethoscope,
  ArrowRight,
} from "lucide-react";
import { Navigation, FooterSection, SecuritySection } from "@/components/landing";
import { ClinicPricingSection } from "@/components/landing/clinic-pricing-section";
import { CarePassShowcaseSection } from "@/components/landing/care-pass-showcase";
import { PillarExplorer } from "@/components/clinics/pillar-explorer";
import {
  CLINIC_COMPARISON_ROWS,
  CLINIC_FAQS,
  PATIENT_JOURNEY_STEPS,
} from "@/lib/clinic-pillars-data";

export const metadata = {
  title: "Synthycon for Clinics & Hospitals — Voice AI, WhatsApp Flow & Growth OS",
  description:
    "Stop losing clinic revenue to missed calls and forgotten follow-ups. 24/7 multilingual AI voice receptionist, WhatsApp booking, vaccination & 1-month recall, Google Maps growth, Razorpay/Cashfree deposits, and GST billing.",
  alternates: {
    canonical: "/clinics",
  },
  openGraph: {
    title: "Synthycon for Clinics & Hospitals — Complete 6-Pillar Clinic OS",
    description:
      "24/7 multilingual AI voice receptionist, calendar-aware OPD booking, follow-up & vaccination reminders, forward revenue forecast, and Google review growth.",
    url: "/clinics",
    type: "website",
  },
};

const clinicFaqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: CLINIC_FAQS.map((faq) => ({
    "@type": "Question",
    name: faq.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: faq.answer,
    },
  })),
};

export default function ClinicsPage() {
  return (
    <main className="min-h-screen bg-white text-slate-900 font-sans">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(clinicFaqJsonLd) }}
      />
      <Navigation />

      {/* Hero */}
      <section className="pt-28 pb-16 px-6 bg-gradient-to-b from-slate-50 to-white">
        <div className="max-w-6xl mx-auto text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-semibold text-teal-800">
            <Stethoscope className="h-3.5 w-3.5" />
            Built for Indian Clinics, Polyclinics &amp; Hospitals
          </span>
          <h1 className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.1]">
            Stop Losing Clinic Revenue to{" "}
            <span className="bg-gradient-to-r from-[#087fb9] to-[#18bfc5] bg-clip-text text-transparent">
              Missed Calls &amp; Forgotten Follow-Ups
            </span>
          </h1>
          <p className="mt-5 max-w-3xl mx-auto text-base sm:text-lg text-slate-600">
            Synthycon unifies <strong>24/7 Multilingual Voice AI</strong>,{" "}
            <strong>WhatsApp &amp; Email Flow</strong>,{" "}
            <strong>Follow-Up &amp; Vaccination Forecasting</strong>,{" "}
            <strong>5★ Google Review Growth</strong>,{" "}
            <strong>Patient Portal</strong>, and{" "}
            <strong>Razorpay / Cashfree Payments</strong>—with zero per-doctor fees.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <a
              href="#pricing"
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#087fb9] to-[#18bfc5] px-6 py-3.5 text-sm font-semibold text-white shadow-md hover:opacity-95 transition"
            >
              See Clinic Plans (From ₹399/mo)
            </a>
            <Link
              href="/login?mode=signup&plan=pro_growth"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
            >
              Start Free Trial
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-teal-600" /> Unlimited Doctors Included
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-teal-600" /> Zero Booking Commissions
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-teal-600" /> TRAI DND &amp; DPDP Compliant
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-teal-600" /> Razorpay + Cashfree + 18% GST
            </span>
          </div>
        </div>
      </section>

      {/* Interactive 6-Pillar Explorer (What / Why / How / Tangible Value) */}
      <PillarExplorer />

      {/* 5-Step Patient Journey */}
      <section className="py-16 px-6 bg-slate-50 border-y border-slate-100">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              How Every Patient Journey Runs Automatically
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600">
              From the first midnight phone call to 1-month follow-ups and 5-star Google reviews.
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {PATIENT_JOURNEY_STEPS.map((item) => (
              <div key={item.step} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <span className="text-xs font-extrabold tracking-widest text-[#087fb9]">STEP {item.step}</span>
                <h3 className="mt-2 text-base font-bold text-slate-900">{item.title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Market Comparison */}
      <section className="py-16 px-6 bg-white">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-bold text-center text-slate-900">
            Why Clinics Switch to Synthycon
          </h2>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3.5 px-4">Capability</th>
                  <th className="py-3.5 px-4 text-[#087fb9] font-bold">Synthycon</th>
                  <th className="py-3.5 px-4">Traditional Directories (e.g., Practo)</th>
                  <th className="py-3.5 px-4">Basic WhatsApp Tools</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {CLINIC_COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td className="py-3.5 px-4 font-medium text-slate-900">{row.feature}</td>
                    <td className="py-3.5 px-4 font-semibold text-teal-700">{row.synthycon}</td>
                    <td className="py-3.5 px-4 text-slate-500">{row.practo}</td>
                    <td className="py-3.5 px-4 text-slate-500">{row.whatsappOnly}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Complimentary ₹2,988/Yr Care Pass Showcase */}
      <CarePassShowcaseSection />

      {/* High-to-Low Anchored Pricing */}
      <ClinicPricingSection />

      {/* Enterprise Tech Stack & Client Data Privacy */}
      <SecuritySection />

      {/* Clinic FAQs + Deep Solution Links */}
      <section className="py-16 px-6 bg-slate-50 border-t border-slate-100">
        <div className="max-w-4xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-bold text-center text-slate-900">
            Frequently Asked Questions
          </h2>
          <div className="mt-8 space-y-4">
            {CLINIC_FAQS.map((faq) => (
              <div key={faq.question} className="rounded-2xl border border-slate-200 bg-white p-5">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">{faq.question}</h3>
                <p className="mt-2 text-sm text-slate-600">{faq.answer}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 flex flex-wrap items-center justify-center gap-3 text-xs font-semibold">
            <Link
              href="/solutions/ai-voice-receptionist"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-slate-700 hover:border-[#087fb9] hover:text-[#087fb9]"
            >
              AI Voice Receptionist <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/solutions/whatsapp-clinic-booking"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-slate-700 hover:border-[#087fb9] hover:text-[#087fb9]"
            >
              WhatsApp Clinic Booking <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link
              href="/solutions/vaccination-followup-automation"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-slate-700 hover:border-[#087fb9] hover:text-[#087fb9]"
            >
              Follow-Up &amp; Vaccination Automation <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </section>

      <FooterSection />
    </main>
  );
}
