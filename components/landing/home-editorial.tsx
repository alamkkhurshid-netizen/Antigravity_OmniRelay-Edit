"use client";

import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Brain,
  CalendarCheck,
  Check,
  Code2,
  CreditCard,
  Database,
  Headphones,
  Layers,
  LineChart,
  Lock,
  MessageCircle,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  Zap,
} from "lucide-react";
import { Logo } from "./shared";

const SERIF = "font-[family-name:var(--font-editorial)]";

export function EditorialNavbar() {
  const [menu, setMenu] = useState(false);

  return (
    <header className="sticky top-0 z-50 bg-[#071426]/95 backdrop-blur-md border-b border-white/10">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between">
        <Logo reverse />

        <nav
          className={`fixed inset-0 bg-[#071426] z-40 p-6 pt-24 lg:static lg:p-0 lg:bg-transparent lg:flex lg:items-center lg:gap-7 ${
            menu ? "flex flex-col gap-3" : "hidden"
          }`}
        >
          <a
            href="#platform"
            onClick={() => setMenu(false)}
            className="text-sm font-medium text-slate-300 hover:text-white transition-colors py-1.5 lg:py-0"
          >
            Platform
          </a>
          <a
            href="#industries"
            onClick={() => setMenu(false)}
            className="text-sm font-medium text-slate-300 hover:text-white transition-colors py-1.5 lg:py-0"
          >
            Industries
          </a>
          <Link
            href="/clinics#pricing"
            onClick={() => setMenu(false)}
            className="text-sm font-medium text-slate-300 hover:text-white transition-colors py-1.5 lg:py-0"
          >
            Pricing
          </Link>
          <a
            href="#capabilities"
            onClick={() => setMenu(false)}
            className="text-sm font-medium text-slate-300 hover:text-white transition-colors py-1.5 lg:py-0"
          >
            Solutions
          </a>
          <Link
            href="/about"
            onClick={() => setMenu(false)}
            className="text-sm font-medium text-slate-300 hover:text-white transition-colors py-1.5 lg:py-0"
          >
            About
          </Link>

          <div className="lg:hidden flex flex-col gap-3 mt-4">
            <Link
              href="/login"
              className="inline-flex items-center justify-center px-5 h-11 rounded-xl border border-white/20 text-sm font-semibold text-white"
            >
              Sign in
            </Link>
            <Link
              href="/login?mode=signup"
              className="inline-flex items-center justify-center px-5 h-11 rounded-xl bg-[#F97316] text-white text-sm font-semibold"
            >
              Get Started
            </Link>
          </div>
        </nav>

        <div className="flex items-center gap-3 z-50">
          <Link
            href="/login"
            className="hidden lg:inline-flex text-sm font-medium text-slate-300 hover:text-white px-2 transition-colors"
          >
            Sign in
          </Link>
          <Link
            href="/clinics#pricing"
            className="hidden sm:inline-flex items-center justify-center px-4 h-10 rounded-xl border border-white/25 bg-white/5 text-white text-sm font-semibold hover:bg-white/10 transition-colors"
          >
            Book a Demo
          </Link>
          <Link
            href="/login?mode=signup"
            className="hidden lg:inline-flex items-center gap-1.5 justify-center px-4 h-10 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold transition-colors shadow-sm"
          >
            Get Started
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
          <button
            className="lg:hidden p-2 -mr-2 text-white"
            onClick={() => setMenu(!menu)}
            aria-label="Toggle menu"
          >
            <div className="w-5 h-0.5 bg-current mb-1.5" />
            <div className="w-5 h-0.5 bg-current" />
          </button>
        </div>
      </div>
    </header>
  );
}

const LEADING_TECH_STRIP = [
  { name: "Exotel", dot: "bg-[#087fb9]" },
  { name: "Plivo", dot: "bg-[#16A34A]" },
  { name: "Meta WhatsApp", dot: "bg-[#25D366]" },
  { name: "Google Gemini", dot: "bg-[#3B82F6]" },
  { name: "xAI Grok", dot: "bg-[#0B1F3A]" },
  { name: "OpenAI", dot: "bg-[#10A37F]" },
  { name: "Sarvam AI", dot: "bg-[#F97316]" },
  { name: "Razorpay", dot: "bg-[#2563EB]" },
  { name: "Supabase", dot: "bg-[#16A34A]" },
  { name: "E2E Encrypted", dot: "bg-[#0B1F3A]" },
];

