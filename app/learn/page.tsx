import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BookOpen } from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import { SEO_LEARN_ARTICLES } from "@/lib/seo-learn";
import { breadcrumb, graph, JsonLd, orgStub, webPage } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "Synthycon Clinic Automation Guides & Research (`/learn`) | Synthycon",
  description:
    "Practical engineering and pricing guides for Indian clinics: 2026 Meta WhatsApp API markups, Bengali/Banglish clinic voice AI, and multi-chamber visiting-doctor scheduling.",
  alternates: {
    canonical: "/learn",
  },
};

export default function LearnIndexPage() {
  const articles = Object.values(SEO_LEARN_ARTICLES);
  const indexGraph = graph([
    orgStub(),
    webPage({
      path: "/learn",
      name: "Synthycon Clinic Automation Guides & Engineering Research",
      description:
        "Independent cost breakdowns and clinical workflow engineering guides built from real Indian OPD operations.",
      dateModified: "2026-12-26",
    }),
    breadcrumb("/learn", [
      { name: "Home", path: "" },
      { name: "Learn & Guides" },
    ]),
  ]);

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <JsonLd data={indexGraph} />
      <Navigation />

      <section className="mx-auto max-w-5xl px-6 pb-20 pt-28">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold uppercase tracking-wider text-indigo-800">
          <BookOpen className="h-3.5 w-3.5" /> Engineering &amp; Pricing Playbooks
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Transparent Clinic Automation Guides
        </h1>
        <p className="mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">
          Unfiltered breakdowns of WhatsApp Cloud API pricing, Indian regional Voice AI design, and multi-chamber clinic scheduling.
        </p>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          {articles.map((article) => (
            <Link
              key={article.slug}
              href={`/learn/${article.slug}`}
              className="group rounded-2xl border border-slate-200 bg-slate-50/70 p-6 transition hover:border-[#087fb9]/50 hover:bg-white hover:shadow-md"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span className="text-[#087fb9]">{article.category}</span>
                <span>{article.readTime}</span>
              </div>
              <h2 className="mt-3 text-xl font-bold text-slate-900 group-hover:text-[#087fb9]">
                {article.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{article.excerpt}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 group-hover:text-[#087fb9]">
                Read Guide <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <FooterSection />
    </main>
  );
}
