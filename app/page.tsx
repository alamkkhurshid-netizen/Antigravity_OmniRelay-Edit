import {
  EditorialNavbar,
  EditorialHero,
  ProductExperienceSection,
  CapabilitiesGridSection,
  VerticalsShowcaseSection,
  CarePassEditorialSection,
  ExecutiveTeamSection,
  HowItWorksSection,
  TrustAndStackSection,
  FinalCtaBand,
} from "@/components/landing/home-editorial";
import { FooterSection } from "@/components/landing";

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
    {
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "What is Synthycon Voice & Flow for clinics?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Synthycon is an AI voice receptionist, WhatsApp appointment booking, and follow-up automation platform built for Indian clinics and hospitals.",
          },
        },
        {
          "@type": "Question",
          name: "Does Synthycon support Hindi, Bengali, and English voice calls?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Yes. Synthycon Voice answers calls 24/7 in Indian English, Hindi, Bengali, and regional languages, booking directly into each doctor's live calendar.",
          },
        },
        {
          "@type": "Question",
          name: "How does Synthycon handle vaccination and 1-month follow-up reminders?",
          acceptedAnswer: {
            "@type": "Answer",
            text: "Doctors schedule revisits or vaccinations in the patient profile, and Synthycon automatically checks doctor availability, leaves, and holidays to call or message patients with Express Booking.",
          },
        },
      ],
    },
  ],
};

export default function Home() {
  return (
    <main className="min-h-screen bg-[#FAF7F2] text-[#0B1F3A] font-sans selection:bg-[#F97316]/20 selection:text-[#0B1F3A]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd) }}
      />
      <EditorialNavbar />
      <EditorialHero />
      <ProductExperienceSection />
      <CapabilitiesGridSection />
      <VerticalsShowcaseSection />
      <CarePassEditorialSection />
      <ExecutiveTeamSection />
      <HowItWorksSection />
      <TrustAndStackSection />
      <FinalCtaBand />
      <FooterSection />
    </main>
  );
}
