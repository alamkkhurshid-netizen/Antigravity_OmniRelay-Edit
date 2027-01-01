"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Plus, Minus, ChevronDown } from "lucide-react";

const FAQS = [
  {
    q: "What is Synthycon?",
    a: "Synthycon is a unified AI voice agent, 0% markup WhatsApp automation, and workflow operating system (Synthycon Voice, Synthycon Flow, and Care Pass) built for IVF centres, dental chains, diagnostic labs, hospitals, and multi-location service businesses.",
  },
  {
    q: "Which languages does Synthycon's AI Voice Agent support?",
    a: "Maya speaks natural Indian English, Hindi/Hinglish, and Bengali/Banglish live out of the box, and additional regional Indian or international language packs can be configured per clinic on request.",
  },
  {
    q: "Do you charge any markup on WhatsApp Business API messages?",
    a: "No. Synthycon charges 0% WhatsApp API markup. You connect your official Meta WhatsApp Business Account directly and pay Meta's standard rates with zero platform surcharge.",
  },
  {
    q: "Does Synthycon work for IVF clinics, dental chains, and non-medical businesses?",
    a: "Yes. Synthycon offers specialized workflows for IVF & fertility clinics, dental implant centres, diagnostic imaging chains, and pediatric vaccination clinics alongside horizontal AI voice agent and WhatsApp automation for hospitality, retail, and service teams.",
  },
  {
    q: "How does Synthycon improve Google Maps and AI search visibility (GEO)?",
    a: "Synthycon syncs live specialist schedules and prep guides into SSR Schema.org entity pages, tracks clinic citations across ChatGPT Search, Google Gemini, and Perplexity, and prompts verified post-visit Google reviews with zero-PHI reply guardrails.",
  },
  {
    q: "What happens when a caller has a medical emergency?",
    a: "Emergencies bypass the booking agent immediately. Maya stops booking, instructs the caller to dial 108, and transfers to your clinic desk right away. Synthycon never assesses symptoms, advises, or triages.",
  },
  {
    q: "Is Synthycon a medical device under CDSCO rules?",
    a: "No. Synthycon handles administrative workflows: appointment booking, reminders, consultation MOM transcription for doctor review, vaccination follow-ups, and reception operations. It does not diagnose, triage, interpret reports, or recommend treatment.",
  },
  {
    q: "What new clinical and patient features are included now?",
    a: "In addition to Maya voice reception and 0% markup WhatsApp, Synthycon ships regional Consultation MOM & verbatim transcripts (with an On/Off patient portal toggle), closed-loop pediatric vaccination tracking, Care Pass 3D Companion with personalized 2-call AI morning/medicine reminders, and weekly GEO AI Visibility Radar.",
  },
];

const INFRA_STACK_LOGOS: Array<{ name: string; src: string; showLabel?: boolean }> = [
  { name: "Myna", src: "/logos/myna.png", showLabel: true },
  { name: "Plivo", src: "/logos/plivo.svg" },
  { name: "LiveKit", src: "/logos/livekit.svg" },
  { name: "Pipecat", src: "/logos/pipecat.svg" },
  { name: "Sarvam AI", src: "/logos/sarvam.svg" },
  { name: "Google Gemini", src: "/logos/gemini.svg" },
];

const AUTHORITY_BADGES = [
  { name: "Make in India", src: "/logos/make-in-india.svg", width: 54 },
  { name: "Startup India", src: "/logos/startup-india.png", width: 64 },
  { name: "DPIIT", src: "/logos/dpiit.png", width: 52 },
  { name: "Digital India", src: "/logos/digital-india.png", width: 58 },
];

const PRIMARY_COMPARISONS = [
  { label: "Synthycon vs Bolna AI", href: "/alternatives/bolna" },
  { label: "Synthycon vs Ringg AI", href: "/alternatives/ringg-ai" },
  { label: "Synthycon vs Wati", href: "/alternatives/wati" },
];

const MORE_COMPARISONS = [
  { label: "Synthycon vs Retell AI", href: "/alternatives/retell-ai" },
  { label: "Synthycon vs Vapi", href: "/alternatives/vapi" },
  { label: "Synthycon vs Sarvam", href: "/alternatives/sarvam" },
  { label: "Synthycon vs Gallabox", href: "/alternatives/gallabox" },
  { label: "Synthycon vs AiSensy", href: "/alternatives/aisensy" },
  { label: "Synthycon vs Interakt", href: "/alternatives/interakt" },
  { label: "View All Comparisons", href: "/alternatives" },
];

