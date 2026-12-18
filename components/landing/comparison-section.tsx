import Link from "next/link";
import { ArrowRight, Check, X } from "lucide-react";

const LEGACY_ITEMS = [
  "Rigid button trees that break on Hindi or Bengali callers",
  "15%–25% hidden markup on WhatsApp templates",
  "Extra fees per doctor or branch seat added every month",
  "Disconnected spreadsheets for booking, Rx, and reviews",
];

const SYNTHYCON_ITEMS = [
  "Natural EN · HI · BN Voice AI grounded in your live CRM",
  "0% WhatsApp API markup — pay official Meta rates directly",
  "Flat monthly INR plans with unlimited doctors included",
  "Unified Booking, 2-Page Digital Rx, Care Pass & 5★ Reviews",
];

export function ComparisonSection() {
  return (
    <section id="results" className="py-16 lg:py-20 bg-white">
      <div className="max-w-5xl mx-auto px-6">
        <div className="text-center mb-10">
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#087fb9]">
            Why Businesses Switch
          </span>
          <h2 className="mt-2 text-3xl sm:text-4xl font-semibold tracking-tight text-[#071426]">
            Built to replace fragmented tools and WABA markups.
          </h2>
        </div>

        <div className="grid md:grid-cols-2 gap-6 items-stretch">
          <div className="rounded-3xl bg-[#F8FAFC] border border-slate-200/80 p-7 flex flex-col justify-between">
            <div>
              <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-5">
                Legacy Chatbots &amp; WABA Resellers
              </span>
              <ul className="space-y-4">
                {LEGACY_ITEMS.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm text-slate-600">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-slate-200/70 text-slate-500 flex items-center justify-center shrink-0">
                      <X className="w-3 h-3" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-6 pt-4 border-t border-slate-200/80 text-xs text-slate-500">
              Compare detailed breakdowns vs. Wati, Gallabox, AiSensy &amp; Interakt.
            </div>
          </div>

          <div className="rounded-3xl bg-[#071426] text-white border border-white/10 p-7 shadow-xl flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between gap-2 mb-5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#18bfc5]">
                  Synthycon Operating Layer
                </span>
                <span className="rounded-full bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  0% WA Markup
                </span>
              </div>
              <ul className="space-y-4">
                {SYNTHYCON_ITEMS.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-sm text-slate-200">
                    <span className="mt-0.5 w-5 h-5 rounded-full bg-[#18bfc5]/20 text-[#18bfc5] flex items-center justify-center shrink-0">
                      <Check className="w-3 h-3" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <Link
              href="/alternatives"
              className="mt-6 pt-4 border-t border-white/10 inline-flex items-center justify-between text-xs font-bold text-[#FB923C] hover:text-white transition-colors"
            >
              <span>See Full Platform Comparisons</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
