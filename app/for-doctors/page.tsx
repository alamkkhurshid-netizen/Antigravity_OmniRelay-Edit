import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import { Organ3DBadge } from "@/components/ocr/report-3d-icons";
import { SITE, breadcrumb, graph, orgStub, webPage, JsonLd } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "Visiting Doctor Clinic Software India | ₹0 Start | Synthycon",
  description:
    "Private OPD clinic software India for visiting doctors: multi-chamber schedules, booked-patient-only Smart Blood Reports, 2-Page Digital Rx, ₹0/month start.",
  alternates: { canonical: "/for-doctors" },
  openGraph: {
    title: "Visiting Doctor Clinic Software India | Synthycon",
    description:
      "Multi-chamber OPD schedules, booked-patient-only Smart Blood Report View, Voice Consultation Summary, and 2-Page Digital Rx.",
    url: "/for-doctors",
    type: "website",
    images: [{ url: "/og-synthycon-home.png", width: 1200, height: 630 }],
  },
};

export default function ForDoctorsPage() {
  const path = "/for-doctors";
  const faqs = [
    {
      question: "What is included in the ₹0 Visiting Doctor tier?",
      answer:
        "Independent consultants get isolated multi-chamber schedules, booked-patient-only Smart Blood Report Views, Voice Consultation Summary, and 2-Page Digital Rx for your own OPD practice at ₹0/month platform fee.",
    },
    {
      question: "Can clinic owners see patients from my other chambers?",
      answer:
        "No. Every chamber is isolated with strict clinic- and doctor-scoped Row-Level Security. Clinic A can never view your rosters, notes, or patient lab reports from Clinic B.",
    },
    {
      question: "Do I need clinic owner approval to start?",
      answer:
        "No. You can set up your standalone Visiting Doctor workspace in minutes, or connect seamlessly if a partner clinic already uses Synthycon CRM.",
    },
    {
      question: "Do patients need to download an app to receive my Care Pass summary?",
      answer:
        "No. Verified 2–4 line report summaries, Digital Rx PDFs, and Repeat Lab Slips open directly in WhatsApp and any mobile browser.",
    },
  ];

  const pageGraph = graph([
    orgStub(),
    webPage({
      path,
      name: "Visiting Doctor Clinic Software India | Synthycon",
      description:
        "Private multi-chamber OPD, booked-patient-only lab report privacy, Doctor Smart Report View, and 2-Page Digital Rx.",
    }),
    breadcrumb(path, [{ name: "Home", path: "" }, { name: "For Doctors" }]),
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

  const pillars = [
    {
      icon: "doctor" as const,
      title: "Private Multi-Chamber OPD",
      body: "Practice across 2–5 hospitals or polyclinics without double-bookings or mixed patient rosters. Each chamber keeps its own timings, fees, and conflict-locked calendar.",
    },
    {
      icon: "kidney" as const,
      title: "Booked-Patient-Only Report Privacy",
      body: "Doctors only see Smart Blood Report Views and records for patients booked under their own name—never unrelated clinic patients.",
    },
    {
      icon: "pdf" as const,
      title: "Doctor Smart Report View (OPD & Review Modes)",
      body: "Review a 4–6 page lab PDF in a ~90-second review layout: Top-4 Priority Cards, visual range bars, automatic 2nd-report sparklines, and 1-tap Verify & Message to Care Pass.",
    },
    {
      icon: "rx" as const,
      title: "Voice Consultation Summary & 2-Page Digital Rx",
      body: "Capture visit notes naturally and issue crisp 2-Page Digital Prescriptions with clinician-verified salt and allergy reference prompts.",
    },
  ];

  return (
    <div className="min-h-screen bg-[#FAFAF9] text-slate-900">
      <JsonLd data={pageGraph} />
      <Navigation />
      <main className="mx-auto max-w-5xl px-4 pb-20 pt-28 sm:px-6">
        <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-bold uppercase tracking-wider text-teal-800">
          Visiting Doctor Clinic Software India
        </span>
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
          Visiting doctor clinic software for every chamber you practice in.
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-relaxed text-slate-600 sm:text-lg">
          Practicing across 2–5 clinics shouldn&apos;t mean double-booked OPDs, shared clinic logins exposing unrelated patients, or squinting at 6-page PDFs during a 3-minute consult. Synthycon gives visiting specialists a private, clinic-isolated workspace and zero-app Patient Care Pass—starting at ₹0/month.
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
              "Pre-drafted 2–4 line patient report messages editable in seconds",
              "WhatsApp-ready Repeat Lab Slip + reception follow-up loop",
              "CDSCO non-device workflow software — clinician always verifies & signs",
            ].map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal-700" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
          <p className="mt-5 text-xs text-slate-500">
            Learn more about <Link href="/compliance" className="font-semibold text-teal-700 underline">DPDP Act 2023 &amp; CDSCO compliance</Link> or <Link href="/pricing" className="font-semibold text-teal-700 underline">compare full clinic plans</Link>.
          </p>
        </section>

        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <h2 className="text-xl font-bold text-slate-900">Frequently Asked Questions</h2>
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
            <h2 className="text-lg font-bold">Ready to run your chambers cleanly?</h2>
            <p className="mt-1 text-sm text-teal-100">
              Start on the ₹0 Visiting Doctor tier or upgrade anytime as your practice scales.
            </p>
          </div>
          <Link
            href="/onboarding?plan=visiting_doctor"
            className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#07332f]"
          >
            Activate ₹0 Workspace <ArrowRight className="size-4" />
          </Link>
        </div>
      </main>
      <FooterSection />
    </div>
  );
}
