import type { Metadata } from "next";
import { CheckCircle2, MessageCircle, ShieldCheck, Video } from "lucide-react";
import { Navbar, SiteFooter } from "@/components/ringg-home";
import { DemoContactForm } from "@/components/ringg-home/DemoContactForm";
import { SITE, breadcrumb, webPage, graph, JsonLd } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "Book a Demo — Live Walkthrough on Google Meet or Zoom",
  description:
    "Schedule a 15-minute live walkthrough of Synthycon Voice, 0% markup WhatsApp booking flows, and Pay-As-You-Go or bundled clinic plans.",
  alternates: {
    canonical: "/book-a-demo",
  },
  openGraph: {
    title: "Book a Demo — Synthycon",
    description:
      "Direct contact, instant WhatsApp desk (+91 93304 83304), or Google Meet / Zoom scheduling.",
    url: "/book-a-demo",
    type: "website",
  },
};

const demoGraph = graph([
  webPage({
    path: "/book-a-demo",
    name: "Book a Demo — Synthycon",
    description:
      "Connect via Direct Submit, WhatsApp (+91 93304 83304), or schedule a Google Meet or Zoom walkthrough.",
  }),
  breadcrumb("/book-a-demo", [{ name: "Home", path: "" }, { name: "Book a Demo" }]),
]);

export default function BookADemoPage() {
  return (
    <div className="min-h-screen bg-[#F8FAFC] text-gray-950 font-sans selection:bg-gray-900 selection:text-white flex flex-col">
      <JsonLd data={demoGraph} />
      <Navbar />

      <main className="flex-1 py-12 sm:py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left Column: Ringg-style concise value framing */}
          <div className="lg:col-span-5 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
              Live Walkthrough · Direct or Video
            </div>

            <h1 className="text-3xl sm:text-[42px] font-semibold tracking-[-0.03em] leading-[1.12] text-gray-950">
              See Synthycon recover missed calls live on your own workflow.
            </h1>

            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              Submit your inquiry directly for rapid callback, message our team right on WhatsApp, or lock in a <strong>Google Meet</strong> or <strong>Zoom Meeting</strong> slot right after sending.
            </p>

            <div className="space-y-3 rounded-2xl border border-gray-200 bg-white p-5 shadow-2xs">
              {[
                "Hear live multilingual voice pickup & instant phrase caching",
                "Walk through 0% Meta markup WhatsApp flows & Care Pass Rx",
                "Compare ₹999 Pay-As-You-Go vs bundled Clinic & Hospital plans",
                "Zero disruption to your existing phone number, HMS, or doctors",
              ].map((line) => (
                <div key={line} className="flex items-start gap-2.5 text-sm text-gray-700">
                  <CheckCircle2 className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
                  <span>{line}</span>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 font-medium">
                <Video className="w-3.5 h-3.5 text-[#4F46E5]" />
                Google Meet &amp; Zoom Ready
              </span>
              <a
                href={`https://wa.me/919330483304?text=${encodeURIComponent(
                  `Hi Synthycon Team, I am visiting ${SITE}/book-a-demo and would like to discuss a demo.`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 font-semibold text-emerald-900 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                WhatsApp +91 93304 83304
              </a>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 py-1.5 font-medium">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0F766E]" />
                DPDP &amp; Mumbai Hosting
              </span>
            </div>
          </div>

          {/* Right Column: Contact Form + Direct Submit + WhatsApp + Meet/Zoom Scheduler */}
          <div className="lg:col-span-7">
            <div className="rounded-3xl border border-gray-200 bg-white p-6 sm:p-8 shadow-xl shadow-slate-900/5">
              <DemoContactForm source="book_a_demo_page" />
            </div>
          </div>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
