import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, HeartHandshake, ShieldCheck, TrendingUp, Cpu, UserCheck } from "lucide-react";
import { Navbar, SiteFooter } from "@/components/ringg-home";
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
  title: "About Synthycon — Revenue Growth Architecture & Clinical Trust",
  description:
    "How Synthycon (a Therasynergy Biomedex company) helps clinics, hospitals, and service teams turn missed calls and empty slots into attended visits, patient retention, and measurable revenue growth.",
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
      "The people, outcome architecture, and trust-by-design governance behind Synthycon.",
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
    desc: "Technology exists to deliver measurable clinic outcomes — every enquiry attended, every slot filled, and zero autonomous clinical diagnosis or unconsented outreach.",
    icon: UserCheck,
    accent: "border-teal-200 bg-teal-50 text-[#0F766E]",
  },
  {
    num: "02",
    title: "Trust & Privacy by Design",
    desc: "Strict row-level tenant isolation, DPDP Act 2023 consent tracking, TRAI service-call hygiene, and auditable clinical boundaries are built into the core architecture.",
    icon: ShieldCheck,
    accent: "border-sky-200 bg-sky-50 text-sky-700",
  },
  {
    num: "03",
    title: "Automation That Pays Back",
    desc: "With 0% WhatsApp API markup and sub-second voice pickup, practices recover lost consultations and repeat visits in days — while staff keep warm handoff control.",
    icon: TrendingUp,
    accent: "border-indigo-200 bg-indigo-50 text-[#4F46E5]",
  },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-white text-gray-950 font-sans selection:bg-gray-900 selection:text-white flex flex-col">
      <JsonLd data={aboutGraph} />
      <Navbar />

      <main className="flex-1">
        {/* Editorial Hero Header (matches Homepage fonts, spacing & borders — without logo fan per preference) */}
        <section className="border-b border-gray-200/80 bg-white py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-4xl mx-auto text-center space-y-5">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50/80 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
              <span className="h-1.5 w-1.5 rounded-full bg-teal-600 animate-pulse" />
              About Synthycon · A Therasynergy Biomedex Company
            </div>

            <h1 className="text-3xl sm:text-[42px] lg:text-[48px] font-semibold tracking-[-0.03em] leading-[1.12] text-gray-950">
              Revenue growth architecture built on{" "}
              <span className="text-[#0F766E]">clinical trust.</span>
            </h1>

            <p className="text-[15px] sm:text-base text-gray-600 max-w-2xl mx-auto leading-relaxed">
              Synthycon engineers outcome-led operations software so healthcare clinics, diagnostic chains, and growing service teams never lose an inbound enquiry, an OPD slot, or a repeat customer. We start deep in healthcare — and extend the same dependable engine horizontally across retail and hospitality.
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

        {/* Operating Principles — Symmetric 3-Card Grid matching Homepage Bento Style */}
        <section className="border-b border-gray-200/80 bg-[#F8FAFC] py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-6xl mx-auto space-y-10">
            <div className="max-w-2xl space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
                Operating Principles
              </div>
              <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
                Engineered for real revenue impact, not vanity demos.
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
              {PRINCIPLES.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.num}
                    className="rounded-2xl border border-gray-200/90 bg-white p-6 sm:p-7 shadow-2xs flex flex-col justify-between space-y-5"
                  >
                    <div className="space-y-4">
                      <div className="flex items-center justify-between gap-3">
                        <span
                          className={`w-10 h-10 rounded-xl border flex items-center justify-center ${item.accent}`}
                        >
                          <Icon className="w-5 h-5" />
                        </span>
                        <span className="font-mono text-xs font-semibold text-gray-500">
                          {item.num}
                        </span>
                      </div>
                      <h3 className="text-lg font-semibold tracking-tight text-gray-950">
                        {item.title}
                      </h3>
                      <p className="text-sm text-gray-600 leading-relaxed">{item.desc}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Leadership — Symmetric 2-Column Split Matching Homepage Cards */}
        <section className="border-b border-gray-200/80 bg-white py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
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
              <article className="rounded-2xl border border-gray-200/90 bg-[#F8FAFC] p-7 sm:p-8 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#0F766E]">
                    Founder &amp; Product Owner
                  </div>
                  <h3 className="text-2xl font-semibold tracking-tight text-gray-950">
                    Khurshid Alam
                  </h3>
                  <p className="text-sm sm:text-[15px] text-gray-600 leading-relaxed">
                    Founder and product architect of Synthycon (Therasynergy Biomedex), focused on turning missed patient enquiries and fragmented follow-ups into reliable clinic growth and seamless patient journeys across India and global markets.
                  </p>
                </div>
                <div className="pt-3 border-t border-gray-200/80 text-xs text-gray-600">
                  Direct contact:{" "}
                  <a
                    href="mailto:khurshid.alam@synthycon.com"
                    className="font-semibold text-[#4F46E5] hover:underline"
                  >
                    khurshid.alam@synthycon.com
                  </a>
                </div>
              </article>

              <article className="rounded-2xl border border-gray-200/90 bg-[#F8FAFC] p-7 sm:p-8 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#4F46E5]">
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
                <div className="pt-3 border-t border-gray-200/80 text-xs text-gray-600">
                  Governed under human accountability &amp; enterprise audit controls.
                </div>
              </article>
            </div>
          </div>
        </section>

        {/* Aariv Impact Fund — Clean Dark #071426 Feature Band Matching Security & Cockpit Style */}
        <section id="impact" className="bg-white py-16 sm:py-20 px-4 sm:px-6 lg:px-8">
          <div className="max-w-6xl mx-auto">
            <div className="rounded-3xl border border-slate-800 bg-[#071426] p-7 sm:p-11 text-white shadow-xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-4 flex flex-col items-start lg:items-center justify-center rounded-2xl border border-white/15 bg-white/[0.04] p-7 text-left lg:text-center">
                <HeartHandshake className="w-7 h-7 text-teal-300 mb-3" />
                <span className="text-5xl font-extrabold tracking-tight text-white">2%</span>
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
