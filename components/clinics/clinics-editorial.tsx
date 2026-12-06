"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  CalendarCheck,
  Check,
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
} from "lucide-react";
import { CLINIC_FAQS, PATIENT_JOURNEY_STEPS } from "@/lib/clinic-pillars-data";

const SERIF = "font-[family-name:var(--font-editorial)]";

export function ClinicEditorialHero() {
  return (
    <section className="relative overflow-hidden bg-[#071426] text-white">
      {/* Full-bleed right-aligned clinic artwork with seamless left/bottom fade */}
      <div className="hidden lg:block absolute inset-y-0 right-0 w-[64%] pointer-events-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/images/home-v2/clinic-hero.jpg"
          alt="Synthycon for Clinics & Hospitals"
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#071426] via-[#071426]/65 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#071426] to-transparent" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 pt-14 pb-10 lg:pt-20 lg:pb-12">
        <div className="grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-xs font-semibold text-slate-200 mb-5">
              <Stethoscope className="h-3.5 w-3.5 text-[#FB923C]" />
              Synthycon for Clinics &amp; Hospitals
            </span>
            <h1
              className={`${SERIF} text-4xl sm:text-5xl lg:text-[3.65rem] font-bold text-white leading-[1.06] tracking-tight mb-5`}
            >
              More time for patients.{" "}
              <span className="italic text-[#FB923C]">Less time</span> on the phone.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl mb-8">
              An AI-powered clinic platform that handles appointments, patient communication,
              follow-ups and clinic operations — across Voice, WhatsApp and more, with zero
              per-doctor fees.
            </p>
            <div className="flex flex-wrap items-center gap-4">
              <a
                href="#pricing"
                className="inline-flex items-center gap-2 px-6 h-12 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold shadow-lg shadow-[#F97316]/25 transition-all"
              >
                Explore Clinic Plans
                <ArrowRight className="w-4 h-4" />
              </a>
              <Link
                href="/login?mode=signup&plan=pro_growth"
                className="inline-flex items-center justify-center px-6 h-12 rounded-xl border border-white/25 bg-white/5 hover:bg-white/10 text-sm font-semibold text-white transition-colors"
              >
                Start Free Trial
              </Link>
            </div>
          </div>

          {/* Mobile artwork */}
          <div className="lg:hidden relative rounded-2xl overflow-hidden border border-white/10">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/home-v2/clinic-hero.jpg"
              alt="Synthycon for Clinics"
              className="w-full h-60 object-cover object-center"
            />
          </div>

          {/* Far-right non-overlapping glass badges on desktop */}
          <div className="hidden lg:flex lg:col-span-6 flex-col items-end justify-between min-h-[360px] py-2">
            <div className="w-60 rounded-2xl bg-[#071426]/80 backdrop-blur-md border border-white/15 p-3.5 shadow-xl">
              <div className="flex items-center gap-2 text-[11px] font-bold text-[#4ADE80] mb-1">
                <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Booking
              </div>
              <p className="text-[11px] text-slate-200 leading-snug">
                Your appointment is confirmed for Tue, 10 Jun at 10:00 AM.
              </p>
            </div>

            <div className="w-60 rounded-2xl bg-[#071426]/80 backdrop-blur-md border border-white/15 p-3.5 shadow-xl">
              <div className="flex items-center justify-between text-[11px] font-bold text-[#FB923C] mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5" /> Voice AI (Maya)
                </span>
                <span className="font-mono text-slate-300">00:24</span>
              </div>
              <div className="flex items-center gap-1 h-4">
                {[38, 70, 95, 50, 82, 65, 92, 42, 74, 52, 84, 34].map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className="w-1 rounded-full bg-gradient-to-t from-[#F97316] to-[#FACC15]"
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom hero 4-item bar */}
        <div className="mt-12 pt-6 border-t border-white/10 grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs font-semibold text-slate-200">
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
    icon: Mic,
    color: "text-[#F97316] bg-[#F97316]/10",
    title: "Voice AI (Maya)",
    desc: "Your 24x7 multilingual receptionist for booking, clinic info and missed-call recovery.",
  },
  {
    icon: MessageCircle,
    color: "text-[#16A34A] bg-[#16A34A]/10",
    title: "WhatsApp & Email Flow",
    desc: "Automated appointments, reminders, reports and Express Booking links.",
  },
  {
    icon: Syringe,
    color: "text-[#087fb9] bg-[#087fb9]/10",
    title: "Follow-Ups & Vaccination",
    desc: "Care plans, 1-month revisit calls, vaccination schedules and adherence.",
  },
  {
    icon: Star,
    color: "text-[#EA580C] bg-[#EA580C]/10",
    title: "Local Growth & Reviews",
    desc: "Gated patient feedback, 5★ Google reviews and recall re-engagement campaigns.",
  },
  {
    icon: CreditCard,
    color: "text-[#0B1F3A] bg-[#0B1F3A]/10",
    title: "Payments & GST Billing",
    desc: "Razorpay & Cashfree deposits, online UPI links, 18% GST invoices and receipts.",
  },
  {
    icon: UserCheck,
    color: "text-[#16A34A] bg-[#16A34A]/10",
    title: "Clinic Operations & Patient Portal",
    desc: "OPD queue, doctor calendar, staff roles, self-service portal & self-improving AI.",
  },
];

