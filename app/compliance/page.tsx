import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import { Organ3DBadge } from "@/components/ocr/report-3d-icons";
import { SITE, breadcrumb, graph, orgStub, webPage, JsonLd } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "DPDP Act 2023, TRAI DND & CDSCO Compliance | Synthycon",
  description:
    "Healthcare compliance architecture for Indian clinics: DPDP Act 2023 B2B DPA, Mumbai data residency, TRAI TCCCPR/DND calling rules, CDSCO non-device status & Zero-PHI guardrails.",
  alternates: { canonical: "/compliance" },
  openGraph: {
    title: "DPDP Act 2023, TRAI DND & CDSCO Compliance | Synthycon",
    description:
      "Clear Data Fiduciary/Processor governance, TRAI DND voice rules, and CDSCO non-device boundaries for Indian hospitals & clinics.",
    url: "/compliance",
    type: "website",
    images: [{ url: "/og-synthycon-home.png", width: 1200, height: 630 }],
  },
};

export default function CompliancePage() {
  const path = "/compliance";
  const pageGraph = graph([
    orgStub(),
    webPage({
      path,
      name: "Synthycon Healthcare Compliance — DPDP Act 2023, TRAI DND & CDSCO",
      description:
        "B2B Data Processing Agreement, India data residency, TRAI DND calling hours, and CDSCO non-device status.",
    }),
    breadcrumb(path, [{ name: "Home", path: "" }, { name: "Compliance" }]),
  ]);

  const cards = [
    {
      icon: "doctor" as const,
      title: "DPDP Act 2023: Clinic is Fiduciary, Synthycon is Processor",
      points: [
        "1-click B2B Data Processing Agreement (DPA) signed during activation.",
        "Your clinic retains 100% ownership of patient records—zero selling or LLM training on PHI.",
        "Mumbai (India) data residency with strict PostgreSQL Row-Level Security (RLS).",
        "Explicit patient WhatsApp & Voice opt-in consent captured in booking flows.",
      ],
    },
    {
      icon: "lifestyle" as const,
      title: "TRAI TCCCPR / DND & Meta WhatsApp Guardrails",
      points: [
        "Outbound AI recovery & adherence calls gated strictly to 09:00–20:59 IST + DND-scrubbed.",
        "Official Meta Cloud API with Coexistence (no grey-market browser bots or ban risk).",
        "7-day clinic KYC lifecycle (PAN, Medical Council Reg, Trade/Clinical License, Address Proof).",
        "2-bookings/day safety lock per patient phone prevents spam or slot hoarding.",
      ],
    },
    {
      icon: "pdf" as const,
      title: "CDSCO Non-Device Status & Clinical Boundaries",
      points: [
        "Synthycon is administrative scheduling, documentation, and readability software—not a medical device.",
        "AI never diagnoses, prescribes, or alters medication doses; doctors verify and sign all outputs.",
        "Emergency keywords trigger immediate non-triage escalation to nearest emergency / Dial 108.",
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
          Trust, Privacy &amp; Indian Regulatory Posture
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Built for DPDP Act 2023, TRAI DND &amp; CDSCO clarity from Day 1.
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-lg">
          Indian medical directors and multi-branch clinic owners shouldn&apos;t have to guess whether their WhatsApp or Voice AI breaks telecom or privacy rules. Here is Synthycon&apos;s exact compliance architecture.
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

        <div className="mt-10 flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-[#07332f] p-6 text-white">
          <div>
            <h2 className="text-lg font-bold">Need our DPA or KYC checklist for hospital procurement?</h2>
            <p className="mt-1 text-sm text-teal-100">
              Operated by THERASYNERGY BIOMEDEX LLP (LLPIN: ACJ-4420) · support@synthycon.com
            </p>
          </div>
          <Link
            href="/contact"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#07332f]"
          >
            Contact Compliance Team <ArrowRight className="size-4" />
          </Link>
        </div>
        <p className="mt-4 text-xs text-slate-500">Canonical: {SITE}{path}</p>
      </main>
      <FooterSection />
    </div>
  );
}
