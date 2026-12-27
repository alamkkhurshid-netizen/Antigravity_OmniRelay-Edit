import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BadgePercent, CheckCircle2, ShieldCheck } from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import {
  SITE,
  breadcrumb,
  graph,
  JsonLd,
  orgStub,
  webPage,
} from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "0% WhatsApp API Markup for Clinics — Meta Cloud API Direct Pricing | Synthycon",
  description:
    "Compare Meta's direct 2026 India WhatsApp Cloud API rates (₹0.12 utility, ₹0.29 service, ₹0.78 marketing) vs 11%–30% third-party vendor markups. Pay Meta directly with 0% Synthycon surcharge.",
  keywords: [
    "0% WhatsApp API markup",
    "zero markup WhatsApp Business API India",
    "Meta Cloud API clinic pricing India 2026",
    "WhatsApp reminder cost per message India",
  ],
  alternates: {
    canonical: "/0-percent-whatsapp-markup",
  },
};

const PAGE_PATH = "/0-percent-whatsapp-markup";

const META_RATE_CARD = [
  {
    category: "Utility (Appointment Confirmations, T-24h / T-2h Reminders, Lab Ready)",
    metaRate: "₹0.12 / msg",
    typicalMarkup: "₹0.15 – ₹0.35 / msg (BSP markup)",
    synthyconRate: "₹0.12 / msg (0% Markup)",
  },
  {
    category: "Authentication (Booking & Portal OTP)",
    metaRate: "₹0.12 / msg",
    typicalMarkup: "₹0.15 – ₹0.25 / msg",
    synthyconRate: "₹0.12 / msg (0% Markup)",
  },
  {
    category: "Service (Patient-Initiated Chat Outside Free Tier)",
    metaRate: "₹0.29 / session",
    typicalMarkup: "Bundled / seat-capped",
    synthyconRate: "₹0.29 / session (0% Markup)",
  },
  {
    category: "Marketing (Consented Wellness & Camp Broadcasts)",
    metaRate: "₹0.78 / msg",
    typicalMarkup: "₹0.88 – ₹1.09+ / msg (+11% to +30%)",
    synthyconRate: "₹0.78 / msg (0% Markup)",
  },
];

export default function ZeroPercentWhatsappMarkupPage() {
  const pageGraph = graph([
    orgStub(),
    webPage({
      path: PAGE_PATH,
      name: "0% WhatsApp API Markup for Clinics — Meta Cloud API Direct Pricing",
      description:
        "Transparent breakdown of Meta India Cloud API rates vs third-party WhatsApp Business API vendor markups.",
      dateModified: "2026-12-26",
    }),
    breadcrumb(PAGE_PATH, [
      { name: "Home", path: "" },
      { name: "Pricing", path: "/pricing" },
      { name: "0% WhatsApp API Markup" },
    ]),
    {
      "@type": "FAQPage",
      "@id": `${SITE}${PAGE_PATH}#faq`,
      mainEntity: [
        {
          "@type": "Question",
          name: "How does Synthycon offer 0% markup on Meta WhatsApp API messages?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Synthycon earns revenue from flat monthly software plans (starting at ₹999/mo + GST). Clinics connect their own Meta WhatsApp Business Account via Embedded Signup and pay Meta's published India conversation rates with zero per-message surcharge.",
          },
        },
        {
          "@type": "Question",
          name: "Does Meta pass-through require changing our clinic WhatsApp number?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "No. Coexistence and Meta Embedded Signup keep your verified business number and display name intact.",
          },
        },
      ],
    },
  ]);

  return (
    <main id="main-content" className="min-h-screen bg-white text-slate-900">
      <JsonLd data={pageGraph} />
      <Navigation />

      <section className="mx-auto max-w-5xl px-6 pb-16 pt-28">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
          <Link href="/" className="hover:text-[#087fb9]">Home</Link>
          <span>/</span>
          <Link href="/pricing" className="hover:text-[#087fb9]">Pricing</Link>
          <span>/</span>
          <span className="text-slate-800">0% WhatsApp API Markup</span>
        </div>

        <span className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-emerald-800">
          <BadgePercent className="h-3.5 w-3.5" /> Direct Meta Cloud API Billing · Zero Surcharge
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          0% WhatsApp API Markup: Pay Meta Directly, Keep Your Margin
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-lg">
          Most generic WhatsApp providers add an 11% to 30% markup on top of every conversation (such as ~₹1.09 marketing rates or EUR-denominated seat tiers). Synthycon connects your Meta WhatsApp Business Account directly with{" "}
          <strong>0% Synthycon markup</strong>.
        </p>

        <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200 shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-white">
              <tr>
                <th className="px-4 py-3.5 font-semibold">Meta Template Category (India Baseline)</th>
                <th className="px-4 py-3.5 font-semibold">Direct Meta Rate</th>
                <th className="px-4 py-3.5 font-semibold">Typical Marked-Up BSP</th>
                <th className="px-4 py-3.5 font-semibold text-teal-300">Synthycon</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {META_RATE_CARD.map((row) => (
                <tr key={row.category}>
                  <td className="px-4 py-3.5 font-semibold text-slate-900">{row.category}</td>
                  <td className="px-4 py-3.5 font-mono text-slate-700">{row.metaRate}</td>
                  <td className="px-4 py-3.5 text-slate-600">{row.typicalMarkup}</td>
                  <td className="px-4 py-3.5 font-semibold text-emerald-800">
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      {row.synthyconRate}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">
          Rates reflect Synthycon&apos;s published October 2026 India Meta rate card baseline. Competitor vendor figures reflect publicly documented 2026 pricing structures (AiSensy ~₹1.09 marketing, Wati EUR billing &amp; markup spread, Interakt ~11% markup variance).
        </p>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 space-y-2.5">
            <h2 className="text-lg font-bold text-slate-900">Built-In ₹50 Utility Protection Buffer</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your OPD appointment confirmations, T-24h reminders, and Digital Rx deliveries never silently stop if a wallet briefly touches ₹0—Synthycon provides an automatic ₹50 Utility care buffer while enforcing a strict ₹0 floor on Marketing sends.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 space-y-2.5">
            <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-teal-700" /> Full GST Invoicing Inside CRM
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              All subscription plans (from ₹999/mo + 18% GST) and wallet top-ups issue downloadable GST tax invoices automatically inside <code>/app/billing</code>.
            </p>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap gap-3">
          <Link
            href="/pricing"
            className="inline-flex items-center gap-2 rounded-xl bg-[#071426] px-5 py-3 text-sm font-bold text-white hover:bg-slate-800"
          >
            Calculate Your Clinic WABA Cost <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/alternatives/wati"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
          >
            Read Synthycon vs Wati Cost Guide
          </Link>
          <Link
            href="/learn/meta-whatsapp-pricing-india-2026-markups"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
          >
            Deep-Dive Guide: 2026 Meta Markups
          </Link>
        </div>
      </section>

      <FooterSection />
    </main>
  );
}
