"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Activity,
  ArrowRight,
  CalendarCheck,
  ChevronDown,
  CreditCard,
  Database,
  LineChart,
  Lock,
  MessageCircle,
  Mic,
  Server,
  ShieldCheck,
  Star,
  Stethoscope,
  Syringe,
  TrendingUp,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import { MedicalIcon } from "@/components/icons/medical";
import { CLINIC_FAQS, CLINIC_PILLARS, PATIENT_JOURNEY_STEPS } from "@/lib/clinic-pillars-data";
import { PatientJourneySimulator } from "@/components/pricing/patient-journey-simulator";
import { PatientExperienceSandbox } from "@/components/sandbox/patient-experience-sandbox";

const SERIF = "font-[family-name:var(--font-editorial)]";

export function ClinicEditorialHero() {
  return (
    <section className="relative overflow-hidden bg-[#071426] text-white">
      <div className="max-w-7xl mx-auto px-6 pt-8 pb-8 lg:pt-11 lg:pb-10">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 relative z-10">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-xs font-semibold text-slate-200 mb-4">
              <Stethoscope className="h-3.5 w-3.5 text-[#FB923C]" />
              Synthycon for Clinics &amp; Hospitals
            </span>
            <h1
              className={`${SERIF} text-4xl sm:text-5xl lg:text-[3.3rem] font-bold text-white leading-[1.06] tracking-tight mb-4`}
            >
              More time for patients.{" "}
              <span className="italic text-[#FB923C]">Less time</span> on the phone.
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg mb-6">
              An AI-powered clinic platform that handles appointments, patient communication,
              follow-ups and clinic operations across Voice, WhatsApp and more, with zero
              per-doctor fees.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <a
                href="#pricing"
                className="inline-flex items-center gap-2 px-6 h-11 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold shadow-lg shadow-[#F97316]/25 transition-all"
              >
                Explore Clinic Plans
                <ArrowRight className="w-4 h-4" />
              </a>
              <Link
                href="/login?mode=signup&plan=pro_growth"
                className="inline-flex items-center justify-center px-6 h-11 rounded-xl border border-white/25 bg-white/5 hover:bg-white/10 text-sm font-semibold text-white transition-colors"
              >
                Start Free Trial
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6 relative">
            <PatientExperienceSandbox surface="clinic" />
          </div>
        </div>

        {/* Bottom hero 4-item bar */}
        <div className="mt-8 pt-5 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-semibold text-slate-200">
          <div className="flex items-center gap-2.5">
            <CalendarCheck className="w-4 h-4 text-[#FB923C]" />
            Smart OPD Booking
          </div>
          <div className="flex items-center gap-2.5">
            <MessageCircle className="w-4 h-4 text-[#4ADE80]" />
            Patient Engagement
          </div>
          <div className="flex items-center gap-2.5">
            <Users className="w-4 h-4 text-[#60A5FA]" />
            Unlimited Doctors Included
          </div>
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-4 h-4 text-[#FB923C]" />
            Practice &amp; Review Growth
          </div>
        </div>
      </div>
    </section>
  );
}

const CLINIC_SIX_PILLARS = [
  {
    id: "voice",
    icon: Mic,
    color: "text-[#F97316] bg-[#F97316]/10",
    title: "Maya on Myna Voice Engine",
    desc: "Answers calls in English, Hindi & Bengali, books verified slots, and triggers automatic callbacks when the line is busy.",
    example:
      "A patient calls at 10:15 PM in Hindi asking for Dr. Sen's fee and tomorrow's 11 AM slot. Maya checks Dr. Sen's live calendar, skips leave days, confirms the slot on the call, and sends a WhatsApp confirmation.",
  },
  {
    id: "whatsapp",
    icon: MessageCircle,
    color: "text-[#16A34A] bg-[#16A34A]/10",
    title: "WhatsApp Confirmations & 0% Markup",
    desc: "Booking cards, 24h/2h reminders, lab prep checklists, and 1-tap rescheduling, paid at Meta's published rate with zero markup.",
    example:
      "Right after a call or web booking, the patient receives an official Meta WhatsApp confirmation with Doctor Name, Fee, Chamber, and a 1-tap Express Booking link.",
  },
  {
    id: "followups",
    icon: Syringe,
    color: "text-[#087fb9] bg-[#087fb9]/10",
    title: "Follow-Ups & Pediatric Immunization",
    desc: "1-click doctor revisit scheduling, unified pediatric vaccine schedule tracking, dose alerts, and QR verification.",
    example:
      "Dr. Mehta marks a 1-month revisit or child vaccine dose due in the patient profile. Synthycon checks sitting days, skips leaves, and contacts the family before the due date.",
  },
  {
    id: "growth",
    icon: Star,
    color: "text-[#EA580C] bg-[#EA580C]/10",
    title: "Reviews, Local Visibility & AI Radar",
    desc: "Day-after check-in calls, equal Google review invites (zero gating), private front-desk alerts, and weekly AI visibility tracking.",
    example:
      "The morning after OPD, Maya asks how the visit went. Every patient receives the same Google review link with zero gating, while any complaint triggers an immediate private desk callback.",
  },
  {
    id: "payments",
    icon: CreditCard,
    color: "text-[#0B1F3A] bg-[#0B1F3A]/10",
    title: "Deposits & 18% GST Invoices",
    desc: "Razorpay & Cashfree UPI links, counter payment options, and automated 18% GST billing.",
    example:
      "For high-demand slots, Synthycon sends a Razorpay/Cashfree deposit link on WhatsApp, reconciles settlement automatically, and generates a compliant GST invoice.",
  },
  {
    id: "operations",
    icon: UserCheck,
    color: "text-[#16A34A] bg-[#16A34A]/10",
    title: "Consultation MOM, OPD Queue & Care Pass",
    desc: "2–15 min doctor–patient voice MOM + verbatim transcripts in Indian languages, live OPD queue, and no-install Care Pass.",
    example:
      "During consultations, doctors record a crisp MOM + full transcript in regional languages with an On/Off patient portal toggle, while families access Rx PDFs and AI reminders inside Care Pass.",
  },
];

export function ClinicIntelligenceGrid() {
  const [selectedId, setSelectedId] = useState<string>("");
  const activeCard = CLINIC_SIX_PILLARS.find((c) => c.id === selectedId) ?? null;
  const activePillar = CLINIC_PILLARS.find((p) => p.id === selectedId) ?? null;

  return (
    <section className="bg-[#FAF7F2] border-b border-[#E8E1D5] py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-6">
        <div className="grid lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-4">
            <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold text-[#0B1F3A] leading-tight`}>
              A Complete Clinic Intelligence Platform.
            </h2>
            <div className="w-12 h-1 bg-[#F97316] rounded-full mt-4 mb-4" />
            <p className="text-sm text-slate-600 leading-relaxed">
              Click any capability card to expand its full feature breakdown, practical clinic
              example, and measurable value.
            </p>
          </div>

          <div className="lg:col-span-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CLINIC_SIX_PILLARS.map((item) => {
              const Icon = item.icon;
              const isSelected = selectedId === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(isSelected ? "" : item.id)}
                  className={`text-left rounded-2xl p-5 transition-all flex flex-col justify-between ${
                    isSelected
                      ? "bg-white border-2 border-[#F97316] shadow-md"
                      : "bg-white border border-[#E8E1D5] hover:border-[#0B1F3A]/35 hover:shadow-sm"
                  }`}
                >
                  <div>
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${item.color}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-bold text-[#0B1F3A] mb-1.5">{item.title}</h3>
                    <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-[#F97316]">
                    <span>{isSelected ? "Expanded below" : "Click to expand"}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${isSelected ? "rotate-180" : ""}`}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Expanded Detail Drawer with Practical Example & All Pillar Features */}
        {activeCard && activePillar && (
          <div className="mt-8 rounded-3xl bg-white border border-[#DCD2C2] shadow-lg p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#E8E1D5]">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F97316]">
                  <MedicalIcon name="health-dashboard" size={14} /> {activePillar.label}
                </span>
                <h3 className={`${SERIF} text-2xl font-bold text-[#0B1F3A] mt-1`}>
                  {activePillar.headline}
                </h3>
                <p className="text-sm text-slate-600 mt-1">{activePillar.subheadline}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedId("")}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E8E1D5] px-3 py-1.5 text-xs font-semibold text-slate-600 hover:text-[#0B1F3A]"
              >
                <X className="w-3.5 h-3.5" /> Close
              </button>
            </div>

            {/* Practical Clinic Example */}
            <div className="my-5 rounded-2xl bg-[#FAF7F2] border border-[#E8E1D5] p-4 sm:p-5">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#16A34A] mb-1">
                Practical Clinic Example
              </div>
              <p className="text-sm text-[#0B1F3A] leading-relaxed">{activeCard.example}</p>
            </div>

            {/* Detailed Features Grid (What / Why / How / Output) */}
            <div className="grid md:grid-cols-2 gap-4">
              {activePillar.features.map((feat) => (
                <div
                  key={feat.id}
                  className="rounded-2xl border border-[#E8E1D5] bg-[#FFFDF9] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-[#0B1F3A]">{feat.name}</h4>
                    {feat.badge && (
                      <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold shrink-0">
                        {feat.badge}
                      </span>
                    )}
                  </div>
                  <div className="space-y-1 text-xs text-slate-600">
                    <p><strong className="text-[#0B1F3A]">What:</strong> {feat.what}</p>
                    <p><strong className="text-[#0B1F3A]">Why:</strong> {feat.why}</p>
                    <p><strong className="text-[#0B1F3A]">How:</strong> {feat.how}</p>
                    <p className="text-[#15803D] font-semibold">
                      <strong>Result:</strong> {feat.output}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export function ClinicDashboardPreview() {
  return (
    <section className="bg-[#F5EFE6]/80 border-b border-[#E8E1D5] py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-4">
          <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold text-[#0B1F3A] leading-tight`}>
            Run a Smarter Clinic.
          </h2>
          <div className="w-12 h-1 bg-[#F97316] rounded-full mt-4 mb-4" />
          <p className="text-sm text-slate-600 leading-relaxed mb-6">
            Real-time executive analytics on bookings, missed-call recovery, follow-up revenue
            forecasting and live OPD queues.
          </p>
          <Link
            href="/login?mode=signup"
            className="inline-flex items-center gap-2 px-5 h-11 rounded-xl border border-[#D8CFC0] bg-white hover:border-[#0B1F3A]/40 text-sm font-semibold text-[#0B1F3A] transition-colors"
          >
            See Dashboard
            <ArrowRight className="w-4 h-4 text-[#F97316]" />
          </Link>
        </div>

        <div className="lg:col-span-8">
          <div className="rounded-2xl border border-[#DCD2C2] bg-white shadow-xl overflow-hidden">
            {/* Mock Browser Header */}
            <div className="bg-[#0B1F3A] text-white px-5 py-3 flex items-center justify-between text-xs">
              <div className="font-bold tracking-wide flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#4ADE80]" />
                <span>Synthycon Clinic Performance</span>
                <span className="rounded bg-white/15 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                  Illustrative sample data
                </span>
              </div>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span className="px-2 py-0.5 rounded bg-white/10">30 Days</span>
                <span className="px-2 py-0.5 rounded bg-[#F97316] text-white font-semibold">90 Days</span>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {/* 4 KPI tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] p-3">
                  <div className="text-[11px] text-slate-500">Appointments</div>
                  <div className="text-xl font-extrabold text-[#0B1F3A] mt-0.5">1,248</div>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] p-3">
                  <div className="text-[11px] text-slate-500">Patients</div>
                  <div className="text-xl font-extrabold text-[#0B1F3A] mt-0.5">892</div>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] p-3">
                  <div className="text-[11px] text-slate-500">Follow-ups</div>
                  <div className="text-xl font-extrabold text-[#16A34A] mt-0.5">316</div>
                </div>
                <div className="rounded-xl bg-[#FAF7F2] border border-[#E8E1D5] p-3">
                  <div className="text-[11px] text-slate-500">Payments</div>
                  <div className="text-xl font-extrabold text-[#F97316] mt-0.5">₹6,84,500</div>
                </div>
              </div>

              {/* Lower 2 panels */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#E8E1D5] p-4">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0B1F3A] mb-3">
                    <span>Today&apos;s OPD Queue</span>
                    <LineChart className="w-4 h-4 text-[#16A34A]" />
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="font-medium text-slate-800">Amit Roy · 10:00 AM</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-[10px] font-bold">
                        In Consultation
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-slate-100">
                      <span className="font-medium text-slate-800">Priya Singh · 10:30 AM</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309] text-[10px] font-bold">
                        Waiting
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-1">
                      <span className="font-medium text-slate-800">Rakesh Das · 11:00 AM</span>
                      <span className="px-2 py-0.5 rounded-full bg-[#DBEAFE] text-[#1D4ED8] text-[10px] font-bold">
                        Confirmed
                      </span>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E8E1D5] p-4">
                  <div className="text-xs font-bold text-[#0B1F3A] mb-3">Doctor Calendar</div>
                  <div className="space-y-2 text-xs text-slate-600">
                    <div className="rounded-lg bg-[#FAF7F2] px-3 py-2 flex justify-between">
                      <span className="font-semibold text-[#0B1F3A]">10:00 AM</span>
                      <span>OPD Consultation · 30 min</span>
                    </div>
                    <div className="rounded-lg bg-[#FAF7F2] px-3 py-2 flex justify-between">
                      <span className="font-semibold text-[#0B1F3A]">10:30 AM</span>
                      <span>1-Month Follow-up · 15 min</span>
                    </div>
                    <div className="rounded-lg bg-[#FAF7F2] px-3 py-2 flex justify-between">
                      <span className="font-semibold text-[#0B1F3A]">11:00 AM</span>
                      <span>Vaccination Slot · 15 min</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function JourneyVisual({ step }: { step: string }) {
  if (step === "01") {
    return (
      <div className="h-24 w-full rounded-xl bg-gradient-to-br from-[#DCFCE7] via-[#ECFDF5] to-[#E0F2FE] border border-[#BBF7D0] p-2.5 flex flex-col justify-between mb-3">
        <div className="flex items-center justify-between text-[10px] font-bold text-[#15803D]">
          <span className="inline-flex items-center gap-1">
            <MessageCircle className="w-3 h-3" /> WhatsApp / Call
          </span>
          <span className="px-1.5 py-0.5 rounded bg-white/80 text-[9px]">24/7</span>
        </div>
        <div className="bg-white rounded-lg px-2.5 py-1.5 shadow-sm text-[10px] text-slate-700 font-medium">
          &ldquo;Need an appointment with Dr. Sen tomorrow.&rdquo;
        </div>
      </div>
    );
  }
  if (step === "02") {
    return (
      <div className="relative h-24 w-full rounded-xl overflow-hidden border border-[#E8E1D5] mb-3">
        <Image
          src="/images/home-v2/journey-book.jpg"
          alt="Book Appointment Online"
          fill
          sizes="(max-width: 768px) 100vw, 280px"
          className="object-cover object-center"
        />
      </div>
    );
  }
  if (step === "03") {
    return (
      <div className="relative h-24 w-full rounded-xl overflow-hidden border border-[#E8E1D5] mb-3">
        <Image
          src="/images/home-v2/journey-visit.jpg"
          alt="Clinic Visit Consultation"
          fill
          sizes="(max-width: 768px) 100vw, 280px"
          className="object-cover object-center"
        />
      </div>
    );
  }
  if (step === "04") {
    return (
      <div className="h-24 w-full rounded-xl bg-gradient-to-br from-[#FEF3C7] via-[#FFFBEB] to-[#ECFDF5] border border-[#FDE68A] p-2.5 flex flex-col justify-between mb-3">
        <div className="flex items-center justify-between text-[10px] font-bold text-[#B45309]">
          <span>Patient Feedback</span>
          <span>Google ★</span>
        </div>
        <div className="bg-white rounded-lg px-2.5 py-1.5 shadow-sm flex items-center justify-between">
          <span className="text-[#F59E0B] text-xs tracking-wider">★★★★★</span>
          <span className="text-[10px] font-bold text-[#15803D]">5.0</span>
        </div>
      </div>
    );
  }
  return (
    <div className="h-24 w-full rounded-xl bg-gradient-to-br from-[#ECFDF5] via-[#E0F2FE] to-[#FAF7F2] border border-[#A7F3D0] p-2.5 flex flex-col justify-between mb-3">
      <div className="flex items-center justify-between text-[10px] font-bold text-[#065F46]">
        <span className="inline-flex items-center gap-1">
          <Syringe className="w-3 h-3" /> Follow-Up Due
        </span>
        <span className="px-1.5 py-0.5 rounded bg-[#16A34A] text-white text-[9px]">Auto</span>
      </div>
      <div className="bg-white rounded-lg px-2.5 py-1.5 shadow-sm text-[10px] text-slate-700 font-medium">
        1-Month Revisit · Express Link Sent
      </div>
    </div>
  );
}

export function ClinicPatientJourneySection() {
  return (
    <section className="bg-[#FAF7F2] border-b border-[#E8E1D5] py-16">
      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-3">
          <h2 className={`${SERIF} text-2xl sm:text-3xl font-bold text-[#0B1F3A] leading-tight`}>
            The Patient Journey Made Simple.
          </h2>
          <div className="w-10 h-1 bg-[#F97316] rounded-full mt-4" />
        </div>

        <div className="lg:col-span-9 grid sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {PATIENT_JOURNEY_STEPS.map((item) => (
            <div key={item.step} className="rounded-2xl bg-white border border-[#E8E1D5] p-3.5 shadow-sm flex flex-col">
              <JourneyVisual step={item.step} />
              <div className="text-[11px] font-extrabold text-[#F97316] mb-1">
                {item.step}. {item.title}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-6 mt-10">
        <PatientJourneySimulator variant="warm" />
      </div>
    </section>
  );
}

const CLINIC_PLANS = [
  {
    id: "starter",
    name: "Clinic Core",
    price: "₹999",
    desc: "Unlimited doctors, Quick Actions Live Queue, Digital Rx, Vaccines, Care Pass & 0% WABA.",
    cta: "Start Clinic Core",
    href: "/login?mode=signup&plan=starter",
    popular: false,
  },
  {
    id: "voice_starter",
    name: "Voice Starter",
    price: "₹2,999",
    desc: "150 Voice AI mins/mo + Day-Before Follow-Ups, 8 AM Brief & Capped Copilot/Scribe.",
    cta: "Start Voice Starter",
    href: "/login?mode=signup&plan=voice_starter",
    popular: false,
  },
  {
    id: "pro_growth",
    name: "Pro Growth Suite",
    price: "₹4,999",
    desc: "300 Voice AI mins + Full 13-Lang Scribe, Admin & Growth Agents, Reviews & Broadcasts.",
    cta: "Start Free Trial",
    href: "/login?mode=signup&plan=pro_growth",
    popular: true,
  },
  {
    id: "hospital",
    name: "Hospital & Multi-Branch",
    price: "₹14,999",
    desc: "1,000 Voice AI mins + 25 branches, 50+ synced doctor rosters & executive rollups.",
    cta: "Start Free Trial",
    href: "/login?mode=signup&plan=hospital",
    popular: false,
  },
];

export function ClinicCarePassShowcase() {
  const [expanded, setExpanded] = useState(false);
  const highlights = [
    {
      title: "3D Companion & Personalized AI Call Scheduler",
      desc: "Animated Care Companion guides patients to set morning wake-up, workout, or medication voice calls, complete with a 2-call reminder & confirmation loop.",
      benefit: "Daily patient engagement",
    },
    {
      title: "Consultation MOM Summary + Portal Visibility Toggle",
      desc: "Doctors record 2–15 min visits into crisp regional-language MOM summaries + full transcripts, choosing per encounter when to share with the patient portal.",
      benefit: "Clear post-visit recall",
    },
    {
      title: "Closed-Loop Pediatric & Adult Immunization Tracker",
      desc: "Clean doctor-to-patient dose calendar, upcoming vaccine alerts, 1-click next-visit booking, and QR-verifiable vaccine certificates.",
      benefit: "Higher booster adherence",
    },
    {
      title: "AI Handwritten Rx Scanner & Offline Alarms",
      desc: "Structured digital prescriptions and offline .ics medicine alarms that keep working on patients' phones without internet.",
      benefit: "Higher treatment adherence",
    },
    {
      title: "Milestone Family & Referral Share Pass",
      desc: "Patients earn weekly Care Pass share invites by completing morning wellness streaks or clinic referrals.",
      benefit: "Organic word-of-mouth growth",
    },
    {
      title: "Environmental Alerts & Instant 108 Desk Routing",
      desc: "Live PIN-code AQI tips plus non-diagnostic emergency notices instructing patients to dial 108 and reach clinic staff immediately.",
      benefit: "Safe daily patient utility",
    },
  ];

  return (
    <section className="bg-[#071426] text-white py-16 lg:py-20 border-y border-white/10">
      <div className="max-w-7xl mx-auto px-6 space-y-10">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#18bfc5]/40 bg-[#18bfc5]/10 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#18bfc5]">
              <MedicalIcon name="care-team" size={14} />
              Complimentary Premium Patient Service
            </span>
            <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold text-white leading-tight`}>
              Gift Every Patient a{" "}
              <span className="text-[#FB923C] italic">₹2,988/Year Care Pass</span>, Free for 12 Months.
            </h2>
            <p className="text-sm text-slate-300 leading-relaxed max-w-xl">
              Position your clinic above every competitor. Instead of sending patients home with a
              paper slip, gift them an exclusive, clinic-invited{" "}
              <strong className="text-white">₹2,988/year digital Care Pass</strong> at zero cost to
              them: syncing prescriptions, lab reports, doctor remarks, daily habits, and bookings
              directly with your CRM.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/patient?demo=1"
                className="inline-flex items-center gap-2 px-5 h-11 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-xs font-extrabold shadow-lg shadow-[#F97316]/25 transition"
              >
                Preview Interactive Care Pass
                <ArrowRight className="w-4 h-4" />
              </Link>
              <a
                href="#pricing"
                className="inline-flex items-center gap-2 px-5 h-11 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-white text-xs font-bold transition"
              >
                Included on Selected Plans
              </a>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 h-11 rounded-xl border border-[#18bfc5]/40 bg-[#18bfc5]/10 hover:bg-[#18bfc5]/20 text-[#18bfc5] text-xs font-extrabold transition"
              >
                {expanded ? "Hide Details" : "Know More"}
                <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="rounded-3xl bg-gradient-to-br from-[#0B2A4A] to-[#0E3A5D] border border-[#18bfc5]/30 p-6 shadow-2xl space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <div className="text-[10px] font-extrabold uppercase tracking-widest text-[#18bfc5]">
                    Synthycon Care Pass · Clinic VIP Privilege
                  </div>
                  <div className="text-lg font-black text-white mt-0.5">
                    12-Month Complimentary Patient Membership
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs text-slate-400 line-through">₹2,988 / yr</div>
                  <div className="text-base font-black text-[#4ADE80]">₹0 · 12 Months</div>
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                <div className="rounded-xl bg-white/10 border border-white/10 p-3">
                  <div className="font-extrabold text-[#4ADE80]">For Patients</div>
                  <p className="text-[11px] text-slate-200 mt-1">
                    Daily Care Ring, Health Coins, Family Hub, Rx Scanner &amp; Instant Doctor Remarks.
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/10 p-3">
                  <div className="font-extrabold text-[#18bfc5]">For Doctors</div>
                  <p className="text-[11px] text-slate-200 mt-1">
                    Organized Follow-Up Reports queue in CRM with 1-click remark &amp; push message.
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 border border-white/10 p-3">
                  <div className="font-extrabold text-[#FB923C]">For Clinics</div>
                  <p className="text-[11px] text-slate-200 mt-1">
                    Higher repeat visits, milestone referrals, zero-cost camp alerts, and compliant in-app clinic broadcasts.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {expanded && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            {highlights.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl bg-white/[0.04] border border-white/10 p-5 flex flex-col justify-between space-y-3 hover:border-[#18bfc5]/40 transition"
              >
                <div className="space-y-1.5">
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#18bfc5]/15 text-[#18bfc5] text-[10px] font-extrabold uppercase tracking-wider">
                    {item.benefit}
                  </span>
                  <h3 className="text-sm font-bold text-white">{item.title}</h3>
                  <p className="text-xs text-slate-300 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

export function ClinicEditorialPricing() {
  return (
    <section id="pricing" className="bg-[#FAF7F2] border-b border-[#E8E1D5] py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-3">
          <h2 className={`${SERIF} text-3xl font-bold text-[#0B1F3A] leading-tight`}>
            Simple, Scalable Plans for Clinics.
          </h2>
          <div className="w-10 h-1 bg-[#F97316] rounded-full mt-4 mb-4" />
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Unlimited doctors included on every plan. Zero per-booking commissions.{" "}
            <strong className="text-[#065F46]">
              0% WhatsApp API markup: charges as per Meta (you pay directly to Meta).
            </strong>{" "}
            Selected plans include the{" "}
            <strong className="text-[#0B1F3A]">₹2,988/yr Synthycon Care Pass (Free for 12 Months)</strong>.
            All Synthycon prices + 18% GST.
          </p>
        </div>

        <div className="lg:col-span-9 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CLINIC_PLANS.map((plan) => (
            <div
              key={plan.id}
              className={`relative rounded-2xl bg-white p-5 flex flex-col justify-between transition-all ${
                plan.popular
                  ? "border-2 border-[#F97316] shadow-lg"
                  : "border border-[#E8E1D5] shadow-sm"
              }`}
            >
              {plan.popular && (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-[#16A34A] text-white text-[10px] font-bold uppercase tracking-wider">
                  Most Popular
                </span>
              )}
              <div>
                <h3 className="text-sm font-bold text-[#0B1F3A]">{plan.name}</h3>
                <p className="text-xs text-slate-500 mt-1.5 min-h-[40px]">{plan.desc}</p>
                <div className="mt-4 mb-5">
                  <span className="text-2xl font-extrabold text-[#0B1F3A]">{plan.price}</span>
                  <span className="text-xs text-slate-500"> / month</span>
                  <div className="text-[11px] text-slate-400">+ 18% GST</div>
                </div>
              </div>
              <Link
                href={plan.href}
                className={`w-full inline-flex items-center justify-center h-10 rounded-xl text-xs font-bold transition-colors ${
                  plan.popular
                    ? "bg-[#F97316] hover:bg-[#EA580C] text-white"
                    : "border border-[#D8CFC0] bg-[#FAF7F2] hover:border-[#0B1F3A]/40 text-[#0B1F3A]"
                }`}
              >
                {plan.cta}
              </Link>
            </div>
          ))}
        </div>
      </div>
      <div className="max-w-7xl mx-auto px-6 mt-10">
        <PatientJourneySimulator variant="warm" />
      </div>
    </section>
  );
}

export function ClinicTrustAndFaqSection() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <>
      <section className="bg-[#ECFDF5]/60 border-b border-[#D1FAE5] py-8">
        <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-[#065F46]">
            <ShieldCheck className="w-5 h-5" />
            <span className={`${SERIF} text-lg font-bold`}>Enterprise-Grade Privacy &amp; Control</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2 text-xs font-semibold text-[#065F46]">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" /> Secure by Design (E2E)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5" /> TRAI DND &amp; DPDP Compliant
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Role-Based Access
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5" /> Exotel · Plivo · Meta · Gemini · Sarvam
            </span>
          </div>
        </div>
      </section>

      <section className="bg-[#FAF7F2] py-16">
        <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-4">
            <h2 className={`${SERIF} text-3xl font-bold text-[#0B1F3A] leading-tight`}>
              Frequently Asked Questions.
            </h2>
            <div className="w-10 h-1 bg-[#F97316] rounded-full mt-4 mb-5" />
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <Link
                href="/solutions/ai-voice-receptionist"
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E8E1D5] text-[#0B1F3A] hover:border-[#F97316]"
              >
                AI Voice Receptionist →
              </Link>
              <Link
                href="/solutions/whatsapp-clinic-booking"
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E8E1D5] text-[#0B1F3A] hover:border-[#F97316]"
              >
                WhatsApp Booking →
              </Link>
              <Link
                href="/solutions/vaccination-followup-automation"
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E8E1D5] text-[#0B1F3A] hover:border-[#F97316]"
              >
                Follow-Up Automation →
              </Link>
            </div>
          </div>

          <div className="lg:col-span-8 grid sm:grid-cols-2 gap-3">
            {CLINIC_FAQS.map((faq, idx) => {
              const isOpen = openIdx === idx;
              return (
                <div
                  key={faq.question}
                  className="rounded-xl bg-white border border-[#E8E1D5] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    className="w-full px-4 py-3.5 text-left flex items-center justify-between gap-2 text-xs font-bold text-[#0B1F3A]"
                  >
                    <span>{faq.question}</span>
                    <ChevronDown
                      className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3.5 text-xs text-slate-600 leading-relaxed border-t border-slate-100 pt-2.5">
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-[#071426] text-white py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 w-[420px] h-56 rounded-full bg-gradient-to-tr from-[#16A34A]/40 via-[#F97316]/25 to-transparent blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-16 w-[420px] h-56 rounded-full bg-gradient-to-tl from-[#F97316]/40 via-[#087fb9]/30 to-transparent blur-3xl"
        />
        <div className="relative z-10 max-w-4xl mx-auto px-6 text-center">
          <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold mb-3`}>
            Ready to Transform Your Clinic?
          </h2>
          <p className="text-sm sm:text-base text-slate-300 mb-8">
            Automate communication, simplify operations and deliver a better patient experience
            with Synthycon.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              href="/book-a-demo"
              className="inline-flex items-center gap-2 px-6 h-12 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold shadow-lg shadow-[#F97316]/25 transition-all"
            >
              Book a Demo
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/login?mode=signup&plan=pro_growth"
              className="inline-flex items-center justify-center px-6 h-12 rounded-xl border border-white/25 bg-white/5 hover:bg-white/10 text-white text-sm font-semibold transition-colors"
            >
              Start Free Trial
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
