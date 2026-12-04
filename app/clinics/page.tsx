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
  title: "Clinic & Hospital Automation Software (WhatsApp + AI Voice + Google Reviews) | OmniRelay",
  description:
    "24/7 AI Voice Receptionist, WhatsApp OPD booking & walk-in queues, digital prescriptions, Google Maps review growth, and GST billing for Indian clinics and hospitals.",
};

const CLINIC_MODULES = [
  {
    icon: PhoneCall,
    title: "24/7 AI Voice Receptionist",
    desc: "Answers missed & after-hours clinic calls in natural Hindi, English, and regional languages—books directly into doctor slots with 1-minute pulse metering.",
  },
  {
    icon: CalendarCheck,
    title: "WhatsApp OPD Booking & Queue",
    desc: "Patients book, reschedule, and get 24h/2h WhatsApp reminders without downloading any app. Doctors receive automated daily shift rosters.",
  },
  {
    icon: QrCode,
    title: "Google Maps & Review Growth",
    desc: "2 hours after every completed visit, patients get a polite WhatsApp & email review link, plus printable reception QR standees to climb Google Maps Top 3.",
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
  { feature: "24/7 AI Voice Call Receptionist", omnirelay: "Included (250–1,500 mins)", practo: "Not included", whatsappOnly: "Not included" },
  { feature: "WhatsApp Booking + OPD Queue", omnirelay: "Included", practo: "Limited", whatsappOnly: "Manual / No OPD Queue" },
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
            Turn Missed Calls &amp; Walk-Ins Into{" "}
            <span className="bg-gradient-to-r from-[#087fb9] to-[#18bfc5] bg-clip-text text-transparent">
              Confirmed OPD Bookings &amp; 5★ Google Reviews
            </span>
          </h1>
          <p className="mt-5 max-w-2xl mx-auto text-lg text-slate-600">
            One unified Clinic OS combining <strong>AI Voice Reception</strong>, <strong>WhatsApp OPD Scheduling</strong>,{" "}
            <strong>Digital Prescriptions</strong>, and <strong>Automated Google Review Growth</strong>—with zero per-doctor fees.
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
            <h2 className="text-3xl font-bold text-slate-900">Everything Your Reception Desk Needs in One Place</h2>
            <p className="mt-2 text-slate-600">
              Replace disconnected WhatsApp tools, missed phone calls, and manual review chasing.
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
                  <th className="py-3.5 px-4 text-[#087fb9] font-bold">Our Clinic OS</th>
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
