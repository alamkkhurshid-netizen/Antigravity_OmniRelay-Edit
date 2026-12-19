"use client";

import { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Plus, Minus } from "lucide-react";

const FAQS = [
  {
    q: "What is Synthycon?",
    a: "Synthycon is a unified voice, WhatsApp, and workflow automation operating system (Synthycon Voice, Synthycon Flow, and Care Pass) built for clinics, diagnostic chains, specialty hospitals, and multi-location service businesses.",
  },
  {
    q: "Which languages does Maya support?",
    a: "Maya speaks natural Indian English, Hindi, and Bengali out of the box and switches smoothly mid-call across major regional Indian languages.",
  },
  {
    q: "Do you charge any markup on WhatsApp Business API messages?",
    a: "No. Synthycon charges 0% WhatsApp API markup — you connect your official Meta WhatsApp Business Account directly and pay Meta's standard rates with zero platform surcharge.",
  },
  {
    q: "Do my doctors or existing HMS software need to change?",
    a: "No. Synthycon sits in front of your existing phone line, WhatsApp number, and clinic calendar, syncing bookings and follow-ups without disrupting doctor workflows.",
  },
  {
    q: "How do emergency or urgent clinical queries work?",
    a: "Synthycon never diagnoses or prescribes autonomously. Complex clinical questions are escalated to your human desk, and urgent emergency keywords immediately provide 108 emergency guidance and alert reception.",
  },
  {
    q: "Can I test a real voice and WhatsApp workflow before going live?",
    a: "Yes. Enter your mobile number in the hero above to run our protected live demo flow in seconds, or launch a dedicated workspace directly from Login.",
  },
];

export function CtaFaqFooterSection() {
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  return (
    <>
      {/* Final CTA Banner */}
      <section className="bg-white py-20 sm:py-24 px-6 border-b border-gray-100">
        <div className="max-w-4xl mx-auto text-center space-y-6">
          <h2 className="text-3xl sm:text-5xl font-semibold tracking-tight text-gray-950">
            Get started now. Deploy in minutes.
          </h2>
          <p className="text-base sm:text-lg text-gray-500 max-w-xl mx-auto">
            Launch 24/7 Synthycon Voice reception, zero-markup WhatsApp reminders, and live slot booking for your team today.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/login?mode=signup"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-full bg-gray-950 hover:bg-gray-800 px-7 py-3.5 text-sm font-medium text-white transition-colors"
            >
              Get Started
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

      {/* AI Voice Agent FAQs */}
      <section className="bg-white py-20 sm:py-24 px-6">
        <div className="max-w-3xl mx-auto space-y-10">
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-gray-950 text-center">
            Synthycon Voice &amp; Flow FAQs
          </h2>

          <div className="divide-y divide-gray-200 border-y border-gray-200">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="py-5">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full flex items-center justify-between gap-4 text-left cursor-pointer"
                  >
                    <span className="text-sm sm:text-base font-medium text-gray-950">{item.q}</span>
                    <span className="text-gray-400 shrink-0">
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

      {/* Clean Minimal Footer */}
      <footer className="bg-gray-950 text-gray-300 pt-16 pb-10 px-6">
        <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-8 pb-12 border-b border-white/10">
          <div className="col-span-2 space-y-4">
            <Image
              src="/brand/logos/synthycon-logo-reverse.svg"
              alt="Synthycon"
              width={136}
              height={28}
              className="h-7 w-auto"
            />
            <p className="text-xs text-gray-400 leading-relaxed max-w-xs">
              Synthycon Voice, Synthycon Flow, zero-markup WhatsApp automation, and clinic operations OS.
            </p>
            <div className="text-xs text-gray-400 space-y-1">
              <div>Kolkata, West Bengal, India</div>
              <a href="mailto:support@synthycon.com" className="text-gray-300 hover:text-white transition-colors">
                support@synthycon.com
              </a>
            </div>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-white uppercase tracking-wider">Platform</div>
            <ul className="space-y-2 text-xs text-gray-400">
              <li><Link href="/clinics" className="hover:text-white transition-colors">For Clinics &amp; Hospitals</Link></li>
              <li><Link href="/solutions/ai-voice-receptionist" className="hover:text-white transition-colors">AI Voice Receptionist</Link></li>
              <li><Link href="/solutions/whatsapp-clinic-booking" className="hover:text-white transition-colors">WhatsApp Booking</Link></li>
              <li><Link href="/pricing" className="hover:text-white transition-colors">Pricing &amp; Calculator</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-white uppercase tracking-wider">Compare</div>
            <ul className="space-y-2 text-xs text-gray-400">
              <li><Link href="/alternatives" className="hover:text-white transition-colors">All Comparisons</Link></li>
              <li><Link href="/alternatives/wati" className="hover:text-white transition-colors">Synthycon vs Wati</Link></li>
              <li><Link href="/alternatives/gallabox" className="hover:text-white transition-colors">Synthycon vs Gallabox</Link></li>
              <li><Link href="/alternatives/aisensy" className="hover:text-white transition-colors">Synthycon vs AiSensy</Link></li>
            </ul>
          </div>

          <div className="space-y-3">
            <div className="text-xs font-semibold text-white uppercase tracking-wider">Company &amp; Legal</div>
            <ul className="space-y-2 text-xs text-gray-400">
              <li><Link href="/about" className="hover:text-white transition-colors">About Synthycon</Link></li>
              <li><Link href="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
              <li><Link href="/terms" className="hover:text-white transition-colors">Terms of Service</Link></li>
              <li><Link href="/data-deletion" className="hover:text-white transition-colors">Data Deletion (DPDP)</Link></li>
            </ul>
          </div>
        </div>

        <div className="max-w-7xl mx-auto pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-gray-500">
          <div>© 2026 Synthycon. All rights reserved.</div>
          <div>0% WhatsApp API Markup · Mumbai Core Hosting</div>
        </div>
      </footer>
    </>
  );
}
