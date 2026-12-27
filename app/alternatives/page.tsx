import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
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
  inrOffer,
  JsonLd,
} from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "Synthycon Alternatives & Comparisons — vs Wati, Gallabox, AiSensy & Interakt",
  description:
    "Compare Synthycon against generic WhatsApp tools (Wati, Gallabox, AiSensy, Interakt) for Indian clinics, polyclinics, and hospitals.",
  alternates: {
    canonical: "/alternatives",
  },
  openGraph: {
    title: "Synthycon vs Generic WhatsApp Tools for Indian Healthcare",
    description:
      "Why Indian clinics choose Synthycon over Wati, Gallabox, AiSensy, and Interakt: native DOC-ID/CLN-ID slot locking, AI Voice Receptionist, and Care Pass.",
    url: "/alternatives",
    type: "website",
  },
};

const alternativesHubGraph = graph([
  orgStub(),
  webPage({
    path: "/alternatives",
    name: "Synthycon Alternatives & Healthcare Comparisons",
    description:
      "Compare Synthycon against Wati, Gallabox, AiSensy, and Interakt for Indian clinics and hospitals.",
  }),
  breadcrumb("/alternatives", [{ name: "Home", path: "" }, { name: "Alternatives" }]),
  {
    "@type": "SoftwareApplication",
    "@id": SOFTWARE_ID,
    name: "Synthycon Operating System",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    url: `${SITE}/alternatives`,
    publisher: orgRef(),
    offers: inrOffer("999", "Clinic Core"),
  },
]);

export default function AlternativesHubPage() {
  const comparisons = Object.values(SEO_ALTERNATIVES);

  return (
    <main className="min-h-screen bg-white text-slate-900">
      <JsonLd data={alternativesHubGraph} />
      <Navigation />

      <section className="mx-auto max-w-5xl px-6 pb-12 pt-28 text-center">
        <span className="inline-flex items-center rounded-full border border-[#087fb9]/25 bg-[#087fb9]/10 px-3 py-1 text-xs font-bold uppercase tracking-widest text-[#087fb9]">
          Healthcare Comparisons
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Synthycon vs Generic WhatsApp Tools
        </h1>
        <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">
          Generic WhatsApp tools are built for e-commerce and generic lead capture. Synthycon is purpose-built for Indian clinics, visiting specialists, and hospitals — uniting OPD slot locking, Voice AI, and Care Pass.
        </p>
      </section>

      <section className="mx-auto max-w-6xl px-6 pb-20">
        <div className="grid gap-6 md:grid-cols-2">
          {comparisons.map((item) => (
            <article
              key={item.slug}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-slate-50/70 p-6 shadow-xs transition hover:border-[#087fb9]/40 hover:bg-white"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-[#087fb9]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-[#087fb9]">
                    vs {item.competitor}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">Healthcare Comparison</span>
                </div>
                <h2 className="mt-3 text-xl font-bold text-slate-900">{item.title}</h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.summary}</p>
                <ul className="mt-4 space-y-1.5 text-xs text-slate-700">
                  {item.rows.slice(0, 3).map((r) => (
                    <li key={r.feature} className="flex items-start gap-2">
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                      <span>
                        <strong>{r.feature}:</strong> {r.synthyconValue}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <Link
                href={`/alternatives/${item.slug}`}
                className="mt-6 inline-flex items-center gap-2 text-sm font-bold text-[#087fb9] hover:underline"
              >
                Read full {item.competitor} vs Synthycon breakdown
                <ArrowRight className="h-4 w-4" />
              </Link>
            </article>
          ))}
        </div>
      </section>

      <FooterSection />
    </main>
  );
}
