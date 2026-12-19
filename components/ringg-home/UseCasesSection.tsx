"use client";

import { useState } from "react";
import {
  CalendarCheck,
  UserCheck,
  ShoppingCart,
  Bell,
  HeartHandshake,
  Star,
  Stethoscope,
  PackageSearch,
  RefreshCw,
  FileText,
  Clock,
  PhoneForwarded,
} from "lucide-react";

type TabKey = "activate" | "retain" | "support";

const USE_CASES: Record<
  TabKey,
  Array<{
    title: string;
    vertical: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
  }>
> = {
  activate: [
    {
      title: "Appointment booking & rescheduling",
      vertical: "Healthcare",
      desc: "Your voice AI agent answers patient enquiries, checks live doctor slots, and confirms the booking right on the call.",
      icon: CalendarCheck,
    },
    {
      title: "Discovery & lead qualification",
      vertical: "Clinics & Services",
      desc: "Maya calls or answers every ad lead, runs qualification in their preferred language, and books high-intent slots.",
      icon: UserCheck,
    },
    {
      title: "Abandoned cart & quote recovery",
      vertical: "E-commerce",
      desc: "Win back dropped carts or service quotes with a timely WhatsApp nudge and instant one-tap checkout confirmation.",
      icon: ShoppingCart,
    },
    {
      title: "Multi-branch consultation intake",
      vertical: "Specialty Hospitals",
      desc: "Route callers cleanly across departments, chambers, and diagnostic centres with zero manual reception transfers.",
      icon: Stethoscope,
    },
    {
      title: "Brochure & tariff auto-dispatch",
      vertical: "All Businesses",
      desc: "Share approved clinic PDF brochures, package fees, and clickable booking cards on WhatsApp right during the call.",
      icon: FileText,
    },
    {
      title: "Instant web-to-call callback",
      vertical: "Lead Conversion",
      desc: "Turn incoming web form or QR scan requests into immediate AI voice conversations before prospects call a competitor.",
      icon: PhoneForwarded,
    },
  ],
  retain: [
    {
      title: "24h & 2h appointment reminders",
      vertical: "Healthcare",
      desc: "Automated voice and WhatsApp reminders confirm attendance ahead of time and offer one-tap slot rescheduling.",
      icon: Bell,
    },
    {
      title: "Post-consultation & Care Pass follow-up",
      vertical: "Clinics",
      desc: "Send printable 2-page prescriptions, pill reminders, and follow-up visit alerts directly to the patient's WhatsApp.",
      icon: HeartHandshake,
    },
    {
      title: "5★ Google review shield",
      vertical: "Local Reputation",
      desc: "Route delighted customers to leave a 5-star Google review while escalating neutral or unhappy feedback privately.",
      icon: Star,
    },
    {
      title: "Seasonal & vaccination recall",
      vertical: "Preventive Care",
      desc: "Re-engage overdue follow-up patients and repeat buyers automatically on approved WhatsApp templates.",
      icon: RefreshCw,
    },
    {
      title: "Re-engagement & reactivation",
      vertical: "Retail & Services",
      desc: "Bring lapsed shoppers or inquiry leads back with personalised voice outreach and direct booking links.",
      icon: ShoppingCart,
    },
    {
      title: "Queue & prep confirmations",
      vertical: "Diagnostics",
      desc: "Confirm fasting instructions or arrival tokens ahead of morning scan and OPD schedules to cut empty slots.",
      icon: Clock,
    },
  ],
  support: [
    {
      title: "OT delay & schedule updates",
      vertical: "Healthcare",
      desc: "Notify affected patients in seconds when a consultant runs late and rebook confirmed slots automatically.",
      icon: Clock,
    },
    {
      title: "Order status & tracking",
      vertical: "E-commerce",
      desc: "Answer delivery, order tracking, and store timing enquiries automatically over voice and WhatsApp chat.",
      icon: PackageSearch,
    },
    {
      title: "L0 reception query containment",
      vertical: "All Businesses",
      desc: "Handle directions, doctor availability, fees, and report readiness questions 24/7 from your verified knowledge base.",
      icon: FileText,
    },
    {
      title: "Urgent escalation & warm handoff",
      vertical: "Safety Boundary",
      desc: "Trigger 108 emergency guidance and alert your human desk instantly whenever urgent or complex clinical cases arise.",
      icon: PhoneForwarded,
    },
    {
      title: "Self-service reschedule & cancel",
      vertical: "Appointment Ops",
      desc: "Let callers modify or cancel bookings over voice or WhatsApp while updating live clinic capacity in real time.",
      icon: CalendarCheck,
    },
    {
      title: "Bilingual & regional support",
      vertical: "Multi-Language",
      desc: "Switch smoothly mid-call across English, Hindi, Bengali, and major Indian regional languages.",
      icon: UserCheck,
    },
  ],
};

export function UseCasesSection() {
  const [tab, setTab] = useState<TabKey>("activate");

  return (
    <section className="bg-white py-20 sm:py-24 px-6 border-b border-gray-100">
      <div className="max-w-6xl mx-auto space-y-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div className="space-y-2 max-w-xl">
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-gray-950">
              Synthycon Voice &amp; Flow for every use case
            </h2>
            <p className="text-base text-gray-500">
              Launch pre-trained reception, reminder, follow-up, and support workflows across every stage of the customer lifecycle.
            </p>
          </div>

          <div className="inline-flex rounded-full border border-gray-200 bg-gray-50 p-1 w-fit">
            {(["activate", "retain", "support"] as const).map((key) => {
              const active = tab === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTab(key)}
                  className={`rounded-full px-5 py-1.5 text-sm font-medium capitalize transition-colors cursor-pointer ${
                    active ? "bg-gray-950 text-white shadow-xs" : "text-gray-600 hover:text-gray-950"
                  }`}
                >
                  {key}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {USE_CASES[tab].map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.title}
                className="rounded-2xl border border-gray-200 bg-white p-6 hover:border-gray-300 transition-colors flex flex-col justify-between space-y-5"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="w-9 h-9 rounded-xl border border-gray-200 bg-gray-50 flex items-center justify-center text-gray-700">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-medium text-gray-600">
                      {card.vertical}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-gray-950">{card.title}</h3>
                  <p className="text-sm text-gray-500 leading-relaxed">{card.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
