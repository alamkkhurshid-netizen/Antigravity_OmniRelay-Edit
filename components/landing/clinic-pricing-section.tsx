import Link from "next/link";
import { Check, Minus } from "lucide-react";
import { MedicalIcon } from "@/components/icons/medical";
import { PatientJourneySimulator } from "@/components/pricing/patient-journey-simulator";

interface TierCard {
  id: string;
  name: string;
  badge?: string;
  priceInr: number;
  strikeInr?: number;
  roleLabel: string;
  voiceMins: string;
  overageRate: string;
  whatsapp: string;
  reviewsSeo: string | null;
  emailAutomation: string | null;
  support: string;
  highlighted?: boolean;
}

const CLINIC_TIERS: TierCard[] = [
  {
    id: "hospital",
    name: "Hospital / Multi-Branch",
    priceInr: 14999,
    roleLabel: "Multi-Branch Scale",
    voiceMins: "1,000 Synthycon Voice mins / mo",
    overageRate: "₹5.50 / min overage",
    whatsapp: "Everything in Pro Growth + up to 25 branches & 50+ synced doctor rosters",
    reviewsSeo: "Executive Multi-Branch Rollups, Bulk CSV & Meta CAPI Attribution",
    emailAutomation: "Multi-location Email, Shift Alerts & Priority Support + Private VPC option",
    support: "Dedicated setup engineer & SLA",
  },
  {
    id: "pro_growth",
    name: "Pro Growth Suite",
    badge: "Best Value",
    priceInr: 4999,
    strikeInr: 6999,
    roleLabel: "Complete Clinic Growth OS",
    voiceMins: "300 Synthycon Voice mins / mo",
    overageRate: "₹6.00 / min (₹600 / 100m pack)",
    whatsapp: "13-Lang Visit Notes Scribe, Admin Watchdog & Growth Officer (14/30/90/180d recalls)",
    reviewsSeo: "Zero-PHI Google Review & QR Engine + 90-Day Lab Recall",
    emailAutomation: "Broadcast Campaigns, Meta CAPI & Automated Email confirmations/reviews",
    support: "Priority WhatsApp + Done-for-you setup",
    highlighted: true,
  },
  {
    id: "voice_starter",
    name: "Voice Starter",
    priceInr: 2999,
    roleLabel: "Solo Clinic AI Desk",
    voiceMins: "150 Synthycon Voice mins / mo",
    overageRate: "₹6.00 / min (₹600 / 100m pack)",
    whatsapp: "24/7 AI Receptionist + Day-Before Follow-Up Calls + 8 AM Morning Brief",
    reviewsSeo: "Clinic AI Assistant (Copilot) & Visit Notes Scribe (up to 150/mo)",
    emailAutomation: "Quick Actions Live Queue + 0% Markup WhatsApp + Digital Rx & Care Pass",
    support: "Guided onboarding",
  },
  {
    id: "starter",
    name: "Clinic Core",
    priceInr: 999,
    roleLabel: "WhatsApp & OPD CRM",
    voiceMins: "Voice AI upgradeable anytime (or ₹1,499 Voice Flex PAYG)",
    overageRate: "—",
    whatsapp: "Unlimited doctors, Quick Actions Live Queue, 0% WABA Confirmations & 24h/2h Reminders",
    reviewsSeo: "2-Page Printable Digital Rx, Vaccines & Complimentary Care Pass",
    emailAutomation: "Manual bookings, UPI/cash counter & GST billing audit",
    support: "Self-serve setup",
  },
];

