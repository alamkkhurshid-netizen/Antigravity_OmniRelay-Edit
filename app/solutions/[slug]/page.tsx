import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ArrowRight } from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import { IapVaccineCalculator } from "@/components/seo/iap-vaccine-calculator";
import { SEO_SOLUTIONS } from "@/lib/seo-solutions";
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
  return Object.keys(SEO_SOLUTIONS).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = SEO_SOLUTIONS[slug];
  if (!page) return { title: "Solution Not Found" };

  return {
    title: page.metaTitle,
    description: page.metaDescription,
    keywords: page.keywords,
    alternates: {
      canonical: `/solutions/${page.slug}`,
    },
    openGraph: {
      title: page.metaTitle,
      description: page.metaDescription,
      url: `/solutions/${page.slug}`,
      type: "website",
      images: [
        {
          url: "/og-synthycon-home.png",
          width: 1200,
          height: 630,
          alt: page.metaTitle,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: page.metaTitle,
      description: page.metaDescription,
      images: ["/og-synthycon-home.png"],
    },
  };
}

export default async function SolutionDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = SEO_SOLUTIONS[slug];
  if (!page) notFound();

  const audience = page.audience ?? ["Clinics", "Polyclinics", "Hospitals"];
  const primaryHref = page.primaryCtaHref ?? "/clinics";
  const primaryLabel = page.primaryCtaLabel ?? "Explore Clinic Platform";
  const isHealthcareAudience = audience.some((a) =>
    /clinic|hospital|ivf|dental|diagnostic|lab|polyclinic/i.test(a)
  );
  const path = `/solutions/${page.slug}`;
  const relatedSolutions = Object.values(SEO_SOLUTIONS)
    .filter((item) => item.slug !== page.slug);
  const metroMatch = page.slug.match(/^clinic-voice-agent-([a-z-]+)$/);
  const metroCity = metroMatch ? metroMatch[1].charAt(0).toUpperCase() + metroMatch[1].slice(1) : null;

  const solutionGraph = graph([
    orgStub(),
    webPage({
      path,
      name: page.metaTitle,
      description: page.metaDescription,
    }),
    breadcrumb(
      path,
      isHealthcareAudience
        ? [
            { name: "Home", path: "" },
            { name: "Clinics", path: "/clinics" },
            { name: page.title },
          ]
        : [
            { name: "Home", path: "" },
            { name: "Pricing", path: "/pricing" },
            { name: page.title },
          ]
    ),
    {
      ...clinicService({
        path,
        name: page.title,
        description: page.metaDescription,
        serviceType: page.eyebrow,
        price: "399",
        audience,
      }),
      ...(metroCity
        ? {
            areaServed: { "@type": "City", name: metroCity, containedInPlace: { "@type": "Country", name: "India" } },
            availableLanguage: ["en-IN", "hi-IN", "bn-IN"],
          }
        : {}),
    },
    {
      "@type": "SoftwareApplication",
      "@id": `${SITE}${path}#software`,
      name: `Synthycon — ${page.title}`,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Android, iOS",
      url: `${SITE}${path}`,
      publisher: orgRef(),
      description: page.metaDescription,
      offers: inrOffer("399", "Synthycon Starter"),
    },
    {
      "@type": "FAQPage",
      "@id": `${SITE}${path}#faq`,
      mainEntity: page.faqs.map((faq) => ({
        "@type": "Question",
        name: faq.question,
        acceptedAnswer: {
          "@type": "Answer",
          text: faq.answer,
        },
      })),
    },
  ]);

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <JsonLd data={solutionGraph} />
      <Navigation />

      <section className="mx-auto max-w-5xl px-6 pb-16 pt-28">
        <span className="inline-flex items-center rounded-full border border-[#087fb9]/25 bg-[#087fb9]/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-[#087fb9]">
          {page.eyebrow}
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          {page.heroHeading}
        </h1>
        <p className="mt-5 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-lg">
          {page.heroSubheading}
        </p>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href={primaryHref}
            className="inline-flex items-center gap-2 rounded-xl bg-[#071426] px-5 py-3 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            {primaryLabel} <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/book-a-demo"
            className="inline-flex items-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            Book a Live Demo
          </Link>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-3">
          {page.highlights.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6"
            >
              <CheckCircle2 className="h-5 w-5 text-teal-600" />
              <h2 className="mt-3 text-base font-bold text-slate-900">{item.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
            </div>
          ))}
        </div>

        {slug === "vaccination-followup-automation" && <IapVaccineCalculator />}

        <section className="mt-16 rounded-2xl border border-slate-200 bg-slate-50 p-8">
          <h2 className="text-xl font-bold text-slate-900">Frequently Asked Questions</h2>
          <div className="mt-6 space-y-5">
            {page.faqs.map((faq) => (
              <div key={faq.question} className="border-b border-slate-200 pb-4 last:border-b-0 last:pb-0">
                <h3 className="text-sm font-bold text-slate-900">{faq.question}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-12">
          <h2 className="text-lg font-bold text-slate-900">Explore More Synthycon Automation Solutions</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 md:grid-cols-3">
            {relatedSolutions.map((item) => (
              <Link
                key={item.slug}
                href={`/solutions/${item.slug}`}
                className="rounded-xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800 transition hover:border-slate-300 hover:bg-slate-50"
              >
                {item.title}
              </Link>
            ))}
          </div>
        </section>
      </section>

      <FooterSection />
    </main>
  );
}
