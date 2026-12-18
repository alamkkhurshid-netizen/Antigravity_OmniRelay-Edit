import Link from "next/link";
import { ArrowRight, Building2, Check, Store, Stethoscope } from "lucide-react";

const VERTICALS = [
  {
    icon: Stethoscope,
    tag: "Flagship Vertical",
    title: "Clinics & Hospitals",
    href: "/clinics",
    cta: "Explore Clinic OS",
    desc: "24/7 multilingual AI voice receptionist, calendar-aware OPD scheduling, 2-Page Digital Rx, ₹0 Care Pass PWA, and 5★ review shield.",
    bullets: [
      "Zero missed calls & unlimited doctors included",
      "24h/2h reminders & auto no-show recovery",
      "12-month complimentary patient Care Pass",
    ],
    featured: true,
  },
  {
    icon: Building2,
    tag: "Hospitality",
    title: "Hotels & Restaurants",
    href: "/login?mode=signup",
    cta: "Customize Hospitality Flow",
    desc: "Handle table reservations, room availability inquiries, instant WhatsApp confirmations, and guest feedback loops automatically.",
    bullets: [
      "Bilingual reservation & concierge voice AI",
      "Instant WhatsApp confirmation & directions",
      "Post-dining & stay sentiment protection",
    ],
    featured: false,
  },
  {
    icon: Store,
    tag: "Commerce & Service",
    title: "Retail, Salons & D2C",
    href: "/login?mode=signup",
    cta: "Customize Retail Flow",
    desc: "Automate order lookups, appointment bookings, catalog Q&A, abandoned-cart nudges, and repeat customer broadcasts cleanly.",
    bullets: [
      "Live catalog & stock Q&A via RAG",
      "WhatsApp order updates at 0% markup",
      "Unified multi-branch team inbox",
    ],
    featured: false,
  },
];

export function VerticalsSection() {
  return (
    <section id="platform" className="py-16 lg:py-20 bg-white">
      <div className="max-w-7xl mx-auto px-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-10">
          <div>
            <span className="text-[11px] font-bold text-[#087fb9] tracking-widest uppercase block mb-2">
              Multi-Vertical Engine
            </span>
            <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-[#071426] leading-tight">
              One operating layer. Tuned for your domain.
            </h2>
          </div>
          <p className="text-sm text-slate-600 max-w-md leading-relaxed">
            Every workspace ships with vertical-specific voice prompts, calendar/order tools, and
            strict PostgreSQL tenant isolation.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-6">
          {VERTICALS.map((v) => {
            const Icon = v.icon;
            return (
              <article
                key={v.title}
                className={`group flex flex-col justify-between rounded-3xl p-6 border transition-all duration-300 ${
                  v.featured
                    ? "bg-[#071426] text-white border-[#071426] shadow-xl"
                    : "bg-[#F8FAFC] text-[#071426] border-slate-200/80 hover:bg-white hover:border-[#087fb9]/40 hover:shadow-md"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-3 mb-5">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                        v.featured
                          ? "bg-white/10 text-[#18bfc5] border border-white/15"
                          : "bg-white text-[#087fb9] border border-slate-200 shadow-xs"
                      }`}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        v.featured
                          ? "bg-[#F97316]/20 text-[#FB923C] border border-[#F97316]/30"
                          : "bg-white text-slate-600 border border-slate-200"
                      }`}
                    >
                      {v.tag}
                    </span>
                  </div>

                  <h3 className="text-xl font-bold tracking-tight mb-2">{v.title}</h3>
                  <p
                    className={`text-sm leading-relaxed mb-5 ${
                      v.featured ? "text-slate-300" : "text-slate-600"
                    }`}
                  >
                    {v.desc}
                  </p>

                  <ul className="space-y-2 mb-6">
                    {v.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2 text-xs">
                        <Check
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            v.featured ? "text-[#18bfc5]" : "text-emerald-600"
                          }`}
                        />
                        <span className={v.featured ? "text-slate-200" : "text-slate-700"}>
                          {b}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href={v.href}
                  className={`inline-flex items-center gap-2 text-xs font-bold pt-4 border-t transition-colors ${
                    v.featured
                      ? "border-white/10 text-[#FB923C] hover:text-white"
                      : "border-slate-200/80 text-[#087fb9] hover:text-[#071426]"
                  }`}
                >
                  <span>{v.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                </Link>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
