import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, ArrowRight, ShieldCheck, BadgePercent, Stethoscope } from "lucide-react";
import { Navbar, HeroStackLogoCluster, SiteFooter } from "@/components/ringg-home";
import { DemoContactForm } from "@/components/ringg-home/DemoContactForm";
import { GlareHover, MagicCard, NumberTicker } from "@/components/ui/magic-blocks";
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
  title: "Pricing — Outcome-Led Plans for Hospitals & Clinics",
  description:
    "Transparent INR plans engineered to recover missed calls and empty slots from day one. Start free as a visiting doctor (₹0) or launch Clinic CRM from ₹399/month (+18% GST) with 0% WhatsApp API markup.",
  alternates: {
    canonical: "/pricing",
  },
  openGraph: {
    title: "Synthycon Pricing — Outcome-Led Hospital & Clinic Plans",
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
    priceNum: 399,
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
    cardSurface: "border-sky-200/90 bg-sky-50/75",
    badgeClass: "bg-white/90 text-sky-900 border border-sky-200/80",
  },
  {
    name: "Voice Starter",
    price: "2499",
    priceNum: 2499,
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
    cardSurface: "border-teal-200/90 bg-teal-50/75",
    badgeClass: "bg-white/90 text-teal-900 border border-teal-200/80",
  },
  {
    name: "Pro Growth",
    price: "3499",
    priceNum: 3499,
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
    cardSurface: "border-slate-800 bg-[#071426]",
    badgeClass: "bg-teal-400/15 text-teal-200 border border-teal-400/30",
  },
  {
    name: "Hospital & Chain",
    price: "8000",
    priceNum: 8000,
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
    cardSurface: "border-indigo-200/90 bg-indigo-50/75",
    badgeClass: "bg-white/90 text-indigo-900 border border-indigo-200/80",
  },
];

const ALL_OFFER_PLANS = [
  { name: "Visiting Doctor", price: "0" },
  { name: "CRM + WhatsApp + Voice Pay-As-You-Go", price: "999" },
  ...CORE_PLANS.map((p) => ({ name: p.name, price: p.price })),
];

