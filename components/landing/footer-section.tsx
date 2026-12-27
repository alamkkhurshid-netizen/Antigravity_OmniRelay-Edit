import Link from "next/link";
import { Logo } from "./shared";

export function FooterSection() {
  return (
    <footer className="border-t border-white/10 bg-[#071426] text-slate-300 pt-14 pb-8 px-6">
      <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-8 mb-12">
        <div className="col-span-2 flex flex-col gap-4">
          <Logo reverse />
          <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
            Multilingual AI Voice Receptionist (Maya on Myna Voice Engine), Zero-Markup WhatsApp Automation, Digital Rx &amp;
            Patient Care Pass OS — built in India for clinics and service businesses.
          </p>
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-semibold text-emerald-300">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            0% WhatsApp API Markup · Pay Meta Directly
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-[11px] font-bold text-white uppercase tracking-wider">
            Platform
          </span>
          <Link href="/clinics" className="text-xs text-slate-400 hover:text-white transition-colors">
            For Clinics &amp; Hospitals
          </Link>
          <Link href="/pricing" className="text-xs text-slate-400 hover:text-white transition-colors">
            Pricing &amp; Simulator
          </Link>
          <Link href="/solutions/ai-voice-receptionist" className="text-xs text-slate-400 hover:text-white transition-colors">
            AI Voice Receptionist
          </Link>
          <Link href="/solutions/whatsapp-clinic-booking" className="text-xs text-slate-400 hover:text-white transition-colors">
            WhatsApp Booking
          </Link>
          <Link href="/0-percent-whatsapp-markup" className="text-xs text-slate-400 hover:text-white transition-colors">
            0% WhatsApp Markup
          </Link>
          <Link href="/tools/vaccination-schedule-calculator" className="text-xs text-slate-400 hover:text-white transition-colors">
            IAP Vaccine Calculator
          </Link>
          <Link href="/learn" className="text-xs text-slate-400 hover:text-white transition-colors">
            Research &amp; Guides
          </Link>
          <a href="https://care.synthycon.com" className="text-xs text-slate-400 hover:text-white transition-colors">
            Care CRM Login
          </a>
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-[11px] font-bold text-white uppercase tracking-wider">
            Alternatives
          </span>
          <Link href="/alternatives" className="text-xs text-slate-400 hover:text-white transition-colors">
            All Comparisons
          </Link>
          <Link href="/alternatives/wati" className="text-xs text-slate-400 hover:text-white transition-colors">
            Synthycon vs Wati
          </Link>
          <Link href="/alternatives/gallabox" className="text-xs text-slate-400 hover:text-white transition-colors">
            Synthycon vs Gallabox
          </Link>
          <Link href="/alternatives/aisensy" className="text-xs text-slate-400 hover:text-white transition-colors">
            Synthycon vs AiSensy
          </Link>
          <Link href="/alternatives/interakt" className="text-xs text-slate-400 hover:text-white transition-colors">
            Synthycon vs Interakt
          </Link>
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-[11px] font-bold text-white uppercase tracking-wider">
            Company &amp; Legal
          </span>
          <Link href="/about" className="text-xs text-slate-400 hover:text-white transition-colors">
            About Synthycon
          </Link>
          <Link href="/contact" className="text-xs text-slate-400 hover:text-white transition-colors">
            Contact &amp; Legal Info
          </Link>
          <Link href="/security" className="text-xs text-slate-400 hover:text-white transition-colors">
            Security &amp; Compliance
          </Link>
          <Link href="/privacy" className="text-xs text-slate-400 hover:text-white transition-colors">
            Privacy Policy
          </Link>
          <Link href="/terms" className="text-xs text-slate-400 hover:text-white transition-colors">
            Terms of Service
          </Link>
          <Link href="/refund-policy" className="text-xs text-slate-400 hover:text-white transition-colors">
            Refund &amp; Cancellation Policy
          </Link>
          <Link href="/data-deletion" className="text-xs text-slate-400 hover:text-white transition-colors">
            Data Deletion (DPDP)
          </Link>
        </div>
      </div>

      <div className="max-w-7xl mx-auto border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
        <span>© 2026 Synthycon · THERASYNERGY BIOMEDEX LLP (LLPIN: ACJ-4420 · Gandhi Nagar, Kolkata 700114).</span>
        <span>Built in Kolkata · DPDP Act 2023 &amp; TRAI DND Aligned</span>
      </div>
    </footer>
  );
}
