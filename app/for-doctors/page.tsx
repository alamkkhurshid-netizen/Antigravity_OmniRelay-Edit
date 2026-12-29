import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import { Organ3DBadge } from "@/components/ocr/report-3d-icons";
import { SITE, breadcrumb, graph, orgStub, webPage, JsonLd } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "For Visiting Doctors & Specialists | Isolated Chambers | Synthycon",
  description:
    "Built for Indian doctors practicing across multiple clinics: isolated Visiting Doctor Chambers, booked-patient-only Smart Lab Reports, 2-Page Digital Rx, and ₹0 starter tier.",
  alternates: { canonical: "/for-doctors" },
  openGraph: {
    title: "For Visiting Doctors & Specialists | Synthycon",
    description:
      "Manage multiple chambers cleanly with booked-patient-only report privacy, Smart Blood Report Views, and Audio MoM Scribe.",
    url: "/for-doctors",
    type: "website",
    images: [{ url: "/og-synthycon-home.png", width: 1200, height: 630 }],
  },
};

export default function ForDoctorsPage() {
  const path = "/for-doctors";
  const pageGraph = graph([
    orgStub(),
    webPage({
      path,
      name: "Synthycon for Visiting Doctors & Specialists",
      description:
        "Isolated multi-chamber OPD, booked-patient-only lab report privacy, Doctor Smart Report View, and 2-Page Digital Rx.",
    }),
    breadcrumb(path, [{ name: "Home", path: "" }, { name: "For Doctors" }]),
  ]);

  const pillars = [
    {
      icon: "doctor" as const,
      title: "Isolated Visiting Doctor Chambers",
      body: "Practice across 2–5 hospitals or polyclinics without mixing patient rosters. Each chamber keeps its own timings, fees, and conflict-locked calendar.",
    },
    {
      icon: "kidney" as const,
      title: "Booked-Patient-Only Report Privacy",
      body: "Doctors only see Smart Blood Reports and records for patients booked under their own name—never unrelated clinic patients.",
    },
    {
      icon: "pdf" as const,
      title: "Doctor Smart Report View (OPD & Review Modes)",
      body: "Review a 4-page lab PDF in 90 seconds: Top-4 First Look cards, visual range bars, automatic 2nd-report sparklines, and 1-tap Verify & Message to Care Pass.",
    },
    {
      icon: "rx" as const,
      title: "Audio MoM Scribe & 2-Page Digital Rx",
      body: "Capture visit minutes naturally and issue crisp 2-Page Digital Prescriptions with automatic salt/allergy warnings—zero extra typing.",
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-slate-900">
      <JsonLd data={pageGraph} />
      <Navigation />
      <main className="mx-auto max-w-5xl px-4 pb-20 pt-28 sm:px-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-teal-800">
          For Visiting Consultants &amp; Solo Specialists
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Your own private OPD workspace across every chamber you visit.
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-lg">
          You don&apos;t have to own the clinic to practice with clarity. Synthycon gives visiting specialists isolated chamber schedules, booked-patient-only lab reports, and a zero-app Patient Care Pass—starting at ₹0/month.
        </p>

        <div className="mt-7 flex flex-wrap gap-3">
          <Link
            href="/onboarding?plan=visiting_doctor"
            className="inline-flex items-center gap-2 rounded-xl bg-[#074f49] px-5 py-3 text-sm font-bold text-white shadow-sm hover:bg-[#053b36]"
          >
            Start Free Visiting Doctor Tier (₹0) <ArrowRight className="size-4" />
          </Link>
          <Link
            href="/solutions/smart-blood-report-easy-view"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
          >
            See Smart Blood Report View
          </Link>
        </div>

        <section className="mt-12 grid gap-4 sm:grid-cols-2">
          {pillars.map((item) => (
            <div key={item.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center gap-3">
                <Organ3DBadge group={item.icon} size={34} />
                <h2 className="text-lg font-bold text-slate-900">{item.title}</h2>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-600">{item.body}</p>
            </div>
          ))}
        </section>

        <section className="mt-12 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 className="text-xl font-bold text-slate-900">Built for Real Indian Visiting Practice</h2>
          <ul className="mt-4 grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
            {[
              "3-way live sync: Patient Care Pass ↔ Visiting Doctor ↔ Clinic CRM",
              "Pre-drafted 2–4 line patient report messages editable in 2 seconds",
              "WhatsAppable Repeat Lab Slip + reception follow-up loop",
              "CDSCO non-device workflow software — clinician always verifies & signs",
            ].map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-700" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs text-slate-500">
            Learn more about <Link href="/compliance" className="font-semibold text-teal-700 underline">DPDP Act 2023 &amp; CDSCO compliance</Link> or <Link href="/pricing" className="font-semibold text-teal-700 underline">compare full clinic plans</Link>. Canonical: {SITE}{path}
          </p>
        </section>
      </main>
      <FooterSection />
    </div>
  );
}
