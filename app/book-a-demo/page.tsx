import type { Metadata } from "next";
import { Navbar, SiteFooter } from "@/components/ringg-home";
import { DemoContactForm } from "@/components/ringg-home/DemoContactForm";
import { breadcrumb, webPage, graph, JsonLd } from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: "Book a Demo — Contact Synthycon Solutions",
  description:
    "Reach out directly, send your inquiry on WhatsApp (+91 93304 83304), or book a Google Meet or Zoom walkthrough for Synthycon Voice, WhatsApp & Care Pass.",
  alternates: {
    canonical: "/book-a-demo",
  },
  openGraph: {
    title: "Book a Demo — Synthycon",
    description:
      "Direct contact form, WhatsApp desk (+91 93304 83304), and instant Google Meet / Zoom scheduling.",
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

      <main id="main-content" className="flex-1 py-12 sm:py-16 px-4 sm:px-6 lg:px-8">
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="text-center max-w-2xl mx-auto space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#0F766E]">
              Live Walkthrough · Direct or Video
            </div>
            <h1 className="text-3xl sm:text-[42px] font-semibold tracking-[-0.03em] leading-[1.12] text-gray-950">
              See Synthycon recover missed calls on your workflow.
            </h1>
            <p className="text-sm sm:text-base text-gray-600 leading-relaxed">
              Submit directly, send straight to{" "}
              <a
                href="https://wa.me/919330483304?text=Hi%20Synthycon%20Team%2C%20I%20would%20like%20to%20book%20a%20live%20demo."
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#0F766E] hover:underline"
              >
                WhatsApp (+91 93304 83304)
              </a>
              , email{" "}
              <a
                href="mailto:connect@synthycon.com"
                className="font-semibold text-[#4F46E5] hover:underline"
              >
                connect@synthycon.com
              </a>
              , or schedule a Google Meet / Zoom slot right after submitting.
            </p>
          </div>

          <DemoContactForm source="book_a_demo_page" />
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
