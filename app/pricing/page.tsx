import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ArrowRight, ShieldCheck, BadgePercent } from "lucide-react";
import { Navigation, EcosystemTrustStrip, FooterSection } from "@/components/landing";
import { PatientJourneySimulator } from "@/components/pricing/patient-journey-simulator";
import {
  SITE,
  ORG_ID,
  SOFTWARE_ID,
  graph,
  orgStub,
  orgRef,
  webPage,
  breadcrumb,
  inrOffer,
  JsonLd,
} from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "Pricing — Clinic CRM, AI Voice Receptionist & Healthcare Network",
  description:
    "Transparent INR monthly plans for Indian doctors, clinics, polyclinics, and hospitals. Start free as a visiting doctor (₹0) or launch Clinic CRM from ₹399/month (+18% GST).",
  alternates: {
    canonical: "/pricing",
  },
  openGraph: {
    title: "Synthycon Pricing — Plans for Doctors, Clinics & Hospitals in India",
    description:
      "₹0 Visiting Doctor, ₹399 Clinic CRM, ₹2,499 Voice Starter, ₹3,499 Pro Growth, and ₹8,000 Hospital OS. Transparent INR billing with GST invoice.",
    url: "/pricing",
    type: "website",
  },
};

const PLANS = [
  {
    name: "Visiting Doctor",
    price: "0",
    priceLabel: "₹0",
    period: "/ month",
    badge: "Free Network Access",
    description:
      "For specialists practicing across linked polyclinics or hospitals via DOC-ID.",
    highlights: [
      "Portable DOC-ID & /doc/[doc_code] chamber directory",
      "Unified My Chambers schedule across all linked clinics",
      "Cross-clinic double-booking lock & 30-min travel buffer",
      "Holiday Cascade & 8:00 AM sitting-day shift alerts",
    ],
    ctaLabel: "Claim DOC-ID Free",
    ctaHref: "/login?next=/app/settings",
    featured: false,
  },
  {
    name: "Clinic CRM",
    price: "399",
    priceLabel: "₹399",
    period: "/ month + GST",
    badge: "Most Popular Starter",
    description:
      "Complete OPD queue, WhatsApp booking flow, Care Pass, and patient 360 CRM.",
    highlights: [
      "CLN-ID workspace + unlimited reception & doctor logins",
      "WhatsApp confirmations, 24h/2h reminders & Express Handoff",
      "Digital Rx builder, Care Plans & Patient Care Pass PWA",
      "Pay-at-Clinic, Razorpay/Cashfree deposits & GST invoices",
    ],
    ctaLabel: "Start Clinic CRM",
    ctaHref: "/login?next=/onboarding",
    featured: false,
  },
  {
    name: "Voice Starter",
    price: "2499",
    priceLabel: "₹2,499",
    period: "/ month + GST",
    badge: "24/7 AI Receptionist",
    description:
      "Everything in Clinic CRM plus Maya — your 24/7 multilingual AI Voice Receptionist.",
    highlights: [
      "Inbound AI Voice Receptionist (English, Hindi, Bengali)",
      "Live doctor roster, fees & cross-clinic slot booking",
      "108 Emergency triage & warm front-desk call transfer",
      "Call recordings, transcripts & 30-day DPDP auto-purge",
    ],
    ctaLabel: "Launch Voice AI",
    ctaHref: "/login?next=/onboarding",
    featured: true,
  },
  {
    name: "Pro Growth",
    price: "3499",
    priceLabel: "₹3,499",
    period: "/ month + GST",
    badge: "Recall & Google Reviews",
    description:
      "Automated outbound voice follow-ups, sentiment-gated Google reviews, and SEO growth.",
    highlights: [
      "Everything in Voice Starter + 6-type outbound recall calls",
      "Day-after review calls + QR standees & Geo-Grid rank tracker",
      "30/60/90-day forward follow-up revenue forecast",
      "Consent-safe WhatsApp & CSV voice broadcast campaigns",
    ],
    ctaLabel: "Scale Clinic Growth",
    ctaHref: "/login?next=/onboarding",
    featured: false,
  },
  {
    name: "Hospital & Multi-Branch",
    price: "8000",
    priceLabel: "₹8,000",
    period: "/ month + GST",
    badge: "Enterprise Network",
    description:
      "Multi-department hospitals, 50+ linked DOC-IDs, OEM control plane & priority SLA.",
    highlights: [
      "Multi-location & 50+ visiting/owned DOC-ID orchestration",
      "OEM Multi-Tenant Control Plane, runtime kill switches & audit",
      "Bulk CSV doctor onboarding & evening OPD roster dispatch",
      "Dedicated onboarding support & custom sender domains",
    ],
    ctaLabel: "Book Hospital Demo",
    ctaHref: "/login?next=/onboarding",
    featured: false,
  },
];

