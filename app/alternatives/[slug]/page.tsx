import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2, AlertTriangle } from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import { SEO_ALTERNATIVES } from "@/lib/seo-alternatives";
import {
  SITE,
  SOFTWARE_ID,
  graph,
  orgStub,
  orgRef,
  webPage,
  breadcrumb,
  clinicService,
  inrOffer,
  JsonLd,
} from "@/lib/seo/jsonld";

export function generateStaticParams() {
  return Object.keys(SEO_ALTERNATIVES).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = SEO_ALTERNATIVES[slug];
  if (!page) return { title: "Comparison Not Found" };

  return {
    title: page.metaTitle,
    description: page.metaDescription,
    keywords: page.keywords,
    alternates: {
      canonical: `/alternatives/${page.slug}`,
    },
    openGraph: {
      title: page.metaTitle,
      description: page.metaDescription,
      url: `/alternatives/${page.slug}`,
      type: "website",
    },
  };
}

export default async function AlternativeDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = SEO_ALTERNATIVES[slug];
  if (!page) notFound();

  const path = `/alternatives/${page.slug}`;
  const comparisonGraph = graph([
    orgStub(),
    webPage({
      path,
      name: page.metaTitle,
      description: page.metaDescription,
    }),
    breadcrumb(path, [
      { name: "Home", path: "" },
      { name: "Alternatives", path: "/alternatives" },
      { name: `vs ${page.competitor}` },
    ]),
    clinicService({
      path,
      name: `Synthycon — ${page.competitor} Alternative for Clinics`,
      description: page.metaDescription,
      serviceType: "Healthcare CRM & Voice AI",
      price: "399",
      audience: ["Clinics", "Polyclinics", "Hospitals", "Doctors"],
    }),
    {
      "@type": "SoftwareApplication",
      "@id": SOFTWARE_ID,
      name: "Synthycon Operating System",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Android, iOS",
      url: `${SITE}${path}`,
      publisher: orgRef(),
      offers: inrOffer("399", "Clinic CRM"),
    },
  ]);

  return (
    <main id="main-content" className="min-h-screen bg-white text-slate-900">
      <JsonLd data={comparisonGraph} />
      <Navigation />

      <section className="mx-auto max-w-5xl px-6 pb-12 pt-28">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
          <Link href="/" className="hover:text-[#087fb9]">Home</Link>
          <span>/</span>
          <Link href="/alternatives" className="hover:text-[#087fb9]">Alternatives</Link>
          <span>/</span>
          <span className="text-slate-800">vs {page.competitor}</span>
        </div>

        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Why Indian Clinics Switch from {page.competitor} to Synthycon
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-lg">
          {page.summary}
        </p>
        <p className="mt-2 text-xs text-slate-500">
          <strong>{page.competitor} positioning note:</strong> {page.competitorPriceNote}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/pricing"
            className="inline-flex items-center gap-2 rounded-xl bg-[#087fb9] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#076a9b]"
          >
            See Synthycon INR Plans
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/clinics"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
          >
            Explore Clinic OS
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-14">
        <h2 className="text-2xl font-bold text-slate-900">
          Side-by-Side Comparison: {page.competitor} vs Synthycon
        </h2>
        <div className="mt-5 overflow-hidden rounded-2xl border border-slate-200 shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
            <thead className="bg-slate-900 text-white">
              <tr>
                <th className="px-4 py-3.5 font-semibold">Capability</th>
                <th className="px-4 py-3.5 font-semibold">{page.competitor} (Generic)</th>
                <th className="px-4 py-3.5 font-semibold text-teal-300">Synthycon (Healthcare-Native)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {page.rows.map((row) => (
                <tr key={row.feature} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3.5 font-semibold text-slate-900">{row.feature}</td>
                  <td className="px-4 py-3.5 text-slate-600">{row.competitorValue}</td>
                  <td className="px-4 py-3.5 font-semibold text-emerald-800">
                    <span className="inline-flex items-start gap-1.5">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      <span>{row.synthyconValue}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-14">
        <h2 className="text-2xl font-bold text-slate-900">
          Where Generic WhatsApp Tools Break in Indian Clinics
        </h2>
        <div className="mt-5 grid gap-5 md:grid-cols-3">
          {page.whereGenericBreaks.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-amber-200/80 bg-amber-50/40 p-5"
            >
              <div className="flex items-center gap-2 text-amber-800">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <h3 className="text-sm font-bold">{item.title}</h3>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-700">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-6 pb-14">
        <h2 className="text-2xl font-bold text-slate-900">
          Frequently Asked Questions ({page.competitor} Migration)
        </h2>
        <div className="mt-5 space-y-4">
          {page.faqs.map((faq) => (
            <div key={faq.question} className="rounded-2xl border border-slate-200 bg-slate-50/60 p-5">
              <h3 className="text-base font-bold text-slate-900">{faq.question}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{faq.answer}</p>
            </div>
          ))}
        </div>
      </section>

      {page.deepGuide && page.deepGuide.length > 0 && (
        <section className="mx-auto max-w-5xl px-6 pb-20">
          <div className="rounded-3xl border border-slate-200 bg-slate-50/70 p-6 sm:p-10 space-y-8">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#087fb9]">
                Detailed Clinic Buyer&apos;s Guide
              </span>
              <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
                Complete Technical &amp; Cost Breakdown: {page.competitor} vs Synthycon
              </h2>
            </div>
            {page.deepGuide.map((sec) => (
              <div key={sec.heading} className="space-y-3 border-t border-slate-200/80 pt-6 first:border-t-0 first:pt-0">
                <h3 className="text-lg font-bold text-slate-900">{sec.heading}</h3>
                {sec.paragraphs.map((p, idx) => (
                  <p key={idx} className="text-sm sm:text-base leading-relaxed text-slate-700">
                    {p}
                  </p>
                ))}
              </div>
            ))}
            <div className="flex flex-wrap gap-3 pt-4 border-t border-slate-200">
              <Link
                href="/0-percent-whatsapp-markup"
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-800"
              >
                Read Full 0% Meta Rate Card Breakdown <ArrowRight className="h-3.5 w-3.5" />
              </Link>
              <Link
                href="/book-a-demo"
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-slate-800 hover:bg-slate-50"
              >
                Schedule Migration Walkthrough
              </Link>
            </div>
          </div>
        </section>
      )}

      <FooterSection />
    </main>
  );
}
