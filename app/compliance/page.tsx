import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import { Organ3DBadge } from "@/components/ocr/report-3d-icons";
import { SITE, breadcrumb, graph, orgStub, webPage, JsonLd } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "DPDP Act 2023, TRAI 1600/1601 & CDSCO Compliance | Synthycon",
  description:
    "Clinic software India compliance: DPDP Act 2023 B2B DPA, Mumbai residency, TRAI 1600/1601 & DND voice rules, and CDSCO non-device clinical workflow guardrails.",
  alternates: { canonical: "/compliance" },
  openGraph: {
    title: "DPDP Act 2023, TRAI 1600/1601 & CDSCO Compliance | Synthycon",
    description:
      "Clear Data Fiduciary/Processor governance, TRAI 1600/1601 & DND voice rules, and CDSCO non-device boundaries for Indian hospitals & clinics.",
    url: "/compliance",
    type: "website",
    images: [{ url: "/og-synthycon-home.png", width: 1200, height: 630 }],
  },
};

export default function CompliancePage() {
  const path = "/compliance";
  const faqs = [
    {
      question: "How does Synthycon handle TRAI 1600/1601 vs 140 series healthcare calling?",
      answer:
        "Transactional appointment callbacks, no-show backfill outreach, and post-consult care reminders operate on verified service/transactional routes with DND-scrubbing and 09:00–20:59 IST calling windows—separate from 140 promotional telemarketing.",
    },
    {
      question: "Are patient records or lab PDFs ever used to train AI models?",
      answer:
        "Never. Under our DPDP Act 2023 B2B DPA, your clinic remains the Data Fiduciary and Synthycon operates with zero-data-retention (ZDR) LLM endpoints so PHI is never sold or used for model training.",
    },
    {
      question: "How do clinics export or delete patient data on exit?",
      answer:
        "Clinics retain 100% ownership and can request full structured data export and permanent erasure of patient records upon offboarding.",
    },
    {
      question: "How does Synthycon handle DPDP breach notifications?",
      answer:
        "In the event of a confirmed security incident affecting clinic-processed personal data, Synthycon notifies the clinic Data Fiduciary promptly with impact details to support statutory DPDP reporting.",
    },
  ];

  const pageGraph = graph([
    orgStub(),
    webPage({
      path,
      name: "Synthycon Clinic Software India Compliance — DPDP Act 2023, TRAI 1600/1601 & CDSCO",
      description:
        "B2B Data Processing Agreement, Mumbai data residency, TRAI 1600/1601 & DND calling rules, and CDSCO non-device boundaries.",
    }),
    breadcrumb(path, [{ name: "Home", path: "" }, { name: "Compliance" }]),
    {
      "@type": "FAQPage",
      "@id": `${SITE}${path}#faq`,
      mainEntity: faqs.map((f) => ({
        "@type": "Question",
        name: f.question,
        acceptedAnswer: { "@type": "Answer", text: f.answer },
      })),
    },
  ]);

  const cards = [
    {
      icon: "doctor" as const,
      title: "DPDP Act 2023: Clinic is Fiduciary, Synthycon is Processor",
      points: [
        "1-click B2B Data Processing Agreement (DPA) signed during clinic onboarding.",
        "100% clinic ownership of patient records—zero selling and zero-data-retention (ZDR) LLM endpoints (no training on PHI).",
        "Mumbai (India) data residency with encrypted storage and clinic-isolated PostgreSQL Row-Level Security (RLS).",
        "Explicit patient WhatsApp & Voice opt-in consent captured in booking flows, plus full export & erasure on exit.",
      ],
    },
    {
      icon: "lifestyle" as const,
      title: "TRAI 1600/1601, TCCCPR / DND & Meta WhatsApp Guardrails",
      points: [
        "TRAI 1600/1601-aligned transactional/service healthcare calling posture (distinct from 140 promotional lines), DND-scrubbed and gated to 09:00–20:59 IST.",
        "Official Meta Cloud API with Coexistence — policy-compliant API routing (no grey-market browser bots).",
        "7-day clinic onboarding KYC window (PAN, Medical Council Reg, Trade/Clinical License, Address Proof).",
        "2-bookings/day safety lock per patient phone prevents spam or slot hoarding.",
      ],
    },
    {
      icon: "pdf" as const,
      title: "CDSCO Non-Device Intended-Use & Clinical Boundaries",
      points: [
        "Intended-use workflow software only — administrative scheduling, documentation, and readability; not intended to diagnose, treat, or replace clinician judgment.",
        "AI never diagnoses, prescribes, or alters medication doses; licensed clinicians verify and sign all outputs.",
        "Emergency keywords trigger immediate non-triage escalation to nearest emergency / Dial 108 or 112.",
        "Zero-PHI Google Review Replies ensure patient health details never appear in public reviews.",
      ],
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-slate-900">
      <JsonLd data={pageGraph} />
      <Navigation />
      <main className="mx-auto max-w-5xl px-4 pb-20 pt-28 sm:px-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-indigo-800">
          Clinic Software India · Trust &amp; Regulatory Posture
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Indian clinic software built for DPDP Act 2023, TRAI 1600/1601 &amp; CDSCO.
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-lg">
          Unofficial WhatsApp browser bots get clinic numbers banned, unverified spam-series calls trigger TRAI penalties, and generic AI tools risk leaking PHI into public LLMs. Synthycon embeds DPDP Act 2023, TRAI telecom guardrails, and CDSCO non-device boundaries from Day 1.
        </p>

        <section className="mt-10 grid gap-5">
          {cards.map((c) => (
            <div key={c.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-3">
                <Organ3DBadge group={c.icon} size={32} />
                <h2 className="text-lg font-bold text-slate-900">{c.title}</h2>
              </div>
              <ul className="mt-4 grid gap-2.5 text-sm text-slate-700 sm:grid-cols-2">
                {c.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-700" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>

        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 className="text-xl font-bold text-slate-900">Compliance &amp; Procurement FAQs</h2>
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            {faqs.map((faq) => (
              <div key={faq.question}>
                <h3 className="text-sm font-bold text-slate-900">{faq.question}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#07332f] p-6 text-white">
          <div>
            <h2 className="text-lg font-bold">Need our DPA or KYC checklist for hospital procurement?</h2>
            <p className="mt-1 text-sm text-teal-100">
              Operated by THERASYNERGY BIOMEDEX LLP (LLPIN: ACJ-4420) ·{" "}
              <a href="mailto:support@synthycon.com" className="underline hover:text-white">
                support@synthycon.com
              </a>
            </p>
          </div>
          <Link
            href="/contact?topic=compliance"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#07332f]"
          >
            Request DPA &amp; Compliance Pack <ArrowRight className="size-4" />
          </Link>
        </div>
      </main>
      <FooterSection />
    </div>
  );
}
