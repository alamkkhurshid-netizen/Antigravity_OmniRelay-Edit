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
  EcosystemTrustStrip,
  FooterSection,
} from "@/components/landing";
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

const homeGraph = graph([
  {
    "@type": "Organization",
    "@id": ORG_ID,
    name: "Synthycon",
    legalName: "Synthycon",
    alternateName: ["Synthycon Health", "Synthycon AI"],
    url: SITE,
    logo: {
      "@type": "ImageObject",
      "@id": `${SITE}/#logo`,
      url: `${SITE}/omnirelay-app-icon-v4.png`,
      width: 512,
      height: 512,
      caption: "Synthycon",
    },
    image: ref(`${SITE}/#logo`),
    description:
      "Synthycon builds AI front-desk automation and Connected Healthcare Network software for Indian clinics, hospitals, and diagnostic centres: a multilingual voice receptionist, WhatsApp appointment booking, Care Pass PWA, and automated follow-ups.",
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
    knowsAbout: [
      "AI voice receptionist",
      "WhatsApp appointment booking",
      "Connected Healthcare Network",
      "patient follow-up automation",
      "outpatient department queue management",
      "multilingual conversational AI",
    ],
    sameAs: [
      SITE,
      "https://care.synthycon.com",
      "https://github.com/alamkkhurshid-netizen",
    ],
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
    description: "AI voice receptionist, WhatsApp booking, and Connected Healthcare Network OS.",
    publisher: ref(ORG_ID),
    inLanguage: "en-IN",
  },
  {
    "@type": "WebPage",
    "@id": `${SITE}/#webpage`,
    url: SITE,
    name: "Synthycon — AI Voice Receptionist, WhatsApp Flow & Multi-Vertical CRM",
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
      "Multi-vertical AI Voice Receptionist, WhatsApp appointment booking, Connected Healthcare Network (DOC-ID / CLN-ID / PAT-ID), and Patient Care Pass PWA.",
    offers: inrOffer("399", "Clinic CRM Starter"),
  },
]);

export default function Home() {
  return (
    <main className="min-h-screen bg-white text-slate-900 font-sans selection:bg-[#087fb9]/20 selection:text-[#087fb9]">
      <JsonLd data={homeGraph} />
      <Navigation />
      <HeroSection />
      <EcosystemTrustStrip />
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
