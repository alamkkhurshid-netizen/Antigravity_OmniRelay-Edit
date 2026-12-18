import { Logo } from "./shared";

export function FooterSection() {
  return (
    <footer className="border-t border-white/10 bg-[#071426] text-slate-300 pt-14 pb-8 px-6">
      <div className="max-w-7xl mx-auto grid grid-cols-2 md:grid-cols-5 gap-8 mb-12">
        <div className="col-span-2 flex flex-col gap-4">
          <Logo reverse />
          <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
            Multilingual AI Voice Receptionist, Zero-Markup WhatsApp Automation, Digital Rx &amp;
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
          <a href="/clinics" className="text-xs text-slate-400 hover:text-white transition-colors">
            For Clinics &amp; Hospitals
          </a>
          <a href="/pricing" className="text-xs text-slate-400 hover:text-white transition-colors">
            Pricing &amp; Simulator
          </a>
          <a href="/solutions/ai-voice-receptionist" className="text-xs text-slate-400 hover:text-white transition-colors">
            AI Voice Receptionist
          </a>
          <a href="/solutions/whatsapp-clinic-booking" className="text-xs text-slate-400 hover:text-white transition-colors">
            WhatsApp Booking
          </a>
          <a href="https://care.synthycon.com" className="text-xs text-slate-400 hover:text-white transition-colors">
            Care CRM Login
          </a>
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-[11px] font-bold text-white uppercase tracking-wider">
            Alternatives
          </span>
          <a href="/alternatives" className="text-xs text-slate-400 hover:text-white transition-colors">
            All Comparisons
          </a>
          <a href="/alternatives/wati" className="text-xs text-slate-400 hover:text-white transition-colors">
            Synthycon vs Wati
          </a>
          <a href="/alternatives/gallabox" className="text-xs text-slate-400 hover:text-white transition-colors">
            Synthycon vs Gallabox
          </a>
          <a href="/alternatives/aisensy" className="text-xs text-slate-400 hover:text-white transition-colors">
            Synthycon vs AiSensy
          </a>
          <a href="/alternatives/interakt" className="text-xs text-slate-400 hover:text-white transition-colors">
            Synthycon vs Interakt
          </a>
        </div>

        <div className="flex flex-col gap-3">
          <span className="text-[11px] font-bold text-white uppercase tracking-wider">
            Company &amp; Legal
          </span>
          <a href="/about" className="text-xs text-slate-400 hover:text-white transition-colors">
            About Synthycon
          </a>
          <a href="/privacy" className="text-xs text-slate-400 hover:text-white transition-colors">
            Privacy Policy
          </a>
          <a href="/terms" className="text-xs text-slate-400 hover:text-white transition-colors">
            Terms of Service
          </a>
          <a href="/data-deletion" className="text-xs text-slate-400 hover:text-white transition-colors">
            Data Deletion (DPDP)
          </a>
        </div>
      </div>

      <div className="max-w-7xl mx-auto border-t border-white/10 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
        <span>© 2026 Synthycon. All rights reserved.</span>
        <span>Built in Kolkata · DPDP Act 2023 &amp; TRAI DND Aligned</span>
      </div>
    </footer>
  );
}