const pricingGraph = graph([
  orgStub(),
  webPage({
    path: "/pricing",
    name: "Synthycon Pricing — AI Voice Receptionist, WhatsApp Flow & Clinic CRM",
    description:
      "Transparent monthly pricing in INR for visiting doctors, solo clinics, polyclinics, and hospitals in India.",
  }),
  breadcrumb("/pricing", [{ name: "Home", path: "" }, { name: "Pricing" }]),
  {
    "@type": "Product",
    "@id": `${SITE}/pricing#product`,
    name: "Synthycon Healthcare Operating System",
    description:
      "AI Voice Receptionist, WhatsApp appointment booking, Connected Healthcare Network (DOC-ID / CLN-ID / PAT-ID), and Patient Care Pass PWA.",
    brand: orgRef(),
    category: "Clinic management software",
    image: `${SITE}/omnirelay-app-icon-v4.png`,
    url: `${SITE}/pricing`,
    offers: {
      "@type": "AggregateOffer",
      "@id": `${SITE}/pricing#aggregateoffer`,
      priceCurrency: "INR",
      lowPrice: "0",
      highPrice: "8000",
      offerCount: PLANS.length,
      availability: "https://schema.org/InStock",
      eligibleRegion: { "@type": "Country", name: "India" },
      offers: PLANS.map((p) => inrOffer(p.price, p.name)),
    },
  },
  {
    "@type": "SoftwareApplication",
    "@id": SOFTWARE_ID,
    name: "Synthycon Operating System",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    url: `${SITE}/pricing`,
    publisher: { "@id": ORG_ID },
    offers: inrOffer("399", "Clinic CRM"),
  },
]);

export default function PricingPage() {
  return (
    <main className="min-h-screen bg-white text-slate-900">
      <JsonLd data={pricingGraph} />
      <Navigation />

      <section className="mx-auto max-w-6xl px-6 pb-12 pt-28 text-center">
        <span className="inline-flex items-center rounded-full border border-[#087fb9]/25 bg-[#087fb9]/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-[#087fb9]">
          Transparent INR Pricing
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Built for Indian Doctors, Clinics &amp; Hospitals
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">
          Start free as a visiting specialist with your portable <code className="rounded bg-slate-100 px-1.5 py-0.5 text-sm font-semibold">DOC-ID</code>, or launch your clinic&apos;s WhatsApp CRM and 24/7 multilingual AI Voice Receptionist in minutes.
        </p>

        <div className="mx-auto mt-6 inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs sm:text-sm font-semibold text-emerald-900">
          <BadgePercent className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>
            <strong>0% WhatsApp API Markup:</strong> Zero overcharge on WhatsApp messaging — charges as per official Meta rate card. <strong>Note: You pay directly to Meta.</strong>
          </span>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-12">
        <PatientJourneySimulator />
      </section>

      <section className="mx-auto max-w-7xl px-6 pb-16">
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {PLANS.map((plan) => (
            <div
              key={plan.name}
              className={`flex flex-col justify-between rounded-2xl border p-6 shadow-sm transition-shadow hover:shadow-md ${
                plan.featured
                  ? "border-[#087fb9] bg-slate-950 text-white ring-2 ring-[#087fb9]/20"
                  : "border-slate-200 bg-white text-slate-900"
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold">{plan.name}</h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${
                      plan.featured
                        ? "bg-[#087fb9] text-white"
                        : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {plan.badge}
                  </span>
                </div>

                <div className="mt-4 flex items-baseline gap-1.5">
                  <span className="text-4xl font-extrabold tracking-tight">{plan.priceLabel}</span>
                  <span className={`text-xs font-medium ${plan.featured ? "text-slate-300" : "text-slate-500"}`}>
                    {plan.period}
                  </span>
                </div>

                <p className={`mt-3 text-sm leading-relaxed ${plan.featured ? "text-slate-300" : "text-slate-600"}`}>
                  {plan.description}
                </p>

                <ul className="mt-6 space-y-2.5 text-sm">
                  {plan.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5">
                      <CheckCircle2
                        className={`mt-0.5 h-4 w-4 shrink-0 ${
                          plan.featured ? "text-teal-400" : "text-[#087fb9]"
                        }`}
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={plan.ctaHref}
                className={`mt-8 inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition ${
                  plan.featured
                    ? "bg-[#087fb9] text-white hover:bg-[#076a9b]"
                    : "bg-slate-900 text-white hover:bg-slate-800"
                }`}
              >
                {plan.ctaLabel}
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          ))}
        </div>

        <div className="mt-10 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 sm:flex sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Synthycon Care Pass (Patient PWA) — Complimentary for 12 Months
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Normally ₹199/month, unlocked ₹0 for registered patients of active Synthycon clinics — includes digital Rx, offline `.ics` medicine alarms, report uploads, and visit-anchored clinic/doctor chat.
              </p>
            </div>
          </div>
          <Link
            href="/alternatives"
            className="mt-4 inline-flex shrink-0 items-center gap-2 rounded-xl border border-emerald-300 bg-white px-4 py-2.5 text-xs font-bold text-emerald-900 hover:bg-emerald-100 sm:mt-0"
          >
            Compare vs Wati &amp; Gallabox
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </section>

      <EcosystemTrustStrip />
      <FooterSection />
    </main>
  );
}