export function ClinicIntelligenceGrid() {
  return (
    <section className="bg-[#FAF7F2] border-b border-[#E8E1D5] py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-4">
          <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold text-[#0B1F3A] leading-tight`}>
            A Complete Clinic Intelligence Platform.
          </h2>
          <div className="w-12 h-1 bg-[#F97316] rounded-full mt-4 mb-4" />
          <p className="text-sm text-slate-600 leading-relaxed">
            A unified AI platform for clinics to communicate, automate and manage the entire
            patient journey — with zero booking commissions.
          </p>
        </div>

        <div className="lg:col-span-8 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {CLINIC_SIX_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="bg-white rounded-2xl border border-[#E8E1D5] p-5 hover:border-[#0B1F3A]/25 hover:shadow-sm transition-all"
              >
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${item.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-[#0B1F3A] mb-1.5">{item.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            );
          })}
        </div>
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
                Synthycon Clinic Performance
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

        <div className="lg:col-span-9 grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {PATIENT_JOURNEY_STEPS.map((item) => (
            <div key={item.step} className="rounded-2xl bg-white border border-[#E8E1D5] p-4 shadow-sm">
              <div className="text-[11px] font-extrabold text-[#F97316] mb-1">
                {item.step}. {item.title}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

const CLINIC_PLANS = [
  {
    id: "crm_only",
    name: "Clinic CRM",
    price: "₹399",
    desc: "Core clinic management, WhatsApp booking & OPD calendar.",
    cta: "Get Started",
    href: "/login?mode=signup&plan=crm_only",
    popular: false,
  },
  {
    id: "voice_starter",
    name: "Voice Starter",
    price: "₹2,499",
    desc: "250 Voice AI mins/mo + WhatsApp booking & basic reminders.",
    cta: "Get Started",
    href: "/login?mode=signup&plan=voice_starter",
    popular: false,
  },
  {
    id: "pro_growth",
    name: "Pro Growth Suite",
    price: "₹3,499",
    desc: "500 Voice AI mins + WhatsApp + Follow-Ups + Google Review Engine.",
    cta: "Start Free Trial",
    href: "/login?mode=signup&plan=pro_growth",
    popular: true,
  },
  {
    id: "hospital",
    name: "Hospital / Chain",
    price: "₹8,000",
    desc: "1,500 Voice AI mins + multi-location ops, roles & integrations.",
    cta: "Contact Sales",
    href: "/login?mode=signup&plan=hospital",
    popular: false,
  },
];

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
            Unlimited doctors included on every plan. Zero per-booking commissions. All prices +
            18% GST.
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
            <a
              href="#pricing"
              className="inline-flex items-center gap-2 px-6 h-12 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold shadow-lg shadow-[#F97316]/25 transition-all"
            >
              Book a Demo
              <ArrowRight className="w-4 h-4" />
            </a>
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
