import { FooterSection } from "@/components/landing";
import { EditorialNavbar } from "@/components/landing/home-editorial";
import {
  ClinicEditorialHero,
  ClinicIntelligenceGrid,
  ClinicDashboardPreview,
  ClinicPatientJourneySection,
  ClinicCarePassShowcase,
  ClinicEditorialPricing,
  ClinicTrustAndFaqSection,
} from "@/components/clinics/clinics-editorial";
import { CLINIC_FAQS } from "@/lib/clinic-pillars-data";

export const metadata = {
  title: "Synthycon for Clinics & Hospitals — Voice AI, WhatsApp Flow & Growth OS",
  description:
    "Stop losing clinic revenue to missed calls and forgotten follow-ups. 24/7 multilingual AI voice receptionist, WhatsApp booking, vaccination & 1-month recall, Google Maps growth, Razorpay/Cashfree deposits, and GST billing.",
  alternates: {
    canonical: "/clinics",
  },
  openGraph: {
    title: "Synthycon for Clinics & Hospitals — Complete 6-Pillar Clinic OS",
    description:
      "24/7 multilingual AI voice receptionist, calendar-aware OPD booking, follow-up & vaccination reminders, forward revenue forecast, and Google review growth.",
    url: "/clinics",
    type: "website",
  },
};

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");

const clinicFaqJsonLd = [
  {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Synthycon Clinic OS",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    url: `${siteUrl}/clinics`,
    description:
      "24/7 multilingual AI Voice Receptionist, WhatsApp appointment booking, Connected Healthcare Network (DOC-ID / CLN-ID / PAT-ID), Care Pass PWA, and automated follow-ups for clinics and hospitals.",
    offers: {
      "@type": "Offer",
      price: "399",
      priceCurrency: "INR",
    },
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: CLINIC_FAQS.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  },
];

export default function ClinicsPage() {
  return (
    <main className="min-h-screen bg-[#FAF7F2] text-[#0B1F3A] font-sans selection:bg-[#F97316]/20 selection:text-[#0B1F3A]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(clinicFaqJsonLd) }}
      />
      <EditorialNavbar />
      <ClinicEditorialHero />
      <ClinicIntelligenceGrid />
      <ClinicDashboardPreview />
      <ClinicPatientJourneySection />
      <ClinicCarePassShowcase />
      <ClinicEditorialPricing />
      <ClinicTrustAndFaqSection />
      <FooterSection />
    </main>
  );
}
