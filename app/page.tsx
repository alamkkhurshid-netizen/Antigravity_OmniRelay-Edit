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
    absolute: "Synthycon — AI Voice, WhatsApp & GEO Revenue Engine",
  },
  description:
    "24/7 AI voice agent, 0% markup WhatsApp, Consultation MOM, pediatric vaccines & GEO AI Search Radar—the revenue engine for clinics and service teams.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Synthycon — AI Voice, WhatsApp & GEO Revenue Engine",
    description:
      "24/7 AI voice agent, 0% markup WhatsApp, Consultation MOM, pediatric vaccines & GEO AI Search Radar—the revenue engine for clinics and service teams.",
    url: "/",
    type: "website",
    images: [
      {
        url: "/og-synthycon-home.png",
        width: 1200,
        height: 630,
        alt: "Synthycon — Outcome-Led Revenue Growth Engine with AI Voice Agents, WhatsApp & GEO",
      },
    ],
  },
};

const homeGraph = graph([
  {
    "@type": "Organization",
    "@id": ORG_ID,
    name: "Synthycon",
    legalName: "THERASYNERGY BIOMEDEX LLP",
    identifier: "LLPIN: ACJ-4420",
    parentOrganization: {
      "@type": "Organization",
      name: "THERASYNERGY BIOMEDEX LLP",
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
      "Synthycon builds multilingual AI voice agents (Maya on the Myna Voice Engine), 0% markup WhatsApp automation, consultation MOM transcripts, pediatric vaccination tracking, Care Pass, and GEO AI visibility systems.",
    foundingDate: "2026",
    founder: ref(FOUNDER_ID),
    address: {
      "@type": "PostalAddress",
      streetAddress: "Gandhi Nagar Kolkata, Panihati",
      addressLocality: "Kolkata",
      addressRegion: "West Bengal",
      postalCode: "700114",
      addressCountry: "IN",
    },
    areaServed: [
      { "@type": "Country", name: "India" },
      { "@type": "Country", name: "United Arab Emirates" },
      { "@type": "Country", name: "United Kingdom" },
      { "@type": "Country", name: "United States" },
      { "@type": "Country", name: "Singapore" },
      { "@type": "Country", name: "Bangladesh" },
    ],
    knowsLanguage: ["en-IN", "hi-IN", "bn-IN", "ta-IN", "te-IN", "mr-IN", "kn-IN", "gu-IN", "ar"],
    knowsAbout: [
      "AI Voice Agent",
      "Voice & WhatsApp Business Automation",
      "Healthcare Automation",
      "IVF & Fertility Patient Communication",
      "Dental Implant Clinic Booking Automation",
      "Diagnostic & MRI Centre Scheduling",
      "0% Markup Meta WhatsApp Cloud API",
      "Generative Engine Optimization (GEO)",
      "DPDP Act 2023 Healthcare Data Compliance",
    ],
    contactPoint: [
      {
        "@type": "ContactPoint",
        telephone: "+91-93304-83304",
        email: "connect@synthycon.com",
        contactType: "sales",
        areaServed: ["IN", "AE", "GB", "US", "SG", "BD"],
        availableLanguage: ["English", "Hindi", "Bengali"],
      },
      {
        "@type": "ContactPoint",
        email: "support@synthycon.com",
        contactType: "customer support",
        availableLanguage: ["English", "Hindi", "Bengali"],
      },
    ],
    sameAs: [
      SITE,
      "https://care.synthycon.com",
      "https://www.linkedin.com/company/144209700/",
      "https://x.com/synthycon",
      "https://github.com/Synthycon",
    ],
  },
  {
    "@type": "Person",
    "@id": FOUNDER_ID,
    name: "Khurshid Alam",
    jobTitle: "Founder",
    worksFor: ref(ORG_ID),
    url: `${SITE}/about`,
    image: `${SITE}/og-synthycon-home.png`,
    sameAs: [`${SITE}/about`, `${SITE}/contact`],
  },
  {
    "@type": "WebSite",
    "@id": SITE_ID,
    url: SITE,
    name: "Synthycon",
    description: "Outcome-led revenue engine combining AI voice agents, 0% markup WhatsApp automation, Consultation MOM, immunization & GEO AI visibility.",
    publisher: ref(ORG_ID),
    inLanguage: "en-IN",
    potentialAction: {
      "@type": "SearchAction",
      target: `${SITE}/clinics?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
    sameAs: ["https://care.synthycon.com"],
  },
  {
    "@type": "WebPage",
    "@id": `${SITE}/#webpage`,
    url: SITE,
    name: "Synthycon — AI Voice, WhatsApp & GEO Revenue Engine",
    isPartOf: ref(SITE_ID),
    about: ref(ORG_ID),
    primaryImageOfPage: ref(`${SITE}/#logo`),
    datePublished: "2026-06-01",
    dateModified: "2026-12-25",
    inLanguage: "en-IN",
  },
  {
    "@type": "SoftwareApplication",
    "@id": SOFTWARE_ID,
    name: "Synthycon Revenue Engine",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    url: SITE,
    screenshot: `${SITE}/og-synthycon-home.png`,
    publisher: ref(ORG_ID),
    description:
      "Outcome-led revenue engine combining multilingual AI Voice Agents, 0% Markup WhatsApp Automation, Consultation MOM, Immunization Tracking, Care Pass 3D Companion, and GEO AI Visibility Radar.",
    offers: inrOffer("399", "Starter Revenue Engine"),
    hasOfferCatalog: {
      "@type": "OfferCatalog",
      name: "Synthycon Automation Solutions",
      itemListElement: [
        { "@type": "Offer", itemOffered: { "@type": "Service", name: "AI Voice Agent", url: `${SITE}/solutions/ai-voice-agent` } },
        { "@type": "Offer", itemOffered: { "@type": "Service", name: "0% Markup WhatsApp Business Automation", url: `${SITE}/solutions/whatsapp-business-automation` } },
        { "@type": "Offer", itemOffered: { "@type": "Service", name: "Healthcare & Clinic Automation", url: `${SITE}/solutions/healthcare-automation` } },
        { "@type": "Offer", itemOffered: { "@type": "Service", name: "IVF & Fertility Clinic Automation", url: `${SITE}/solutions/ivf-fertility-automation` } },
        { "@type": "Offer", itemOffered: { "@type": "Service", name: "Dental & Implant Clinic Automation", url: `${SITE}/solutions/dental-clinic-automation` } },
        { "@type": "Offer", itemOffered: { "@type": "Service", name: "Diagnostic & MRI Centre Automation", url: `${SITE}/solutions/diagnostic-lab-automation` } },
        { "@type": "Offer", itemOffered: { "@type": "Service", name: "GEO & AI Search Visibility Engine", url: `${SITE}/solutions/geo-ai-visibility` } },
      ],
    },
  },
  {
    "@type": "FAQPage",
    "@id": `${SITE}/#faq`,
    mainEntity: [
      {
        "@type": "Question",
        name: "What is Synthycon?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Synthycon is a unified AI voice agent, 0% markup WhatsApp automation, and workflow operating system (Synthycon Voice, Synthycon Flow, and Care Pass) built for IVF centres, dental chains, diagnostic labs, hospitals, and multi-location service businesses.",
        },
      },
      {
        "@type": "Question",
        name: "Which languages does Synthycon's AI Voice Agent support?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Maya speaks natural Indian English, Hindi/Hinglish, and Bengali/Banglish live out of the box—and additional regional Indian or international language packs can be configured per clinic on request.",
        },
      },
      {
        "@type": "Question",
        name: "Do you charge any markup on WhatsApp Business API messages?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "No. Synthycon charges 0% WhatsApp API markup — you connect your official Meta WhatsApp Business Account directly and pay Meta's standard rates with zero platform surcharge.",
        },
      },
      {
        "@type": "Question",
        name: "Does Synthycon work for IVF clinics, dental chains, and non-medical businesses?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Yes. Synthycon offers specialized workflows for IVF & fertility clinics, dental implant centres, diagnostic imaging chains, and pediatric vaccination clinics alongside horizontal AI voice agent and WhatsApp automation for hospitality, retail, and service teams.",
        },
      },
      {
        "@type": "Question",
        name: "How does Synthycon improve Google Maps and AI search visibility (GEO)?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Synthycon syncs live specialist schedules and prep guides into SSR Schema.org entity pages, tracks clinic citations across ChatGPT Search, Google Gemini, and Perplexity, and prompts verified post-visit Google reviews with zero-PHI reply guardrails.",
        },
      },
      {
        "@type": "Question",
        name: "What happens when a caller has a medical emergency?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "Emergencies bypass the booking agent immediately. Maya stops booking, instructs the caller to dial 108, and transfers to your clinic desk right away. Synthycon never assesses symptoms, advises, or triages.",
        },
      },
      {
        "@type": "Question",
        name: "Is Synthycon a medical device under CDSCO rules?",
        acceptedAnswer: {
          "@type": "Answer",
          text: "No. Synthycon handles administrative workflows—appointment booking, reminders, consultation MOM transcription for doctor review, vaccination follow-ups, and reception operations. It does not diagnose, triage, interpret reports, or recommend treatment.",
        },
      },
    ],
  },
]);

export default function Home() {
  return (
    <div className="min-h-screen bg-white text-gray-950 font-sans selection:bg-gray-900 selection:text-white flex flex-col">
      <SynthyconSplash />
      <JsonLd data={homeGraph} />
      <Navbar />
      <main id="main-content" className="flex-1">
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
