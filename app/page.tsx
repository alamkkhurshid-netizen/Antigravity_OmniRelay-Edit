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

const homeJsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: "Synthycon",
      url: siteUrl,
      logo: `${siteUrl}/omnirelay-app-icon-v4.png`,
      description:
        "Agentic AI Voice Receptionist, WhatsApp Flow, appointment scheduling, and patient follow-up automation for Indian clinics and hospitals.",
    },
    {
      "@type": "SoftwareApplication",
      name: "Synthycon Voice & Flow",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      url: siteUrl,
      offers: {
        "@type": "Offer",
        priceCurrency: "INR",
        price: "0",
      },
    },
  ],
};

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
