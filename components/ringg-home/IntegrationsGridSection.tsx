import {
  FileSpreadsheet,
  Webhook,
  ShoppingBag,
  Calendar,
  FileText,
  CreditCard,
  MessageCircle,
  Sparkles,
  Building2,
  Star,
  Database,
  Globe,
} from "lucide-react";

const ORCHESTRATED_APPS = [
  {
    name: "WhatsApp Cloud API",
    desc: "Send booking cards and reminders at 0% markup.",
    icon: MessageCircle,
    accent: "bg-emerald-50 text-emerald-600 border-emerald-100",
  },
  {
    name: "Google Calendar",
    desc: "Book and update live doctor slots on call.",
    icon: Calendar,
    accent: "bg-blue-50 text-blue-600 border-blue-100",
  },
  {
    name: "Meta Ads & CAPI",
    desc: "Sync verified bookings back to optimise ad spend.",
    icon: Sparkles,
    accent: "bg-indigo-50 text-indigo-600 border-indigo-100",
  },
  {
    name: "Google Business Reviews",
    desc: "Route happy visits cleanly to 5★ public reviews.",
    icon: Star,
    accent: "bg-amber-50 text-amber-600 border-amber-100",
  },
  {
    name: "Razorpay & Cashfree",
    desc: "Collect booking deposits and GST invoices.",
    icon: CreditCard,
    accent: "bg-sky-50 text-sky-600 border-sky-100",
  },
  {
    name: "PDF & Knowledge RAG",
    desc: "Answer enquiries directly from uploaded tariffs.",
    icon: FileText,
    accent: "bg-slate-100 text-slate-700 border-slate-200",
  },
  {
    name: "Google Sheets",
    desc: "Export daily rosters and post-call summaries.",
    icon: FileSpreadsheet,
    accent: "bg-emerald-50 text-emerald-700 border-emerald-100",
  },
  {
    name: "Typeform & Web Leads",
    desc: "Turn incoming form leads into instant calls.",
    icon: Globe,
    accent: "bg-zinc-100 text-zinc-800 border-zinc-200",
  },
  {
    name: "Shopify & Storefronts",
    desc: "Recover abandoned carts and track orders by voice.",
    icon: ShoppingBag,
    accent: "bg-lime-50 text-lime-700 border-lime-100",
  },
  {
    name: "Hospital HMS & CRMs",
    desc: "Plug front-desk automation on top via REST API.",
    icon: Building2,
    accent: "bg-cyan-50 text-cyan-700 border-cyan-100",
  },
  {
    name: "Patient Care Pass PWA",
    desc: "Sync 2-page Digital Rx and pill alarms instantly.",
    icon: Database,
    accent: "bg-teal-50 text-teal-700 border-teal-100",
  },
  {
    name: "Custom Webhooks",
    desc: "Trigger calls or push transcripts anywhere via JSON.",
    icon: Webhook,
    accent: "bg-orange-50 text-orange-600 border-orange-100",
  },
];

export function IntegrationsGridSection() {
  return (
    <section className="bg-white py-20 sm:py-28 px-6 border-b border-gray-100">
      <div className="max-w-5xl mx-auto space-y-14">
        <div className="text-center max-w-2xl mx-auto">
          <h2 className="text-3xl sm:text-5xl font-semibold tracking-[-0.025em] leading-[1.12] text-gray-950">
            One intelligent layer
            <br />
            to orchestrate all your apps.
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {ORCHESTRATED_APPS.map((app) => {
            const Icon = app.icon;
            return (
              <div
                key={app.name}
                className="rounded-2xl border border-gray-200/90 bg-white p-5 hover:border-gray-300 transition-colors space-y-3"
              >
                <div
                  className={`w-9 h-9 rounded-lg border flex items-center justify-center ${app.accent}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-gray-950">{app.name}</h3>
                  <p className="text-xs text-gray-500 leading-relaxed">{app.desc}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
