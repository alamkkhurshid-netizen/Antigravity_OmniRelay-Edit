import type { Metadata } from "next";
import {
  Navbar,
  SynthyconSplash,
  HeroSection,
  UseCasesSection,
  GlobalHealthcareReadySection,
  RevenueLeakRealitySection,
  CareContinuumSection,
  TechStackSection,
  IntegrationsGridSection,
  WorkflowAndChannelsSection,
  SecuritySection,
  CtaFaqFooterSection,
} from "@/components/ringg-home";
import {
  SITE,
  ORG_ID,
  SITE_ID,
  SOFTWARE_ID,
  FOUNDER_ID,
  graph,
  ref,
  inrOffer,
  JsonLd,
} from "@/lib/seo/jsonld";

export const metadata: Metadata = {
  title: {
    absolute: "Synthycon — AI Voice & WhatsApp Revenue Engine",
  },
  description:
    "Recover missed calls and empty slots with 24/7 AI voice reception, 0% markup WhatsApp journeys, and Care Pass for clinics and service teams.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Synthycon — AI Voice & WhatsApp Revenue Engine",
    description:
      "Recover missed calls and empty slots with 24/7 AI voice reception, 0% markup WhatsApp journeys, and Care Pass.",
    url: "/",
    type: "website",
    images: [
      {
        url: "/og-synthycon-home.png",
        width: 1200,
        height: 630,
        alt: "Synthycon — AI Voice & WhatsApp Revenue Growth Engine",
      },
    ],
  },
};

const homeGraph = graph([
  {
    "@type": "Organization",
    "@id": ORG_ID,
    name: "Synthycon",
    legalName: "Synthycon (A Therasynergy Biomedex Company)",
    parentOrganization: {
      "@type": "Organization",
      name: "Therasynergy Biomedex",
    },
    url: SITE,
    logo: {
      "@type": "ImageObject",
      "@id": `${SITE}/#logo`,
      url: `${SITE}/synthycon-icon-512.png`,
      width: 512,
      height: 512,
      caption: "Synthycon",
    },
    image: ref(`${SITE}/#logo`),
    description:
      "Synthycon builds multilingual AI voice agents, WhatsApp automation, live calendar booking, and clinic operations software.",
    foundingDate: "2026",
    founder: ref(FOUNDER_ID),
    address: {
      "@type": "PostalAddress",
      addressLocality: "Kolkata",
      addressRegion: "West Bengal",
      addressCountry: "IN",
    },
    areaServed: [{ "@type": "Country", name: "India" }],
    knowsLanguage: ["en-IN", "hi-IN", "bn-IN"],
    sameAs: [SITE, "https://care.synthycon.com"],
  },
  {
    "@type": "Person",
    "@id": FOUNDER_ID,
    name: "Khurshid Alam",
    jobTitle: "Founder",
    worksFor: ref(ORG_ID),
    url: `${SITE}/about`,
  },
  {
    "@type": "WebSite",
    "@id": SITE_ID,
    url: SITE,
    name: "Synthycon",
    description: "AI voice & WhatsApp agents for clinics and service teams.",
    publisher: ref(ORG_ID),
    inLanguage: "en-IN",
  },
  {
    "@type": "WebPage",
    "@id": `${SITE}/#webpage`,
    url: SITE,
    name: "Synthycon — AI Voice & WhatsApp Agents That Deliver Outcomes",
    isPartOf: ref(SITE_ID),
    about: ref(ORG_ID),
    primaryImageOfPage: ref(`${SITE}/#logo`),
    inLanguage: "en-IN",
  },
  {
    "@type": "SoftwareApplication",
    "@id": SOFTWARE_ID,
    name: "Synthycon Operating System",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    url: SITE,
    publisher: ref(ORG_ID),
    description:
      "Multilingual AI Voice Agents, Zero-Markup WhatsApp Automation, Connected Calendar Booking, and Patient Care Pass.",
    offers: inrOffer("399", "Clinic CRM Starter"),
  },
]);

export default function Home() {
  return (
    <div className="min-h-screen bg-white text-gray-950 font-sans selection:bg-gray-900 selection:text-white flex flex-col">
      <SynthyconSplash />
      <JsonLd data={homeGraph} />
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <RevenueLeakRealitySection />
        <UseCasesSection />
        <GlobalHealthcareReadySection />
        <CareContinuumSection />
        <TechStackSection />
        <IntegrationsGridSection />
        <WorkflowAndChannelsSection />
        <SecuritySection />
        <CtaFaqFooterSection />
      </main>
    </div>
  );
}