export function EditorialHero() {
  return (
    <>
      <section className="relative overflow-hidden bg-[#071426] text-white">
        <div className="max-w-7xl mx-auto px-6 pt-12 pb-10 lg:pt-16 lg:pb-12">
          <div className="grid lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 relative z-10">
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-300 mb-4">
                The AI Communications Platform for Businesses
              </p>
              <h1
                className={`${SERIF} text-4xl sm:text-5xl lg:text-[3.75rem] font-bold text-white leading-[1.06] tracking-tight mb-5`}
              >
                Turn Every
                <br />
                Conversation
                <br />
                into <span className="italic text-[#FB923C]">Growth</span>
              </h1>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl mb-8">
                Voice, WhatsApp and AI agents that automate bookings, care, service and business
                operations — in English, Hindi, Bengali and regional languages.
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <Link
                  href="/login?mode=signup"
                  className="inline-flex items-center gap-2 px-6 h-12 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold shadow-lg shadow-[#F97316]/25 transition-all"
                >
                  Book a Demo
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <a
                  href="#platform"
                  className="inline-flex items-center gap-2 px-5 h-12 rounded-xl border border-white/25 bg-white/5 hover:bg-white/10 text-sm font-semibold text-white transition-colors"
                >
                  <span className="inline-flex items-center justify-center w-5 h-5 rounded-full border border-white/50">
                    <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                  </span>
                  See it in Action
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 relative">
              <div className="relative rounded-3xl overflow-hidden border border-white/10 bg-[#0B1F3A] shadow-2xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/images/home-v2/hero-dark-infinity.jpg"
                  alt="Synthycon AI Voice and WhatsApp Operating Layer"
                  className="w-full h-[300px] sm:h-[360px] object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#071426]/65 via-transparent to-[#071426]/40" />

                {/* Floating Glass Cards */}
                <div className="hidden sm:flex flex-col gap-2.5 absolute right-4 top-4 w-56">
                  <div className="rounded-xl bg-[#071426]/80 backdrop-blur-md border border-white/15 p-3 shadow-lg">
                    <div className="flex items-center gap-2 text-[11px] font-bold text-[#4ADE80] mb-1">
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Booking
                    </div>
                    <p className="text-[11px] text-slate-200 leading-snug">
                      Your appointment is confirmed for Tue, 10 Jun at 10:00 AM.
                    </p>
                  </div>

                  <div className="rounded-xl bg-[#071426]/80 backdrop-blur-md border border-white/15 p-3 shadow-lg">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#FB923C] mb-1.5">
                      <span className="inline-flex items-center gap-1.5">
                        <Mic className="w-3.5 h-3.5" /> Voice AI
                      </span>
                      <span className="font-mono text-slate-300">00:24</span>
                    </div>
                    <div className="flex items-center gap-1 h-4">
                      {[40, 75, 100, 55, 85, 65, 95, 45, 70, 50, 80, 35].map((h, i) => (
                        <span
                          key={i}
                          style={{ height: `${h}%` }}
                          className="w-1 rounded-full bg-gradient-to-t from-[#F97316] to-[#FACC15]"
                        />
                      ))}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#071426]/80 backdrop-blur-md border border-white/15 p-3 shadow-lg">
                    <div className="flex items-center gap-2 text-[11px] font-bold text-[#60A5FA] mb-1">
                      <CalendarCheck className="w-3.5 h-3.5" /> AI Agent
                    </div>
                    <ul className="space-y-0.5 text-[10px] text-slate-200">
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3 h-3 text-[#4ADE80]" /> Booked appointment
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3 h-3 text-[#4ADE80]" /> Sent confirmation
                      </li>
                      <li className="flex items-center gap-1.5">
                        <Check className="w-3 h-3 text-[#4ADE80]" /> Added to care plan
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 3 Hero Proof Metrics */}
          <div className="mt-10 pt-7 border-t border-white/10 grid sm:grid-cols-3 gap-6">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#F97316]/15 text-[#FB923C] flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <div>
                <div className="text-lg font-bold text-white leading-none">50%</div>
                <div className="text-xs text-slate-400 mt-1">Less Operational Effort</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#16A34A]/15 text-[#4ADE80] flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div>
                <div className="text-lg font-bold text-white leading-none">3x</div>
                <div className="text-xs text-slate-400 mt-1">Higher Patient &amp; Customer Engagement</div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-[#087fb9]/20 text-[#60A5FA] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-white leading-none">Enterprise Ready</div>
                <div className="text-xs text-slate-400 mt-1">Secure, Tenant-Isolated, Compliant</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Powered By Leading Technologies Strip */}
      <section className="bg-white border-b border-[#E8E1D5] py-4">
        <div className="max-w-7xl mx-auto px-6 flex flex-wrap items-center justify-between gap-4">
          <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">
            Powered by Leading Technologies
          </span>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            {LEADING_TECH_STRIP.map((tech) => (
              <span
                key={tech.name}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1F3A]"
              >
                <span className={`w-2 h-2 rounded-full ${tech.dot}`} />
                {tech.name}
              </span>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

export function ProductExperienceSection() {
  const [selectedSlot, setSelectedSlot] = useState("Tue, 10:00 AM");
  const slots = ["Tue, 10:00 AM", "Wed, 4:00 PM", "Fri, 11:00 AM"];

  return (
    <section id="platform" className="bg-[#F5EFE6]/70 border-b border-[#E8E1D5] py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#0B1F3A]/65 mb-3">
            Product Experience
          </p>
          <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold text-[#0B1F3A] leading-tight mb-4`}>
            From a conversation to a real outcome.
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            See how Synthycon helps a business handle a patient enquiry, book a doctor-verified
            slot and keep the patient informed — all automatically.
          </p>
        </div>

        <div className="lg:col-span-8 grid md:grid-cols-3 gap-4 items-stretch">
          {/* Step 1: Voice Call */}
          <div className="bg-white rounded-2xl border border-[#E8E1D5] p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] mb-4">
                <span className="w-6 h-6 rounded-md bg-[#F97316]/15 text-[#F97316] flex items-center justify-center">
                  <Mic className="w-3.5 h-3.5" />
                </span>
                Voice Call (AI)
              </div>
              <div className="flex items-center justify-center gap-1 h-12 my-3">
                {[38, 65, 92, 48, 84, 100, 56, 78, 44, 70, 90, 52, 64, 40, 55, 34].map((h, i) => (
                  <span
                    key={i}
                    style={{ height: `${h}%` }}
                    className={`w-1 rounded-full ${i < 10 ? "bg-[#F97316]" : "bg-slate-300"}`}
                  />
                ))}
              </div>
              <div className="flex items-center justify-center gap-2 text-xs text-slate-500 font-mono mb-4">
                <span>00:24</span>
                <span className="w-5 h-5 rounded-full bg-[#0B1F3A] text-white flex items-center justify-center">
                  <Pause className="w-2.5 h-2.5" />
                </span>
              </div>
            </div>
            <p className="text-xs text-slate-700 bg-[#FAF7F2] rounded-xl p-3 border border-[#EFE7DA] italic">
              &ldquo;I&apos;d like to book a consultation for next week.&rdquo;
            </p>
          </div>

          {/* Step 2: WhatsApp Slot Picker */}
          <div className="bg-white rounded-2xl border border-[#E8E1D5] p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] mb-4">
                <span className="w-6 h-6 rounded-md bg-[#16A34A]/15 text-[#16A34A] flex items-center justify-center">
                  <MessageCircle className="w-3.5 h-3.5" />
                </span>
                WhatsApp (AI Assistant)
              </div>
              <div className="bg-[#DCFCE7] text-[#14532D] text-xs font-medium rounded-xl p-2.5 mb-3">
                Sure! Here are live available slots with Dr. Mehta:
              </div>
              <div className="space-y-2">
                {slots.map((slot) => {
                  const active = selectedSlot === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setSelectedSlot(slot)}
                      className={`w-full text-center text-xs font-semibold py-2 rounded-lg border transition-colors ${
                        active
                          ? "bg-[#15803D] text-white border-[#15803D]"
                          : "bg-[#FAF7F2] text-slate-700 border-[#E8E1D5] hover:border-[#15803D]/50"
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Step 3: Confirmed */}
          <div className="bg-white rounded-2xl border border-[#E8E1D5] p-5 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F3A] mb-4">
                <span className="w-6 h-6 rounded-md bg-[#087fb9]/15 text-[#087fb9] flex items-center justify-center">
                  <CalendarCheck className="w-3.5 h-3.5" />
                </span>
                Appointment Confirmed
              </div>
              <div className="flex flex-col items-center text-center my-2">
                <span className="w-9 h-9 rounded-full bg-[#15803D] text-white flex items-center justify-center mb-2">
                  <Check className="w-5 h-5" />
                </span>
                <p className="text-xs font-bold text-[#0B1F3A]">Your appointment is confirmed</p>
              </div>
            </div>
            <div className="bg-[#FAF7F2] rounded-xl p-3 border border-[#EFE7DA] space-y-1.5 text-xs text-slate-700">
              <div className="font-semibold text-[#0B1F3A]">{selectedSlot}</div>
              <div>Dr. Mehta · General Medicine</div>
              <div className="text-slate-500">Main Clinic · Express Booking</div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

const CAPABILITIES = [
  {
    icon: Mic,
    color: "text-[#F97316] bg-[#F97316]/10",
    title: "Voice AI",
    desc: "Answer, qualify and book in real time across Hindi, Bengali & English.",
  },
  {
    icon: MessageCircle,
    color: "text-[#16A34A] bg-[#16A34A]/10",
    title: "WhatsApp Booking",
    desc: "Appointments, reschedule, reminders and 1-tap Express Booking.",
  },
  {
    icon: CalendarCheck,
    color: "text-[#087fb9] bg-[#087fb9]/10",
    title: "Follow-ups & Care",
    desc: "Care plans, vaccination reminders, 1-month revisits and adherence.",
  },
  {
    icon: TrendingUp,
    color: "text-[#F97316] bg-[#F97316]/10",
    title: "Local Growth",
    desc: "Campaigns, broadcasts, gated Google reviews and re-engagement.",
  },
  {
    icon: UserCheck,
    color: "text-[#0B1F3A] bg-[#0B1F3A]/10",
    title: "Customer Portal",
    desc: "Self-service booking, history and updates for patients & customers.",
  },
  {
    icon: CreditCard,
    color: "text-[#EA580C] bg-[#EA580C]/10",
    title: "Payments",
    desc: "Deposits, online UPI/card payment links and instant receipts.",
  },
  {
    icon: Sparkles,
    color: "text-[#16A34A] bg-[#16A34A]/10",
    title: "Continuous Learning",
    desc: "Self-improving AI model trained safely on your resolved outcomes.",
  },
  {
    icon: LineChart,
    color: "text-[#087fb9] bg-[#087fb9]/10",
    title: "Executive Analytics",
    desc: "Conversations, bookings, missed-call recovery and ROI insights.",
  },
];

export function CapabilitiesGridSection() {
  return (
    <section id="capabilities" className="bg-[#FAF7F2] border-b border-[#E8E1D5] py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-start">
        <div className="lg:col-span-4">
          <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold text-[#0B1F3A] leading-tight`}>
            Eight capabilities.
            <br />
            One intelligence.
          </h2>
          <div className="w-12 h-1 bg-[#F97316] rounded-full mt-5" />
          <p className="text-sm text-slate-600 mt-4 leading-relaxed">
            Every channel, payment link, follow-up call and executive metric runs on one shared
            tenant-isolated platform.
          </p>
        </div>

        <div className="lg:col-span-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CAPABILITIES.map((cap) => {
            const Icon = cap.icon;
            return (
              <div
                key={cap.title}
                className="bg-white rounded-2xl border border-[#E8E1D5] p-5 hover:border-[#0B1F3A]/25 hover:shadow-sm transition-all"
              >
                <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${cap.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-[#0B1F3A] mb-1.5">{cap.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{cap.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const VERTICAL_CARDS = [
  {
    title: "Healthcare",
    desc: "Bookings, care messages and patient lifecycle",
    href: "/clinics",
    img: "/images/home-v2/vertical-healthcare.jpg",
  },
  {
    title: "Hospitality",
    desc: "Reservations, guest service and loyalty",
    href: "/login?mode=signup",
    img: "/images/home-v2/vertical-hospitality.jpg",
  },
  {
    title: "Retail",
    desc: "Customer engagement, offers and repeat business",
    href: "/login?mode=signup",
    img: "/images/home-v2/vertical-retail.jpg",
  },
];

export function VerticalsShowcaseSection() {
  return (
    <section id="industries" className="bg-[#FAF7F2] py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-4">
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#0B1F3A]/65 mb-3">
            Built for Real-World Businesses
          </p>
          <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold text-[#0B1F3A] leading-tight mb-4`}>
            Industry-ready from day one.
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Pre-validated workflows for healthcare, hospitality, retail and multi-location service
            businesses.
          </p>
        </div>

        <div className="lg:col-span-8 grid sm:grid-cols-3 gap-5">
          {VERTICAL_CARDS.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="group relative rounded-2xl overflow-hidden aspect-[4/3] sm:aspect-[4/4.3] border border-[#E8E1D5] shadow-sm"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={card.img}
                alt={card.title}
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071426]/90 via-[#071426]/30 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-2 text-white">
                <div>
                  <h3 className="text-base font-bold leading-tight">{card.title}</h3>
                  <p className="text-[11px] text-white/85 mt-1 leading-snug">{card.desc}</p>
                </div>
                <span className="w-7 h-7 rounded-full bg-white text-[#0B1F3A] flex items-center justify-center shrink-0 group-hover:bg-[#F97316] group-hover:text-white transition-colors">
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

const EXECUTIVE_AGENTS = [
  {
    icon: Headphones,
    accent: "text-[#60A5FA] bg-[#60A5FA]/15",
    title: "Support Lead",
    desc: "Always-on customer and patient support across voice & WhatsApp.",
  },
  {
    icon: Code2,
    accent: "text-[#A78BFA] bg-[#A78BFA]/15",
    title: "Super CTO",
    desc: "Automation, carrier failover, integrations and system health.",
  },
  {
    icon: TrendingUp,
    accent: "text-[#34D399] bg-[#34D399]/15",
    title: "Growth Officer",
    desc: "Campaigns, recall outreach, reviews and business growth.",
  },
  {
    icon: Layers,
    accent: "text-[#FB923C] bg-[#FB923C]/15",
    title: "Admin Agent",
    desc: "Operations, executive reports and daily clinic management.",
  },
];

export function ExecutiveTeamSection() {
  return (
    <section className="bg-[#0B1F3A] text-white py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-4">
          <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold leading-tight mb-4`}>
            Meet your AI executive team.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            A set of purpose-built AI agents that run, streamline and grow your business around the
            clock.
          </p>
        </div>

        <div className="lg:col-span-8 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {EXECUTIVE_AGENTS.map((agent) => {
            const Icon = agent.icon;
            return (
              <div
                key={agent.title}
                className="rounded-2xl bg-white/[0.06] border border-white/10 p-5 hover:bg-white/[0.1] transition-colors"
              >
                <div className={`w-10 h-10 rounded-xl flex items-center justify-center mb-4 ${agent.accent}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-white mb-1.5">{agent.title}</h3>
                <p className="text-xs text-slate-300 leading-relaxed">{agent.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const WORKFLOW_STEPS = [
  { icon: Search, color: "text-[#087fb9] bg-[#087fb9]/10", title: "Understand", desc: "Capture intent from voice or chat" },
  { icon: Database, color: "text-[#16A34A] bg-[#16A34A]/10", title: "Retrieve", desc: "Use your business knowledge and rules" },
  { icon: Zap, color: "text-[#F97316] bg-[#F97316]/10", title: "Act", desc: "Book, notify, update or trigger a workflow" },
  { icon: Users, color: "text-[#8B5CF6] bg-[#8B5CF6]/10", title: "Handoff", desc: "Bring in your team when needed" },
  { icon: RefreshCw, color: "text-[#15803D] bg-[#15803D]/10", title: "Learn", desc: "Improve from every interaction" },
];

export function HowItWorksSection() {
  return (
    <section className="bg-[#FAF7F2] border-b border-[#E8E1D5] py-16 lg:py-20">
      <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-3">
          <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold text-[#0B1F3A] leading-tight`}>
            How it works.
          </h2>
          <div className="w-12 h-1 bg-[#F97316] rounded-full mt-4 mb-4" />
          <p className="text-sm text-slate-600 leading-relaxed">
            A simple and powerful flow from intent to outcome.
          </p>
        </div>

        <div className="lg:col-span-9 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {WORKFLOW_STEPS.map((step) => {
            const Icon = step.icon;
            return (
              <div key={step.title} className="text-center flex flex-col items-center p-3">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center mb-3 ${step.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-[#0B1F3A] mb-1">{step.title}</h3>
                <p className="text-xs text-slate-600 leading-snug">{step.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const TECH_STACK = [
  "Exotel",
  "Plivo",
  "Meta WhatsApp",
  "Google Gemini",
  "xAI Grok",
  "OpenAI ChatGPT",
  "Sarvam AI",
  "End-to-End Encrypted",
];

export function TrustAndStackSection() {
  return (
    <section className="bg-[#F5EFE6]/70 border-b border-[#E8E1D5] py-10">
      <div className="max-w-7xl mx-auto px-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#0B1F3A]" />
            <span className={`${SERIF} text-xl font-bold text-[#0B1F3A]`}>Enterprise-grade trust.</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2 text-xs font-semibold text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-[#0B1F3A]" /> Secure by design
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Database className="w-3.5 h-3.5 text-[#0B1F3A]" /> Data privacy &amp; tenant isolation
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#0B1F3A]" /> Role-based access
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5 text-[#0B1F3A]" /> Reliable &amp; scalable
            </span>
          </div>
        </div>

        <div className="pt-5 border-t border-[#E4DACB] flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-slate-500">
            <Brain className="w-3.5 h-3.5 text-[#F97316]" /> AI &amp; Telecom Stack
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {TECH_STACK.map((item) => (
              <span
                key={item}
                className="px-3 py-1 rounded-full bg-white border border-[#E4DACB] text-xs font-semibold text-[#0B1F3A]/85"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

export function FinalCtaBand() {
  return (
    <section className="relative overflow-hidden bg-[#071426] text-white py-16 lg:py-20">
      {/* Subtle tricolor glow waves */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -left-16 w-[440px] h-64 rounded-full bg-gradient-to-tr from-[#16A34A]/45 via-[#F97316]/25 to-transparent blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-16 w-[440px] h-64 rounded-full bg-gradient-to-tl from-[#F97316]/45 via-[#087fb9]/30 to-transparent blur-3xl"
      />

      <div className="relative z-10 max-w-3xl mx-auto px-6 text-center">
        <h2 className={`${SERIF} text-3xl sm:text-4xl font-bold text-white mb-3`}>
          Ready to Transform Your Business?
        </h2>
        <p className="text-sm sm:text-base text-slate-300 mb-8">
          See Synthycon in action for your industry.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/clinics#pricing"
            className="inline-flex items-center gap-2 px-6 h-12 rounded-xl bg-[#F97316] hover:bg-[#EA580C] text-white text-sm font-semibold shadow-lg shadow-[#F97316]/25 transition-all"
          >
            Book a Demo
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            href="/login?mode=signup"
            className="inline-flex items-center justify-center px-6 h-12 rounded-xl border border-white/25 bg-white/5 hover:bg-white/10 text-white text-sm font-semibold transition-colors"
          >
            Get Started
          </Link>
        </div>
      </div>
    </section>
  );
}
