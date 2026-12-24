import type { Metadata } from "next";
import Link from "next/link";
import { Building2, Mail, MapPin, Phone, ShieldCheck, ArrowRight } from "lucide-react";
import { Navbar, SiteFooter, DemoContactForm } from "@/components/ringg-home";
import { graph, orgStub, webPage, breadcrumb, JsonLd } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "Contact Synthycon — THERASYNERGY BIOMEDEX LLP",
  description:
    "Contact Synthycon (THERASYNERGY BIOMEDEX LLP, LLPIN ACJ-4420) in Kolkata. Book a live walk-through, verify corporate registration, or reach clinic onboarding support.",
  alternates: {
    canonical: "/contact",
  },
};

const contactGraph = graph([
  orgStub(),
  webPage({
    path: "/contact",
    name: "Contact & Corporate Identity — Synthycon",
    description:
      "Official contact details, corporate registration (THERASYNERGY BIOMEDEX LLP), and sales scheduling for Synthycon.",
  }),
  breadcrumb("/contact", [{ name: "Home", path: "" }, { name: "Contact" }]),
]);

export default function ContactPage() {
  return (
    <div className="min-h-screen bg-white text-gray-950 font-sans flex flex-col">
      <JsonLd data={contactGraph} />
      <Navbar />

      <main className="flex-1">
        <section className="bg-[#071426] text-white py-14 sm:py-18 px-4 sm:px-6 lg:px-8 border-b border-slate-800">
          <div className="max-w-5xl mx-auto space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-[0.14em] text-teal-200">
              Official Contact &amp; Corporate Identity
            </span>
            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-tight">
              Reach Synthycon &amp; THERASYNERGY BIOMEDEX LLP
            </h1>
            <p className="text-sm sm:text-base text-slate-300 max-w-2xl leading-relaxed">
              Direct phone, email, registered office details, and statutory registrations—so hospital finance and procurement teams can verify us before onboarding.
            </p>
          </div>
        </section>

        <section className="py-12 sm:py-16 px-4 sm:px-6 lg:px-8 bg-[#F8FAFC] border-b border-gray-200/80">
          <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-4 shadow-2xs">
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-700">
                <Building2 className="w-4 h-4" />
                Registered Legal Entity
              </div>
              <h2 className="text-xl font-semibold text-gray-950">THERASYNERGY BIOMEDEX LLP</h2>
              <dl className="space-y-2.5 text-sm text-gray-700">
                <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-2">
                  <dt className="text-gray-500">LLPIN (MCA Form 16)</dt>
                  <dd className="font-mono font-semibold text-gray-950">ACJ-4420</dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-2">
                  <dt className="text-gray-500">GSTIN</dt>
                  <dd className="font-mono font-semibold text-gray-950">19AAWFT8498B1Z8</dd>
                </div>
                <div className="flex items-start justify-between gap-4 border-b border-gray-100 pb-2">
                  <dt className="text-gray-500">MSME Udyam</dt>
                  <dd className="font-mono font-semibold text-gray-950">UDYAM-WB-14-0153169</dd>
                </div>
                <div className="flex items-start gap-2.5 pt-1">
                  <MapPin className="w-4 h-4 text-teal-700 shrink-0 mt-1" />
                  <div>
                    <div className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                      Registered Office
                    </div>
                    <div className="text-sm text-gray-800">
                      Gandhi Nagar Kolkata, Panihati, North 24 Parganas, Kolkata – 700114, West Bengal, India
                    </div>
                  </div>
                </div>
              </dl>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-6 space-y-5 shadow-2xs flex flex-col justify-between">
              <div className="space-y-4">
                <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-700">
                  <Phone className="w-4 h-4" />
                  Direct Desk &amp; Onboarding
                </div>
                <h2 className="text-xl font-semibold text-gray-950">Sales, Clinic Onboarding &amp; Support</h2>
                <div className="space-y-3 text-sm">
                  <div className="flex items-center gap-3">
                    <Phone className="w-4 h-4 text-teal-700 shrink-0" />
                    <div>
                      <div className="text-xs text-gray-500">Phone &amp; WhatsApp Desk</div>
                      <a href="tel:+919330483304" className="font-semibold text-gray-950 hover:text-teal-700">
                        +91 93304 83304
                      </a>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Mail className="w-4 h-4 text-indigo-700 shrink-0" />
                    <div>
                      <div className="text-xs text-gray-500">Sales, Demos &amp; Partnerships</div>
                      <a href="mailto:connect@synthycon.com" className="font-semibold text-gray-950 hover:text-indigo-700">
                        connect@synthycon.com
                      </a>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <ShieldCheck className="w-4 h-4 text-slate-700 shrink-0" />
                    <div>
                      <div className="text-xs text-gray-500">Privacy, DPDP &amp; Clinic Support</div>
                      <a href="mailto:support@synthycon.com" className="font-semibold text-gray-950 hover:text-teal-700">
                        support@synthycon.com
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <Link
                  href="/book-a-demo"
                  className="inline-flex items-center gap-2 rounded-full bg-[#4F46E5] hover:bg-[#4338CA] px-5 py-2.5 text-xs font-semibold text-white transition-colors"
                >
                  Schedule Call or Demo
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                <Link
                  href="/security"
                  className="inline-flex items-center rounded-full border border-gray-300 bg-white hover:bg-gray-50 px-4 py-2.5 text-xs font-semibold text-gray-800 transition-colors"
                >
                  View Security Disclosures
                </Link>
              </div>
            </div>
          </div>
        </section>

        <section className="py-12 px-4 sm:px-6 lg:px-8 bg-white">
          <div className="max-w-4xl mx-auto">
            <DemoContactForm />
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
