import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, HeartHandshake, ShieldCheck, TrendingUp, Cpu, UserCheck, Sparkles } from "lucide-react";
import { Navbar, SiteFooter } from "@/components/ringg-home";
import { BentoGrid, MagicCard, NumberTicker } from "@/components/ui/magic-blocks";
import {
  FOUNDER_ID,
  ORG_ID,
  graph,
  orgStub,
  ref,
  webPage,
  breadcrumb,
  JsonLd,
} from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "About Synthycon — Outcome-Led Revenue Growth & Clinical Trust",
  description:
    "How Synthycon (a Therasynergy Biomedex company) helps hospitals and clinics turn missed calls and empty slots into attended visits, patient retention, and measurable revenue growth.",
  alternates: {
    canonical: "/about",
  },
};

const aboutGraph = graph([
  orgStub(),
  webPage({
    path: "/about",
    name: "About Synthycon",
    description:
      "The leadership, operating principles, and trust-by-design architecture behind Synthycon.",
  }),
  breadcrumb("/about", [{ name: "Home", path: "" }, { name: "About" }]),
  {
    "@type": "Person",
    "@id": FOUNDER_ID,
    name: "Khurshid Alam",
    jobTitle: "Founder",
    worksFor: ref(ORG_ID),
  },
]);

const PRINCIPLES = [
  {
    num: "01",
    title: "Outcome & Clinical Accountability",
    desc: "Technology exists to deliver measurable clinic results — every enquiry attended, every slot filled, and zero autonomous clinical diagnosis or unconsented outreach.",
    icon: UserCheck,
    accent: "border-teal-200 bg-teal-50 text-[#0F766E]",
    spotlight: "rgba(15, 118, 110, 0.12)",
  },
  {
    num: "02",
    title: "Trust & Privacy by Design",
    desc: "Strict row-level tenant isolation, DPDP Act 2023 consent tracking, TRAI service-call hygiene, and auditable clinical boundaries are built into the core architecture.",
    icon: ShieldCheck,
    accent: "border-sky-200 bg-sky-50 text-sky-700",
    spotlight: "rgba(2, 132, 199, 0.12)",
  },
  {
    num: "03",
    title: "Automation That Pays Back",
    desc: "With 0% WhatsApp API markup and sub-second voice pickup, practices recover lost consultations and repeat visits in days — while staff keep warm handoff control.",
    icon: TrendingUp,
    accent: "border-indigo-200 bg-indigo-50 text-[#4F46E5]",
    spotlight: "rgba(79, 70, 229, 0.12)",
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-white text-gray-950 font-sans selection:bg-gray-900 selection:text-white flex flex-col">
      <JsonLd data={aboutGraph} />
      <Navbar />

      <main id="main-content" className="flex-1">
        {/* Editorial Hero Header — matches Homepage fonts & spacing without logo fan per instruction */}
        <section className="relative overflow-hidden border-b border-gray-200/80 bg-white py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-45"
            style={{
              backgroundImage: "radial-gradient(#D1D5DB 1px, transparent 1px)",
              backgroundSize: "22px 22px",
            }}
          />
          <div className="relative z-10 max-w-4xl mx-auto text-center space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/90 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
              <Sparkles className="w-3.5 h-3.5 text-[#0F766E]" />
              About Synthycon · A Therasynergy Biomedex Company
            </div>

            <h1 className="text-3xl sm:text-[42px] lg:text-[48px] font-semibold tracking-[-0.03em] leading-[1.12] text-gray-950">
              Revenue growth architecture built on{" "}
              <span className="text-[#0F766E]">clinical trust.</span>
            </h1>

            <p className="text-[15px] sm:text-base text-gray-600 max-w-2xl mx-auto leading-relaxed">
              Synthycon engineers outcome-led operations software so hospitals and clinics never lose an inbound enquiry, an OPD slot, or a returning patient. Live today for Indian and global healthcare teams — and architected to scale cleanly as new verticals launch.
            </p>

            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/login?mode=signup"
                className="inline-flex items-center gap-2 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-colors"
              >
                <span>Start Free Trial</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 rounded-full border border-gray-200 bg-white hover:bg-gray-50 px-6 py-3 text-sm font-medium text-gray-900 transition-colors"
              >
                <span>View Outcome Pricing</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Proof Counters Bento Strip */}
        <section className="border-b border-gray-200/80 bg-[#F8FAFC] py-10 px-4 sm:px-6 lg:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div className="rounded-2xl border border-gray-200/90 bg-white p-5 text-center shadow-2xs">
              <div className="text-3xl font-bold tracking-tight text-[#0F766E]">
                <NumberTicker value={0} suffix="%" />
              </div>
              <div className="mt-1 text-xs font-semibold text-gray-950">WhatsApp API Markup</div>
              <div className="text-[11px] text-gray-600 mt-0.5">Direct Meta rate card billing</div>
            </div>
            <div className="rounded-2xl border border-gray-200/90 bg-white p-5 text-center shadow-2xs">
              <div className="text-3xl font-bold tracking-tight text-gray-950">
                &lt;<NumberTicker value={600} suffix="ms" />
              </div>
              <div className="mt-1 text-xs font-semibold text-gray-950">Voice Response Latency</div>
              <div className="text-[11px] text-gray-600 mt-0.5">Natural bilingual slot lock on call</div>
            </div>
            <div className="rounded-2xl border border-gray-200/90 bg-white p-5 text-center shadow-2xs">
              <div className="text-3xl font-bold tracking-tight text-[#4F46E5]">
                <NumberTicker value={10} suffix=" min" />
              </div>
              <div className="mt-1 text-xs font-semibold text-gray-950">Go-Live Clinic Setup</div>
              <div className="text-[11px] text-gray-600 mt-0.5">Keep your existing number &amp; HMS</div>
            </div>
          </div>
        </section>

        {/* Operating Principles — MagicUI BentoGrid + MagicCard */}
        <section className="border-b border-gray-200/80 bg-white py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-6xl mx-auto space-y-10">
            <div className="max-w-2xl space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
                Operating Principles
              </div>
              <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
                Engineered for measurable clinic revenue, not vanity demos.
              </h2>
            </div>

            <BentoGrid>
              {PRINCIPLES.map((item) => {
                const Icon = item.icon;
                return (
                  <MagicCard
                    key={item.num}
                    spotlightColor={item.spotlight}
                    className="rounded-2xl border border-gray-200/90 bg-[#F8FAFC] p-6 sm:p-7 shadow-2xs"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center ${item.accent}`}
                        >
                          <Icon className="w-5 h-5" />
                        </span>
                        <span className="font-mono text-xs font-semibold text-gray-600">
                          {item.num}
                        </span>
                      </div>
                      <h3 className="text-lg font-semibold tracking-tight text-gray-950">
                        {item.title}
                      </h3>
                      <p className="text-sm text-gray-600 leading-relaxed">{item.desc}</p>
                    </div>
                  </MagicCard>
                );
              })}
            </BentoGrid>
          </div>
        </section>

        {/* Leadership — Symmetric 2-Column MagicCard Grid */}
        <section className="border-b border-gray-200/80 bg-[#F8FAFC] py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-6xl mx-auto space-y-10">
            <div className="max-w-2xl space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#4F46E5]">
                Leadership
              </div>
              <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
                Built with ambition. Governed with clarity.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
              <MagicCard
                spotlightColor="rgba(15, 118, 110, 0.12)"
                className="rounded-2xl border border-gray-200/90 bg-white p-7 sm:p-8 shadow-2xs"
              >
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
                    Founder &amp; Product Owner
                  </div>
                  <h3 className="text-2xl font-semibold tracking-tight text-gray-950">
                    Khurshid Alam
                  </h3>
                  <p className="text-sm sm:text-[15px] text-gray-600 leading-relaxed">
                    Founder and product architect of Synthycon (Therasynergy Biomedex), focused on turning missed patient enquiries and fragmented follow-ups into reliable hospital &amp; clinic growth across India and global markets.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-gray-100 text-xs text-gray-600">
                  Partnerships &amp; inquiries:{" "}
                  <a
                    href="mailto:connect@synthycon.com"
                    className="font-semibold text-[#4F46E5] hover:underline"
                  >
                    connect@synthycon.com
                  </a>
                </div>
              </MagicCard>

              <MagicCard
                spotlightColor="rgba(79, 70, 229, 0.12)"
                className="rounded-2xl border border-gray-200/90 bg-white p-7 sm:p-8 shadow-2xs"
              >
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50/70 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">
                    <Cpu className="w-3.5 h-3.5" />
                    AI CTO
                  </div>
                  <h3 className="text-2xl font-semibold tracking-tight text-gray-950">
                    Aariv
                  </h3>
                  <p className="text-sm sm:text-[15px] text-gray-600 leading-relaxed">
                    Aariv is Synthycon’s AI CTO — an engineering intelligence assistant supporting architecture, reliability checks, and rapid delivery under strict human oversight. Aariv is not a human corporate officer, legal signatory, or independent fiduciary.
                  </p>
                </div>
                <div className="mt-6 pt-4 border-t border-gray-100 text-xs text-gray-600">
                  Governed under human accountability &amp; enterprise audit controls.
                </div>
              </MagicCard>
            </div>
          </div>
        </section>

        {/* Aariv Impact Fund — Dark #071426 Showcase Band */}
        <section id="impact" className="bg-white py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-6xl mx-auto">
            <div className="rounded-3xl border border-slate-800 bg-[#071426] p-7 sm:p-11 text-white shadow-xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-4 flex flex-col items-start lg:items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] p-7 text-left lg:text-center">
                <HeartHandshake className="w-7 h-7 text-teal-300 mb-3" />
                <span className="text-5xl font-extrabold tracking-tight text-white">
                  <NumberTicker value={2} suffix="%" />
                </span>
                <span className="mt-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-300">
                  Social Impact Pledge
                </span>
              </div>

              <div className="lg:col-span-8 space-y-4">
                <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-teal-300">
                  Aariv Impact Fund
                </div>
                <h2 className="text-3xl sm:text-[38px] font-semibold tracking-[-0.025em] leading-[1.12] text-white">
                  Progress measured by people helped.
                </h2>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  Synthycon pledges 2% of eligible revenue to the Aariv Impact Fund. The programme operates with a separate ledger, documented eligibility rules, and verified reporting before any public contribution totals or beneficiary claims are published.
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  This is a voluntary company pledge and is not described as statutory CSR unless Synthycon’s legal and accounting advisers confirm that status.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
