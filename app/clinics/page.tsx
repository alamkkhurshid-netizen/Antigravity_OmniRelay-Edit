import Link from "next/link";
import {
  CalendarCheck,
  CheckCircle2,
  FileText,
  IndianRupee,
  PhoneCall,
  QrCode,
  ShieldCheck,
  Stethoscope,
  Users,
} from "lucide-react";
import { Navigation, FooterSection } from "@/components/landing";
import { ClinicPricingSection } from "@/components/landing/clinic-pricing-section";

export const metadata = {
  title: "Synthycon for Clinics & Hospitals — Synthycon Voice & Synthycon Flow",
  description:
    "Agentic AI support for Indian clinics and hospitals powered by Synthycon Voice and Synthycon Flow — OPD scheduling, patient care follow-ups, digital prescriptions, Google review growth, and GST billing.",
  alternates: {
    canonical: "/clinics",
  },
  openGraph: {
    title: "Synthycon for Clinics & Hospitals — AI Voice & WhatsApp OPD Automation",
    description:
      "24/7 multilingual AI voice receptionist, OPD booking, follow-up & vaccination reminders, and WhatsApp patient flow for Indian clinics.",
    url: "/clinics",
    type: "website",
  },
};

const CLINIC_MODULES = [
  {
    icon: PhoneCall,
    title: "Synthycon Voice (Agentic AI Voice)",
    desc: "Autonomous voice agents answer patient calls 24/7 in natural Hindi, English, and regional languages—resolving queries and booking directly into doctor slots.",
  },
  {
    icon: CalendarCheck,
    title: "Synthycon Flow (WhatsApp & OPD Queue)",
    desc: "Patients book, reschedule, and receive 24h/2h WhatsApp reminders automatically. Doctors get daily shift rosters dispatched without manual follow-up.",
  },
  {
    icon: QrCode,
    title: "Autonomous Google Review & Growth Engine",
    desc: "2 hours after every completed visit, AI agents trigger a polite WhatsApp & email review invite, paired with clinic-desk QR posters to climb Google Maps Top 3.",
  },
  {
    icon: FileText,
    title: "Digital Prescriptions & Patient Vault",
    desc: "Doctors issue clean digital prescriptions and care plans; patients access visit history, lab uploads, and follow-ups in a secure portal.",
  },
  {
    icon: Users,
    title: "Unlimited Doctors & Multi-Chamber",
    desc: "Add multiple doctors, departments, and clinic chambers under one flat monthly plan—zero per-doctor fee penalties.",
  },
  {
    icon: IndianRupee,
    title: "Cashfree & 18% GST-Ready Billing",
    desc: "Accept UPI/Card booking deposits, manage prepaid message/voice wallets, and generate GST-compliant receipts automatically.",
  },
];

const COMPARISON_ROWS = [
  { feature: "Flat Pricing (Unlimited Doctors)", omnirelay: "₹399 – ₹3,499/mo", practo: "₹1,499 – ₹5,000+/mo + commissions", whatsappOnly: "₹1,500 – ₹2,799/mo" },
  { feature: "24/7 Agentic AI Voice Support", omnirelay: "Included (250–1,500 mins)", practo: "Not included", whatsappOnly: "Not included" },
  { feature: "Agentic WhatsApp Booking + OPD Queue", omnirelay: "Included", practo: "Limited", whatsappOnly: "Manual / No OPD Queue" },
  { feature: "Post-Visit Google Review & QR Engine", omnirelay: "Included (Pro Growth+)", practo: "Not included", whatsappOnly: "Not included" },
  { feature: "Patient Data Ownership", omnirelay: "100% Yours (Zero marketplace poaching)", practo: "Shared marketplace", whatsappOnly: "Yours" },
];

export default function ClinicsPage() {
  return (
    <main className="min-h-screen bg-white text-slate-900 font-sans">
      <Navigation />

      {/* Hero */}
      <section className="pt-28 pb-16 px-6 bg-gradient-to-b from-slate-50 to-white">
        <div className="max-w-6xl mx-auto text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-xs font-semibold text-teal-800">
            <Stethoscope className="h-3.5 w-3.5" />
            Built for Indian Clinics, Polyclinics &amp; Hospitals
          </span>
          <h1 className="mt-5 text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.1]">
            Agentic AI Support That Powers{" "}
            <span className="bg-gradient-to-r from-[#087fb9] to-[#18bfc5] bg-clip-text text-transparent">
              Every Patient Touchpoint &amp; 5★ Google Growth
            </span>
          </h1>
          <p className="mt-5 max-w-2xl mx-auto text-lg text-slate-600">
            Empower your doctors and care staff with <strong>Synthycon Voice</strong> (24/7 Agentic Voice),{" "}
            <strong>Synthycon Flow</strong> (WhatsApp Scheduling &amp; Reviews), and{" "}
            <strong>Digital Prescriptions</strong>—with zero per-doctor fees.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <a
              href="#pricing"
              className="inline-flex items-center justify-center rounded-xl bg-gradient-to-r from-[#087fb9] to-[#18bfc5] px-6 py-3.5 text-sm font-semibold text-white shadow-md hover:opacity-95 transition"
            >
              See Clinic Plans (From ₹399/mo)
            </a>
            <Link
              href="/login?mode=signup&plan=pro_growth"
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white px-6 py-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition"
            >
              Start Free Trial
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs font-medium text-slate-500">
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal-600" /> Unlimited Doctors Included</span>
            <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-teal-600" /> Zero Booking Commissions</span>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-teal-600" /> 18% GST Invoicing &amp; Cashfree</span>
          </div>
        </div>
      </section>

      {/* 6 Core Clinic Modules */}
      <section className="py-16 px-6">
        <div className="max-w-6xl mx-auto">
          <div className="text-center max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold text-slate-900">Agentic AI Support Built for Modern Care Teams</h2>
            <p className="mt-2 text-slate-600">
              Autonomous AI agents handle routine calls, scheduling, follow-ups, and review requests so your staff can focus on patients.
            </p>
          </div>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {CLINIC_MODULES.map((mod) => {
              const Icon = mod.icon;
              return (
                <div key={mod.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm hover:border-[#087fb9]/40 transition">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-[#087fb9]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900">{mod.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{mod.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Market Comparison */}
      <section className="py-16 px-6 bg-white border-t border-slate-100">
        <div className="max-w-5xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-bold text-center text-slate-900">
            Why Clinics Switch to Us
          </h2>
          <div className="mt-8 overflow-x-auto rounded-2xl border border-slate-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-3.5 px-4">Capability</th>
                  <th className="py-3.5 px-4 text-[#087fb9] font-bold">Synthycon</th>
                  <th className="py-3.5 px-4">Traditional Directories (e.g., Practo)</th>
                  <th className="py-3.5 px-4">Basic WhatsApp Tools</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td className="py-3.5 px-4 font-medium text-slate-900">{row.feature}</td>
                    <td className="py-3.5 px-4 font-semibold text-teal-700">{row.omnirelay}</td>
                    <td className="py-3.5 px-4 text-slate-500">{row.practo}</td>
                    <td className="py-3.5 px-4 text-slate-500">{row.whatsappOnly}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* High-to-Low Anchored Pricing */}
      <ClinicPricingSection />

      <FooterSection />
    </main>
  );
}
