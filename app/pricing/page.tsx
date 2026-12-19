import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, ArrowRight, ShieldCheck, BadgePercent, Stethoscope } from "lucide-react";
import { Navbar, HeroStackLogoCluster, SiteFooter } from "@/components/ringg-home";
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
  title: "Pricing — Outcome-Led Plans for Clinics, Hospitals & Service Teams",
  description:
    "Transparent INR plans engineered to recover missed calls and empty slots from day one. Start free as a visiting doctor (₹0) or launch Clinic CRM from ₹399/month (+18% GST) with 0% WhatsApp API markup.",
  alternates: {
    canonical: "/pricing",
  },
  openGraph: {
    title: "Synthycon Pricing — Outcome-Led Revenue Growth Plans",
    description:
      "₹0 Visiting Doctor, ₹399 Clinic CRM, ₹2,499 Voice Starter, ₹3,499 Pro Growth, and ₹8,000 Hospital OS — with 0% WhatsApp API markup.",
    url: "/pricing",
    type: "website",
  },
};

const CORE_PLANS = [
  {
    name: "Clinic CRM",
    price: "399",
    priceLabel: "₹399",
    period: "/ mo + GST",
    badge: "Starter OS",
    description:
      "OPD queue, 0% markup WhatsApp booking flow, Care Pass, and patient 360 records.",
    highlights: [
      "Unlimited reception & doctor logins",
      "WhatsApp confirmations & 24h/2h reminders",
      "2-Page Digital Rx & Patient Care Pass",
      "UPI/cash counter & GST billing audit",
    ],
    ctaLabel: "Start Clinic CRM",
    ctaHref: "/login?mode=signup&plan=starter",
    featured: false,
  },
  {
    name: "Voice Starter",
    price: "2499",
    priceLabel: "₹2,499",
    period: "/ mo + GST",
    badge: "24/7 Reception",
    description:
      "Everything in Clinic CRM plus Maya — answering inbound calls and booking slots in <1s.",
    highlights: [
      "250 included Voice AI mins/mo (EN/HI/BN)",
      "Live doctor roster & tariff booking on call",
      "108 emergency guidance & desk escalation",
      "Recordings, transcripts & DPDP auto-purge",
    ],
    ctaLabel: "Launch Voice AI",
    ctaHref: "/login?mode=signup&plan=voice_starter",
    featured: false,
  },
  {
    name: "Pro Growth",
    price: "3499",
    priceLabel: "₹3,499",
    period: "/ mo + GST",
    badge: "Most Popular",
    description:
      "Full revenue recovery: inbound pickup, automated recalls, and 5★ Google review growth.",
    highlights: [
      "500 included Voice AI mins/mo + recall calls",
      "Post-visit check-in & one-tap Google reviews",
      "30/60/90-day overdue follow-up recovery",
      "Consent-safe WhatsApp & CSV voice campaigns",
    ],
    ctaLabel: "Scale Clinic Growth",
    ctaHref: "/login?mode=signup&plan=pro_growth",
    featured: true,
  },
  {
    name: "Hospital & Chain",
    price: "8000",
    priceLabel: "₹8,000",
    period: "/ mo + GST",
    badge: "Enterprise OS",
    description:
      "Multi-department hospitals, 50+ doctors, central queues, and multi-branch orchestration.",
    highlights: [
      "1,500 Voice AI mins/mo + multi-branch desks",
      "50+ visiting & resident doctor rosters synced",
      "Bulk CSV onboarding & shift dispatch alerts",
      "Dedicated setup engineer & private VPC option",
    ],
    ctaLabel: "Launch Hospital OS",
    ctaHref: "/login?mode=signup&plan=hospital",
    featured: false,
  },
];

const ALL_OFFER_PLANS = [
  { name: "Visiting Doctor", price: "0" },
  ...CORE_PLANS.map((p) => ({ name: p.name, price: p.price })),
];

