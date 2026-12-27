import type { Metadata } from "next";
import Image from "next/image";
import { BadgePercent } from "lucide-react";
import { Navbar, HeroStackLogoCluster, SiteFooter } from "@/components/ringg-home";
import { DemoContactForm } from "@/components/ringg-home/DemoContactForm";
import { PatientJourneySimulator } from "@/components/pricing/patient-journey-simulator";
import { PricingPlansMatrix } from "@/components/pricing/PricingPlansMatrix";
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
  title: "Pricing — Outcome-Led Plans for Hospitals & Clinics",
  description:
    "Transparent INR & USD plans engineered to recover missed calls and empty slots from day one. Start free as a visiting doctor (₹0) or launch Clinic Core from ₹999/month (+18% GST) with 0% WhatsApp API markup.",
  alternates: {
    canonical: "/pricing",
  },
  openGraph: {
    title: "Synthycon Pricing — Outcome-Led Hospital & Clinic Plans",
    description:
      "₹0 Visiting Doctor, ₹999 Clinic Core, ₹1,499 Voice Flex, ₹2,999 Voice Starter, ₹4,999 Pro Growth, ₹14,999 Hospital OS & Enterprise — with 0% WhatsApp API markup.",
    url: "/pricing",
    type: "website",
  },
};

const ALL_OFFER_PLANS = [
  { name: "Visiting Doctor DOC-ID", price: "0" },
  { name: "Clinic Core", price: "999" },
  { name: "Voice Flex (PAYG)", price: "1499" },
  { name: "Voice Starter", price: "2999" },
  { name: "Pro Growth Suite", price: "4999" },
  { name: "Hospital & Multi-Branch", price: "14999" },
  { name: "Specialty Flagship", price: "21999" },
  { name: "Network & Chain", price: "44999" },
  { name: "GEO & AEO Engine", price: "4999" },
];

const pricingGraph = graph([
  orgStub(),
  webPage({
    path: "/pricing",
    name: "Synthycon Pricing — Outcome-Led Hospital & Clinic Plans",
    description:
      "Transparent INR & USD plans engineered to recover missed calls and empty slots from day one.",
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
      highPrice: "14999",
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
    offers: inrOffer("999", "Clinic Core"),
  },
]);

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-white text-gray-950 font-sans selection:bg-gray-900 selection:text-white flex flex-col">
      <JsonLd data={pricingGraph} />
      <Navbar />

      <main id="main-content" className="flex-1">
        {/* Opening Hero Matching Homepage Fanned Stack Cluster */}
        <section className="relative overflow-hidden border-b border-gray-200/80 bg-white pt-12 pb-12 sm:pt-16 sm:pb-14 px-4 sm:px-6 lg:px-8">
          <Image
            src="/brand/logos/synthycon-symbol.svg"
            alt=""
            width={340}
            height={340}
            aria-hidden="true"
            className="pointer-events-none select-none hidden md:block absolute -left-16 -bottom-16 w-72 h-72 opacity-[0.035] -rotate-12"
          />
          <div className="relative z-10 max-w-6xl mx-auto text-center space-y-5">
            <HeroStackLogoCluster />

            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/80 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
              Transparent INR &amp; USD Plans · Zero Lock-In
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

        {/* SaaS Pricing Grid (INR/USD Tabs -> 4 Plans -> Dark Enterprise -> PAYG -> Visiting DOC-ID & Care Pass) */}
        <PricingPlansMatrix />

        {/* Pricing Contact + Schedule Google Meet / Zoom + WhatsApp Section */}
        <section id="pricing-contact" className="border-t border-gray-200/80 bg-[#F8FAFC] py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-5xl mx-auto">
            <DemoContactForm
              source="pricing_page"
              heading="Contact Information"
              subheading="Need help choosing between our 4 bundles, Enterprise, or ₹1,499 Voice Flex (Pay-As-You-Go)? Schedule a call or share your details."
            />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