const pricingGraph = graph([
  orgStub(),
  webPage({
    path: "/pricing",
    name: "Synthycon Pricing — Outcome-Led Hospital & Clinic Plans",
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

function PlanCardInner({ plan }: { plan: (typeof CORE_PLANS)[number] }) {
  return (
    <>
      <div>
        <div className="flex items-center justify-between gap-2 min-h-[28px]">
          <h3 className="text-lg font-semibold tracking-tight">{plan.name}</h3>
          <span
            className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide shrink-0 ${plan.badgeClass}`}
          >
            {plan.badge}
          </span>
        </div>

        <div className="mt-4 flex items-baseline gap-1.5 pb-4 border-b border-current/10">
          <span className="text-3xl sm:text-4xl font-bold tracking-tight">
            <NumberTicker value={plan.priceNum} prefix="₹" />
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
    </>
  );
}

export default function PricingPage() {
  return (
    <div className="min-h-screen bg-white text-gray-950 font-sans selection:bg-gray-900 selection:text-white flex flex-col">
      <JsonLd data={pricingGraph} />
      <Navbar />

      <main className="flex-1">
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

        {/* Symmetric 4-Column Pricing Options powered by MagicUI GlareHover + MagicCard */}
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
              {CORE_PLANS.map((plan) =>
                plan.featured ? (
                  <GlareHover
                    key={plan.name}
                    className="rounded-2xl border border-slate-800 bg-[#071426] p-6 text-white shadow-xl ring-2 ring-[#4F46E5]/35"
                  >
                    <PlanCardInner plan={plan} />
                  </GlareHover>
                ) : (
                  <MagicCard
                    key={plan.name}
                    spotlightColor="rgba(15, 118, 110, 0.1)"
                    className={`rounded-2xl border p-6 text-gray-950 shadow-2xs hover:shadow-md transition-shadow ${plan.cardSurface}`}
                  >
                    <PlanCardInner plan={plan} />
                  </MagicCard>
                )
              )}
            </div>

            {/* Symmetric 2-Column Companion Access Row (Directly below the 4 core cards) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-stretch">
              <MagicCard
                spotlightColor="rgba(15, 118, 110, 0.1)"
                className="rounded-2xl border border-gray-200/90 bg-[#F8FAFC] p-6"
              >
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
                <div className="mt-5">
                  <Link
                    href="/login?next=/app/settings"
                    className="inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white hover:bg-gray-50 px-5 py-2.5 text-xs font-semibold text-gray-900 transition-colors"
                  >
                    Claim DOC-ID Free
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </MagicCard>

              <MagicCard
                spotlightColor="rgba(5, 150, 105, 0.1)"
                className="rounded-2xl border border-emerald-200/90 bg-emerald-50/50 p-6"
              >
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
                <div className="mt-5 flex flex-wrap items-center gap-3">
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
                    Need multi-branch volume pricing? →
                  </Link>
                </div>
              </MagicCard>
            </div>

            {/* Bottom Pay-As-You-Go Model: ₹999 + GST with Cumulative Progressive Voice Slabs */}
            <MagicCard
              spotlightColor="rgba(79, 70, 229, 0.12)"
              className="relative overflow-hidden rounded-3xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50/60 via-white to-teal-50/50 p-6 sm:p-8 shadow-xs"
            >
              <Image
                src="/brand/logos/synthycon-symbol.svg"
                alt=""
                width={260}
                height={260}
                aria-hidden="true"
                className="pointer-events-none select-none absolute -left-10 -bottom-12 w-56 h-56 opacity-[0.045] -rotate-12"
              />
              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
                <div className="lg:col-span-8 space-y-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-[#4F46E5] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-wider text-white">
                      Pay-As-You-Go Model
                    </span>
                    <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-0.5 text-[11px] font-semibold text-[#0F766E]">
                      Progressive Tier-Based Voice Rates
                    </span>
                  </div>

                  <h3 className="text-2xl font-semibold tracking-tight text-gray-950">
                    ₹999 + GST · CRM &amp; WhatsApp Suite + Voice Agent Pay-As-You-Go
                  </h3>

                  <p className="text-sm text-gray-600 leading-relaxed max-w-2xl">
                    Get full Clinic CRM, 0% Meta markup WhatsApp automation, Digital Rx, and Care Pass for <strong>₹999/mo + GST</strong>, and pay for Voice AI strictly as calls run via progressive usage slabs:
                  </p>

                  {/* Cumulative Progressive Tiered Voice Per-Min Slabs */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-2xl border border-gray-200 bg-white px-4 py-3 shadow-2xs">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                        0 – 250 mins / mo
                      </div>
                      <div className="mt-1 text-xl font-bold text-gray-950">
                        ₹6.49 <span className="text-xs font-medium text-gray-500">/ min</span>
                      </div>
                      <div className="text-[11px] text-gray-500 mt-0.5">Starter PAYG slab</div>
                    </div>

                    <div className="rounded-2xl border border-indigo-200 bg-white px-4 py-3 shadow-2xs">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">
                        251 – 500 mins / mo
                      </div>
                      <div className="mt-1 text-xl font-bold text-[#4F46E5]">
                        ₹5.35 <span className="text-xs font-medium text-gray-500">/ min</span>
                      </div>
                      <div className="text-[11px] text-gray-500 mt-0.5">Drops automatically</div>
                    </div>

                    <div className="rounded-2xl border border-teal-200 bg-white px-4 py-3 shadow-2xs">
                      <div className="text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
                        501 – 1,500+ mins / mo
                      </div>
                      <div className="mt-1 text-xl font-bold text-[#0F766E]">
                        ₹4.35 <span className="text-xs font-medium text-gray-500">/ min</span>
                      </div>
                      <div className="text-[11px] text-gray-500 mt-0.5">High-volume slab</div>
                    </div>
                  </div>

                  <p className="text-[11.5px] text-gray-500">
                    Cumulative progressive billing: first 250 mins at ₹6.49/min, next 250 mins at ₹5.35/min, and 501+ mins at ₹4.35/min from prepaid wallet. Fixed bundles (₹2,499 / ₹3,499 / ₹8,000) include monthly quotas plus 5★ Review Engine &amp; Recall Campaigns.
                  </p>
                </div>

                <div className="lg:col-span-4 flex flex-col items-start lg:items-end gap-3 border-t lg:border-t-0 lg:border-l border-indigo-200/70 pt-5 lg:pt-0 lg:pl-6">
                  <div>
                    <div className="text-3xl sm:text-4xl font-bold tracking-tight text-gray-950">
                      <NumberTicker value={999} prefix="₹" />
                      <span className="text-sm font-medium text-gray-500 ml-1">/ mo + GST</span>
                    </div>
                    <div className="text-xs font-semibold text-[#4F46E5] mt-0.5">
                      + Voice PAYG (₹6.49 → ₹5.35 → ₹4.35 / min)
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 w-full lg:justify-end">
                    <Link
                      href="/login?mode=signup&plan=payg"
                      className="inline-flex items-center justify-center gap-2 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors shadow-sm"
                    >
                      Start Pay-As-You-Go
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <a
                      href="#pricing-contact"
                      className="inline-flex items-center justify-center rounded-full border border-gray-300 bg-white hover:bg-gray-50 px-4 py-2.5 text-xs font-semibold text-gray-900 transition-colors"
                    >
                      Talk to Solutions
                    </a>
                  </div>
                </div>
              </div>
            </MagicCard>
          </div>
        </section>

        {/* Pricing Contact + Schedule Google Meet / Zoom + WhatsApp Section */}
        <section id="pricing-contact" className="border-t border-gray-200/80 bg-[#F8FAFC] py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-5xl mx-auto">
            <DemoContactForm
              source="pricing_page"
              heading="Contact Information"
              subheading="Need help choosing between our 4 bundles or ₹999 Pay-As-You-Go? Schedule a call or share your details."
            />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