const pricingGraph = graph([
  orgStub(),
  webPage({
    path: "/pricing",
    name: "Synthycon Pricing — Outcome-Led Revenue Growth Plans",
    description:
      "Transparent INR plans engineered to recover missed calls and empty slots from day one.",
  }),
  breadcrumb("/pricing", [{ name: "Home", path: "" }, { name: "Pricing" }]),
  {
    "@type": "Product",
    "@id": `${SITE}/pricing#product`,
    name: "Synthycon Revenue Growth & Operations Operating System",
    description:
      "Multilingual voice reception, 0% markup WhatsApp booking & follow-ups, Patient Care Pass, and multi-doctor OPD orchestration.",
    brand: orgRef(),
    category: "Revenue growth and clinic operations software",
    image: `${SITE}/synthycon-icon-512.png?v=4`,
    url: `${SITE}/pricing`,
    offers: {
      "@type": "AggregateOffer",
      "@id": `${SITE}/pricing#aggregateoffer`,
      priceCurrency: "INR",
      lowPrice: "0",
      highPrice: "8000",
      offerCount: ALL_OFFER_PLANS.length,
      availability: "https://schema.org/InStock",
      eligibleRegion: { "@type": "Country", name: "India" },
      offers: ALL_OFFER_PLANS.map((p) => inrOffer(p.price, p.name)),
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
    <div className="min-h-screen bg-white text-gray-950 font-sans selection:bg-gray-900 selection:text-white flex flex-col">
      <JsonLd data={pricingGraph} />
      <Navbar />

      <main className="flex-1">
        {/* Opening Hero Matching Homepage Fanned Stack Cluster */}
        <section className="border-b border-gray-200/80 bg-white pt-12 pb-12 sm:pt-16 sm:pb-14 px-4 sm:px-6 lg:px-8">
          <div className="max-w-6xl mx-auto text-center space-y-5">
            <HeroStackLogoCluster />

            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/80 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
              Transparent INR Plans · Zero Lock-In
            </div>

            <h1 className="text-3xl sm:text-[42px] lg:text-[48px] font-semibold tracking-[-0.03em] leading-[1.12] text-gray-950 max-w-3xl mx-auto">
              Pricing engineered to pay for itself in{" "}
              <span className="text-[#0F766E]">recovered bookings.</span>
            </h1>

            <p className="mx-auto max-w-2xl text-[14.5px] sm:text-base text-gray-600 leading-relaxed">
              Every plan keeps your existing phone number and doctor calendar — recovering missed calls, preventing empty OPD slots, and converting satisfied visits into repeat care and 5★ reviews.
            </p>

            <div className="mx-auto inline-flex flex-wrap items-center justify-center gap-2 rounded-2xl sm:rounded-full border border-emerald-200 bg-emerald-50/90 px-4 py-2 text-xs sm:text-[13px] font-medium text-emerald-950">
              <BadgePercent className="h-4 w-4 text-emerald-600 shrink-0" />
              <span>
                <strong>0% WhatsApp API Markup:</strong> Zero surcharge over official Meta rate card.{" "}
                <strong>You pay directly to Meta.</strong>
              </span>
            </div>
          </div>
        </section>

        {/* Patient Journey & Cost Simulator */}
        <section className="border-b border-gray-200/80 bg-[#F8FAFC] py-12 sm:py-16 px-4 sm:px-6 lg:px-8">
          <div className="max-w-6xl mx-auto">
            <PatientJourneySimulator />
          </div>
        </section>

        {/* Symmetric 4-Column Pricing Options + 2-Column Companion Strip */}
        <section className="bg-white py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-6xl mx-auto space-y-10">
            <div className="text-center max-w-2xl mx-auto space-y-2">
              <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
                Choose the growth plan that fits your volume.
              </h2>
              <p className="text-sm sm:text-base text-gray-600">
                Start lean on Clinic CRM and unlock 24/7 Voice &amp; Automated Review Growth whenever you’re ready.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
              {CORE_PLANS.map((plan) => (
                <div
                  key={plan.name}
                  className={`flex flex-col justify-between rounded-2xl border p-6 transition-shadow hover:shadow-lg ${
                    plan.featured
                      ? "border-slate-800 bg-[#071426] text-white shadow-xl ring-2 ring-[#4F46E5]/30"
                      : "border-gray-200/90 bg-white text-gray-950 shadow-2xs"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 min-h-[28px]">
                      <h3 className="text-lg font-semibold tracking-tight">{plan.name}</h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide shrink-0 ${
                          plan.featured
                            ? "bg-teal-400/15 text-teal-200 border border-teal-400/30"
                            : "bg-gray-100 text-gray-700"
                        }`}
                      >
                        {plan.badge}
                      </span>
                    </div>

                    <div className="mt-4 flex items-baseline gap-1.5 pb-4 border-b border-current/10">
                      <span className="text-3xl sm:text-4xl font-bold tracking-tight">
                        {plan.priceLabel}
                      </span>
                      <span
                        className={`text-xs font-medium ${
                          plan.featured ? "text-slate-300" : "text-gray-500"
                        }`}
                      >
                        {plan.period}
                      </span>
                    </div>

                    <p
                      className={`mt-4 text-xs sm:text-[13px] leading-relaxed min-h-[54px] ${
                        plan.featured ? "text-slate-300" : "text-gray-600"
                      }`}
                    >
                      {plan.description}
                    </p>

                    <ul className="mt-5 space-y-2.5 text-[13px]">
                      {plan.highlights.map((item) => (
                        <li key={item} className="flex items-start gap-2.5">
                          <CheckCircle2
                            className={`mt-0.5 h-4 w-4 shrink-0 ${
                              plan.featured ? "text-teal-300" : "text-[#0F766E]"
                            }`}
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Link
                    href={plan.ctaHref}
                    className={`mt-7 inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 text-xs sm:text-sm font-semibold transition-colors ${
                      plan.featured
                        ? "bg-[#4F46E5] text-white hover:bg-[#4338CA] shadow-md shadow-indigo-500/25"
                        : "bg-[#071426] text-white hover:bg-slate-800"
                    }`}
                  >
                    {plan.ctaLabel}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ))}
            </div>

            {/* Symmetric 2-Column Companion Access Row (eliminates orphan 5th-plan grid slot) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
              <div className="rounded-2xl border border-gray-200/90 bg-[#F8FAFC] p-6 flex flex-col justify-between gap-5">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-teal-50 border border-teal-200 text-[#0F766E] flex items-center justify-center shrink-0">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-gray-950">
                        Visiting Doctor DOC-ID
                      </h3>
                      <span className="rounded-full bg-teal-50 border border-teal-200 px-2.5 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                        ₹0 Free Forever
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">
                      For specialists practicing across multiple linked polyclinics or hospitals — includes your portable DOC-ID schedule, cross-clinic slot lock, and 8:00 AM sitting alerts.
                    </p>
                  </div>
                </div>
                <div>
                  <Link
                    href="/login?next=/app/settings"
                    className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white hover:bg-gray-50 px-5 py-2.5 text-xs font-semibold text-gray-900 transition-colors"
                  >
                    Claim DOC-ID Free
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/50 p-6 flex flex-col justify-between gap-5">
                <div className="flex items-start gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-white border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-semibold text-gray-950">
                        Synthycon Care Pass (Patient Companion)
                      </h3>
                      <span className="rounded-full bg-white border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                        Complimentary 12 Months
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">
                      Normally ₹199/month, unlocked ₹0 for registered patients of active Synthycon clinics — includes 2-Page Digital Rx, offline pill alarms, report uploads, and doctor-controlled follow-up.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    href="/alternatives"
                    className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-white hover:bg-emerald-50 px-5 py-2.5 text-xs font-semibold text-emerald-950 transition-colors"
                  >
                    Compare vs Wati &amp; Gallabox
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                  <Link
                    href="/#custom-voice-flow"
                    className="text-xs font-semibold text-[#4F46E5] hover:underline"
                  >
                    Need Retail / Hospitality pricing? →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