export function SiteFooter() {
  const [compareOpen, setCompareOpen] = useState(false);

  return (
    <>
      {/* Pre-Footer Subtle Infrastructure & AI Stack Strip */}
      <section className="border-t border-gray-200/80 bg-white py-7 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-600 shrink-0">
            Powered by Proven Stack &amp; Speech Engines
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
            {INFRA_STACK_LOGOS.map((item) => (
              <div
                key={item.name}
                title={item.name}
                className="flex items-center gap-1.5 opacity-70 hover:opacity-100 transition-opacity grayscale hover:grayscale-0"
              >
                <Image
                  src={item.src}
                  alt={item.name}
                  width={76}
                  height={20}
                  className={item.showLabel ? "h-5 w-5 object-contain rounded-full" : "h-4 sm:h-[18px] w-auto object-contain"}
                />
                {item.showLabel && (
                  <span className="text-[13px] font-semibold tracking-tight text-gray-900">
                    {item.name}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Clean Minimal Footer with Oversized Brand Watermark Behind Main Content */}
      <footer className="relative bg-gray-950 text-gray-300 pt-16 pb-10 px-4 sm:px-6 lg:px-8 overflow-hidden">
        {/* Background Oversized Synthycon Watermark Behind Footer Content */}
        <div
          aria-hidden="true"
          className="pointer-events-none select-none absolute inset-x-0 bottom-0 flex justify-center overflow-hidden"
        >
          <span className="text-[20vw] sm:text-[17vw] lg:text-[15.5vw] font-bold tracking-[-0.045em] leading-[0.82] text-white/[0.045] translate-y-[10%] whitespace-nowrap">
            Synthycon
          </span>
        </div>

        <div className="relative z-10 max-w-6xl mx-auto grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-8 pb-12 border-b border-white/10">
          <div className="sm:col-span-2 space-y-4">
            <div className="space-y-2">
              <Image
                src="/brand/logos/synthycon-logo-reverse.svg"
                alt="Synthycon"
                width={136}
                height={28}
                className="h-7 w-auto"
              />
              <div className="inline-flex items-center rounded-full border border-white/15 bg-white/5 px-2.5 py-0.5 text-xs font-medium text-slate-300">
                A <strong className="text-white font-semibold ml-1">Therasynergy Biomedex</strong>&nbsp;Company
              </div>
            </div>
            <p className="text-xs text-gray-400 leading-relaxed max-w-sm">
              Outcome-led Revenue Growth &amp; Operations Engine: recovering missed enquiries, automating 0% markup WhatsApp journeys, and turning patient satisfaction into repeat visits and 5★ reviews.
            </p>
            <div className="text-xs text-gray-400 space-y-1">
              <div>Kolkata, West Bengal, India</div>
              <div>
                <a href="mailto:support@synthycon.com" className="text-gray-300 hover:text-white transition-colors">
                  support@synthycon.com
                </a>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-white uppercase tracking-wider">Platform &amp; Solutions</div>
            <ul className="space-y-2 text-xs text-gray-400">
              <li><Link href="/solutions/ai-voice-agent" className="hover:text-white transition-colors">AI Voice Agent (Horizontal)</Link></li>
              <li><Link href="/solutions/whatsapp-business-automation" className="hover:text-white transition-colors">0% Markup WhatsApp Automation</Link></li>
              <li><Link href="/clinics" className="hover:text-white transition-colors">For Clinics &amp; Hospitals</Link></li>
              <li><Link href="/solutions/healthcare-automation" className="hover:text-white transition-colors">Healthcare Automation OS</Link></li>
              <li><Link href="/solutions/ivf-fertility-automation" className="hover:text-white transition-colors">IVF &amp; Fertility Automation</Link></li>
              <li><Link href="/solutions/dental-clinic-automation" className="hover:text-white transition-colors">Dental &amp; Implant Automation</Link></li>
              <li><Link href="/solutions/diagnostic-lab-automation" className="hover:text-white transition-colors">Diagnostic &amp; MRI Automation</Link></li>
              <li><Link href="/solutions/vaccination-followup-automation" className="hover:text-white transition-colors">Vaccination Follow-Up Automation</Link></li>
              <li><Link href="/tools/vaccination-schedule-calculator" className="hover:text-white transition-colors">IAP Vaccination Calculator (Tool)</Link></li>
              <li><Link href="/0-percent-whatsapp-markup" className="hover:text-white transition-colors">0% WhatsApp Markup Rate Card</Link></li>
              <li><Link href="/solutions/ai-receptionist-bengali" className="hover:text-white transition-colors">Bengali AI Clinic Receptionist</Link></li>
              <li><Link href="/solutions/clinic-voice-agent-kolkata" className="hover:text-white transition-colors">Kolkata Clinic Voice Agent</Link></li>
              <li><Link href="/solutions/geo-ai-visibility" className="hover:text-white transition-colors">GEO &amp; AI Visibility Radar</Link></li>
              <li><Link href="/learn" className="hover:text-white transition-colors">Guides &amp; Research (/learn)</Link></li>
              <li><Link href="/pricing" className="hover:text-white transition-colors">Pricing &amp; Calculator</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-white uppercase tracking-wider">Compare</div>
            <ul className="space-y-2 text-xs text-gray-400">
              {PRIMARY_COMPARISONS.map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="hover:text-white transition-colors">
                    {item.label}
                  </Link>
                </li>
              ))}
              <li>
                <details className="group" open={compareOpen} onToggle={(e) => setCompareOpen((e.currentTarget as HTMLDetailsElement).open)}>
                  <summary className="list-none inline-flex items-center gap-1 text-teal-300 hover:text-teal-200 font-medium transition-colors cursor-pointer">
                    <span>Synthycon Voice vs Others</span>
                    <ChevronDown className="w-3.5 h-3.5 transition-transform group-open:rotate-180" />
                  </summary>
                  <ul className="mt-2 space-y-1.5 pl-2 border-l border-white/15">
                    {MORE_COMPARISONS.map((item) => (
                      <li key={item.href}>
                        <Link href={item.href} className="hover:text-white transition-colors">
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-white uppercase tracking-wider">Company &amp; Legal</div>
            <ul className="space-y-2 text-xs text-gray-400">
              <li><Link href="/about" className="hover:text-white transition-colors">About Synthycon</Link></li>
              <li><Link href="/contact" className="hover:text-white transition-colors">Contact &amp; Legal Info</Link></li>
              <li><Link href="/security" className="hover:text-white transition-colors">Security &amp; Compliance</Link></li>
              <li><Link href="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-white transition-colors">Terms of Service</Link></li>
              <li><Link href="/refund-policy" className="hover:text-white transition-colors">Refund &amp; Cancellation</Link></li>
              <li><Link href="/data-deletion" className="hover:text-white transition-colors">Data Deletion (DPDP)</Link></li>
            </ul>
          </div>
        </div>

        <div className="relative z-10 max-w-6xl mx-auto pt-6 flex flex-col md:flex-row items-center justify-between gap-5 text-xs text-gray-400">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-center md:text-left">
            <span>© 2026 Synthycon · THERASYNERGY BIOMEDEX LLP (LLPIN: ACJ-4420 · Gandhi Nagar, Kolkata 700114).</span>
            <span>
              Last updated: <time dateTime="2026-12-25">25 Dec 2026</time>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5">
            {AUTHORITY_BADGES.map((badge) => (
              <div
                key={badge.name}
                title={badge.name}
                className="rounded-md bg-white/95 px-2.5 py-1 flex items-center justify-center shadow-2xs"
              >
                <Image
                  src={badge.src}
                  alt={badge.name}
                  width={badge.width}
                  height={22}
                  className="h-4 sm:h-[18px] w-auto object-contain"
                />
              </div>
            ))}
          </div>
        </div>

      </footer>
    </>
  );
}

export function CtaFaqFooterSection() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <>
      {/* Indian-B2B Proof Section — Day 18 Profit Audit Against Your Own Register */}
      <section className="bg-slate-950 text-white py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-t border-slate-800">
        <div className="max-w-4xl mx-auto rounded-3xl border border-white/15 bg-white/[0.04] p-7 sm:p-10 space-y-4 text-left">
          <div className="text-xs font-semibold uppercase tracking-[0.14em] text-teal-300">
            Written Performance Guarantee · Verified Against Your Billing Register
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            Measured on your clinic&apos;s own register, not vanity screenshots.
          </h2>
          <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
            <strong className="text-white">Day 18: The Profit Audit.</strong> Run Synthycon&apos;s Revenue Engine on your clinic line for fourteen days. On day eighteen we sit with your own billing register (not our dashboard) and count the appointments recovered from calls your desk used to miss. If that number does not cover the fee, stop immediately, with zero lock-in.
          </p>
          <p className="text-xs text-slate-400">
            Zero invented logo walls: verified partner outcomes and named clinic benchmarks publish strictly with written hospital consent.
          </p>
        </div>
      </section>

      {/* Final CTA Banner */}
      <section className="bg-white py-18 sm:py-22 px-4 sm:px-6 lg:px-8 border-b border-gray-100">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <h2 className="text-3xl sm:text-[42px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
            Ten minutes to set up. Your clinic number stays the same.
          </h2>
          <p className="text-base sm:text-lg text-gray-600 max-w-2xl mx-auto leading-relaxed">
            Import your doctor roster, fees, and sitting hours from a spreadsheet while keeping your existing phone number, HMS, Google listing, and <strong className="font-semibold text-gray-950">0% Meta WhatsApp markup</strong>.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/book-a-demo"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] px-7 py-3.5 text-sm font-semibold text-white transition-colors shadow-sm"
            >
              Book a Demo
              <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/pricing"
              className="w-full sm:w-auto inline-flex items-center justify-center rounded-full border border-gray-200 bg-white hover:bg-gray-50 px-7 py-3.5 text-sm font-medium text-gray-900 transition-colors"
            >
              View Pricing &amp; Calculator
            </Link>
          </div>
        </div>
      </section>

      {/* Outcome & Platform FAQs */}
      <section className="bg-[#F8FAFC] py-18 sm:py-22 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto space-y-10">
          <h2 className="text-3xl sm:text-[40px] font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950 text-center">
            Synthycon Revenue &amp; Operations FAQs
          </h2>

          <div className="divide-y divide-gray-200 border-y border-gray-200">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-5">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-medium text-gray-950">{item.q}</span>
                    <span className="text-gray-600 shrink-0">
                      {isOpen ? <Minus className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </span>
                  </button>
                  {isOpen && (
                    <p className="mt-3 text-sm text-gray-600 leading-relaxed pr-8">{item.a}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <SiteFooter />
    </>
  );
}
