import Link from "next/link";
import {
  PhoneCall,
  MessageSquare,
  CalendarClock,
  Star,
  Mail,
  CreditCard,
  Brain,
  BarChart3,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";

const PLATFORM_PILLARS = [
  {
    icon: PhoneCall,
    title: "1. 24/7 Multilingual Voice AI (Inbound & Outbound)",
    what: "Answers calls in English, Hindi, and Bengali, checks real availability & pricing, and runs automated reminder, recall, and broadcast calls.",
    why: "Businesses lose 30–50% of leads to missed calls, lunch breaks, and manual follow-up gaps.",
    outcome: "Zero missed calls 24/7 & automatic appointment/lead recovery.",
  },
  {
    icon: MessageSquare,
    title: "2. Official WhatsApp Flow & Express Booking",
    what: "Instant confirmations, 1-tap pre-filled Express Booking links, 24h/2h reminders, consent-safe CSV/CRM campaigns, and shared team inbox.",
    why: "Customers drop off on slow forms and reception teams lose chats across personal phones.",
    outcome: "Higher booking/order conversion with centralized conversation history.",
  },
  {
    icon: CalendarClock,
    title: "3. Smart Follow-Ups, Calendar Sync & Revenue Forecast",
    what: "Calendar-aware future slot resolution (skipping holidays & staff leaves), Google Calendar sync, and 30/60/90-day forward revenue forecasting.",
    why: "Teams lack visibility into upcoming repeat visits, vaccinations, renewals, and future cashflow.",
    outcome: "Predictable repeat revenue with date-by-date customer drill-downs.",
  },
  {
    icon: Star,
    title: "4. Google Maps Visibility & Zero-Gating Reviews",
    what: "Day-after check-in calls, equal Google review invites for every patient, private front-desk recovery alerts, and weekly AI Visibility Radar.",
    why: "Policy-violating gating risks Maps listing suspension while blind workflows miss recovering unhappy patients privately.",
    outcome: "Consistent Google review velocity, stronger local Maps & AI visibility, and zero gating risk.",
  },
  {
    icon: Mail,
    title: "5. Patient Portal, Consultation MOM & Digital Records",
    what: "3D AI Companion (/patient), multilingual doctor–patient Consultation MOM + transcript toggle, Digital Rx vault, and custom-domain email.",
    why: "Patients forget dosages or verbal advice and clinics waste hours answering routine report or schedule queries.",
    outcome: "Fewer routine calls, clearer patient follow-through, and stronger long-term retention.",
  },
  {
    icon: CreditCard,
    title: "6. Razorpay / Cashfree Payments, GST & Zero-Trust Security",
    what: "Per-service Pay-at-Location or UPI deposit links (/pay/[token]), prepaid AI wallet metering, 18% GST invoices, TRAI DND & DPDP security.",
    why: "High-value no-shows, manual invoicing, and webhook/bot abuse erode margins.",
    outcome: "Instant UPI collection, predictable AI spend, and enterprise-grade privacy.",
  },
  {
    icon: Brain,
    title: "7. Weekly Human-Approved Voice & Prompt Audit",
    what: "Weekly call and chat audits surface missed phonetic doctor names, fee gaps, and escalation triggers for 1-click clinic admin approval.",
    why: "Static bots repeat phrasing mistakes until your team reviews what real callers asked.",
    outcome: "Higher booking accuracy and fewer transfers without black-box model claims.",
  },
  {
    icon: BarChart3,
    title: "8. Executive Analytical Dashboard & AI Copilot",
    what: "Real-time conversion funnel, staff/doctor utilization, queue delay tracking, AI operations copilot, and 30/60/90-day forward revenue forecasting.",
    why: "Owners shouldn't fly blind on missed revenue, wait times, or upcoming follow-up cashflow.",
    outcome: "Instant operational visibility down to individual dates, doctors, and customers.",
  },
];

export function PlatformPillarsSection() {
  return (
    <section id="platform-pillars" className="py-20 px-6 bg-slate-50 border-y border-slate-100">
      <div className="max-w-7xl mx-auto">
        <div className="max-w-3xl mx-auto text-center">
          <span className="inline-flex items-center rounded-full bg-[#087fb9]/10 px-3 py-1 text-[11px] font-bold uppercase tracking-widest text-[#087fb9]">
            COMPLETE 8-PILLAR PLATFORM
          </span>
          <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            Everything Synthycon Offers — Built for Clinics, Retail &amp; Service Brands
          </h2>
          <p className="mt-3 text-base text-slate-600">
            One unified operating system combining Voice AI, WhatsApp, Email, Customer Portal, Google Growth, and Payments—tailored per vertical.
          </p>
        </div>

        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {PLATFORM_PILLARS.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col justify-between hover:border-[#087fb9]/40 transition"
              >
                <div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#087fb9]/10 text-[#087fb9]">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-lg font-bold text-slate-900">{item.title}</h3>
                  <div className="mt-3 space-y-2 text-xs sm:text-sm text-slate-600">
                    <p>
                      <strong className="text-slate-900">What:</strong> {item.what}
                    </p>
                    <p>
                      <strong className="text-slate-900">Why:</strong> {item.why}
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
                  <span>
                    <strong>Outcome:</strong> {item.outcome}
                  </span>
                </div>
              </article>
            );
          })}
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <Link
            href="/clinics"
            className="inline-flex items-center gap-2 rounded-xl bg-[#071426] px-6 py-3 text-sm font-semibold text-white hover:bg-slate-800 transition"
          >
            Explore Healthcare &amp; Clinic Suite <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/solutions/ai-voice-receptionist"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-100 transition"
          >
            AI Voice Receptionist
          </Link>
        </div>
      </div>
    </section>
  );
}
