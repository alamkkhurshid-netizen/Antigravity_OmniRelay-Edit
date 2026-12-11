import type { Metadata } from "next";
import {
  Navigation,
  HeroSection,
  VerticalsSection,
  DeliverablesSection,
  AgenticWorkflowSection,
  ComparisonSection,
  ExecutiveAgentsSection,
  SecuritySection,
  CtaSection,
  FooterSection,
} from "@/components/landing";

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");

export const metadata: Metadata = {
  title: "Synthycon — AI Voice Receptionist, WhatsApp Flow & Multi-Vertical CRM",
  description:
    "Automate inbound calls, WhatsApp bookings, follow-ups, Google review growth, and multi-clinic doctor schedules with Synthycon's AI Operating System.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Synthycon — AI Voice Receptionist, WhatsApp Flow & Multi-Vertical CRM",
    description:
      "24/7 multilingual AI Voice Receptionist, WhatsApp booking automation, Connected Healthcare Network, and Care Pass PWA.",
    url: "/",
    type: "website",
  },
};

const homeJsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "Synthycon",
    url: siteUrl,
    logo: `${siteUrl}/omnirelay-app-icon-v4.png`,
    sameAs: ["https://synthycon.com", "https://care.synthycon.com"],
  },
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Synthycon Operating System",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    url: siteUrl,
    description:
      "Multi-vertical AI Voice Receptionist, WhatsApp appointment booking, Connected Healthcare Network (DOC-ID / CLN-ID / PAT-ID), and Patient Care Pass PWA.",
    offers: {
      "@type": "Offer",
      price: "399",
      priceCurrency: "INR",
    },
  },
];

export default function Home() {
  return (
    <main className="min-h-screen bg-white text-slate-900 font-sans selection:bg-[#087fb9]/20 selection:text-[#087fb9]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd) }}
      />
      <Navigation />
      <HeroSection />
      <VerticalsSection />
      <DeliverablesSection />
      <AgenticWorkflowSection />
      <ComparisonSection />
      <ExecutiveAgentsSection />
      <SecuritySection />
      <CtaSection />
      <FooterSection />
    </main>
  );
}
