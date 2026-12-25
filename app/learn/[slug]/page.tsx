import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import { SEO_LEARN_ARTICLES } from "@/lib/seo-learn";
import {
  SITE,
  breadcrumb,
  FOUNDER_ID,
  graph,
  JsonLd,
  orgRef,
  orgStub,
  webPage,
} from "@/lib/seo/jsonld";

export function generateStaticParams() {
  return Object.keys(SEO_LEARN_ARTICLES).map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = SEO_LEARN_ARTICLES[slug];
  if (!article) return { title: "Guide Not Found" };

  return {
    title: article.metaTitle,
    description: article.metaDescription,
    keywords: article.keywords,
    alternates: {
      canonical: `/learn/${article.slug}`,
    },
    openGraph: {
      title: article.metaTitle,
      description: article.metaDescription,
      url: `/learn/${article.slug}`,
      type: "article",
    },
  };
}

export default async function LearnArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = SEO_LEARN_ARTICLES[slug];
  if (!article) notFound();

  const path = `/learn/${article.slug}`;
  const articleGraph = graph([
    orgStub(),
    webPage({
      path,
      name: article.metaTitle,
      description: article.metaDescription,
      dateModified: article.publishedAt,
    }),
    breadcrumb(path, [
      { name: "Home", path: "" },
      { name: "Learn", path: "/learn" },
      { name: article.title },
    ]),
    {
      "@type": "Article",
      "@id": `${SITE}${path}#article`,
      headline: article.title,
      description: article.metaDescription,
      datePublished: article.publishedAt,
      dateModified: article.publishedAt,
      author: {
        "@type": "Person",
        "@id": FOUNDER_ID,
        name: "Khurshid Alam",
        url: `${SITE}/about`,
      },
      publisher: orgRef(),
      mainEntityOfPage: `${SITE}${path}`,
    },
  ]);

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <JsonLd data={articleGraph} />
      <Navigation />

      <article className="mx-auto max-w-3xl px-6 pb-20 pt-28">
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
          <Link href="/" className="hover:text-[#087fb9]">Home</Link>
          <span>/</span>
          <Link href="/learn" className="hover:text-[#087fb9]">Learn</Link>
          <span>/</span>
          <span className="text-slate-800">{article.category}</span>
        </div>

        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
          {article.title}
        </h1>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
          <span>By <strong className="text-slate-800">Khurshid Alam</strong> · Synthycon</span>
          <span>•</span>
          <time dateTime={article.publishedAt}>{article.publishedAt}</time>
          <span>•</span>
          <span>{article.readTime}</span>
        </div>

        <p className="mt-6 text-base leading-relaxed text-slate-700 font-medium">
          {article.excerpt}
        </p>

        <div className="mt-10 space-y-10">
          {article.sections.map((sec) => (
            <section key={sec.heading} className="space-y-3 border-t border-slate-200 pt-6">
              <h2 className="text-xl font-bold text-slate-900">{sec.heading}</h2>
              {sec.paragraphs.map((p, idx) => (
                <p key={idx} className="text-sm sm:text-base leading-relaxed text-slate-700">
                  {p}
                </p>
              ))}
              {sec.bullets && (
                <ul className="space-y-2 pt-2">
                  {sec.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-sm text-slate-700">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-600" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>

        <div className="mt-12 rounded-2xl border border-slate-200 bg-slate-50 p-6 space-y-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-slate-800">
            Related Pages
          </h2>
          <div className="flex flex-wrap gap-3">
            {article.relatedLinks.map((lnk) => (
              <Link
                key={lnk.href}
                href={lnk.href}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-800 hover:border-[#087fb9] hover:text-[#087fb9]"
              >
                <span>{lnk.label}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ))}
          </div>
        </div>
      </article>

      <FooterSection />
    </main>
  );
}