export function ClinicPricingSection() {
  return (
    <section id="pricing" className="py-20 px-6 bg-slate-50 border-t border-slate-100">
      <div className="max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 border border-teal-200 px-3 py-1 text-xs font-semibold text-teal-800">
            <MedicalIcon name="clinic" size={14} />
            Flat Clinic Pricing (Unlimited Doctors Included)
          </span>
          <h2 className="mt-4 text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Simple Monthly Plans Built for Indian Clinics &amp; Hospitals
          </h2>
          <p className="mt-3 text-base text-slate-600">
            No per-doctor fee multipliers. Selected plans include the{" "}
            <strong className="text-slate-900">₹2,988/yr Synthycon Care Pass (Free for 12 Months)</strong>{" "}
            for your patients.{" "}
            <strong className="text-emerald-700">0% WhatsApp API markup: you pay directly to Meta.</strong>{" "}
            All Synthycon SaaS prices exclusive of 18% GST.
          </p>
        </div>

        <div className="mt-10">
          <PatientJourneySimulator />
        </div>

        {/* Left-to-right High-to-Low anchoring: ₹14,999 -> ₹4,999 -> ₹2,999 -> ₹999 */}
        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-4 items-stretch">
          {CLINIC_TIERS.map((tier) => (
            <div
              key={tier.id}
              className={`relative flex flex-col rounded-2xl p-6 transition-all ${
                tier.highlighted
                  ? "bg-white border-2 border-[#087fb9] shadow-xl lg:-translate-y-1"
                  : "bg-white border border-slate-200 shadow-sm"
              }`}
            >
              {tier.badge && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 rounded-full bg-gradient-to-r from-[#087fb9] to-[#18bfc5] px-3.5 py-1 text-xs font-bold text-white shadow">
                  {tier.badge}
                </div>
              )}

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {tier.roleLabel}
                </p>
                <h3 className="mt-1 text-xl font-bold text-slate-900">{tier.name}</h3>
                <div className="mt-4 flex items-baseline gap-2">
                  <span className="text-3xl font-extrabold text-slate-900">
                    ₹{tier.priceInr.toLocaleString("en-IN")}
                  </span>
                  <span className="text-sm text-slate-500">/mo + GST</span>
                  {tier.strikeInr && (
                    <span className="text-sm text-slate-400 line-through">
                      ₹{tier.strikeInr.toLocaleString("en-IN")}
                    </span>
                  )}
                </div>
              </div>

              <ul className="mt-6 space-y-3 text-sm text-slate-700 flex-1">
                <li className="flex items-start gap-2">
                  {tier.id === "starter" ? (
                    <Minus className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
                  ) : (
                    <Check className="h-4 w-4 text-teal-600 shrink-0 mt-0.5" />
                  )}
                  <span>
                    <strong>{tier.voiceMins}</strong>
                    {tier.overageRate !== "—" && (
                      <span className="block text-xs text-slate-500">{tier.overageRate}</span>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-teal-600 shrink-0 mt-0.5" />
                  <span>{tier.whatsapp}</span>
                </li>
                <li className="flex items-start gap-2">
                  {tier.reviewsSeo ? (
                    <Check className="h-4 w-4 text-teal-600 shrink-0 mt-0.5" />
                  ) : (
                    <Minus className="h-4 w-4 text-slate-300 shrink-0 mt-0.5" />
                  )}
                  <span className={tier.reviewsSeo ? "" : "text-slate-400"}>
                    {tier.reviewsSeo || "Google Review & QR Engine not included"}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  {tier.emailAutomation ? (
                    <Check className="h-4 w-4 text-teal-600 shrink-0 mt-0.5" />
                  ) : (
                    <Minus className="h-4 w-4 text-slate-300 shrink-0 mt-0.5" />
                  )}
                  <span className={tier.emailAutomation ? "" : "text-slate-400"}>
                    {tier.emailAutomation || "Automated Email campaigns not included"}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="h-4 w-4 text-teal-600 shrink-0 mt-0.5" />
                  <span>{tier.support}</span>
                </li>
              </ul>

              <Link
                href={`/login?mode=signup&plan=${encodeURIComponent(tier.id)}`}
                className={`mt-6 inline-flex items-center justify-center rounded-xl px-4 py-3 text-sm font-semibold transition ${
                  tier.highlighted
                    ? "bg-gradient-to-r from-[#087fb9] to-[#18bfc5] text-white shadow-sm hover:opacity-95"
                    : "border border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100"
                }`}
              >
                Choose {tier.name}
              </Link>
            </div>
          ))}
        </div>

        {/* Hidden Fallback Free Hook below the table */}
        <p className="mt-8 text-center text-sm text-slate-500">
          Just testing?{" "}
          <Link href="/login?mode=signup&plan=free" className="font-semibold text-[#087fb9] hover:underline">
            Start with basic WhatsApp booking for ₹0
          </Link>{" "}
          <span className="text-xs text-slate-400">(up to 50 inbound WhatsApp bookings/month, outbound templates disabled)</span>.
        </p>
      </div>
    </section>
  );
}
