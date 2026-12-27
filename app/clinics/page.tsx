import { FooterSection, EcosystemTrustStrip } from "@/components/landing";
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

import {
  SITE,
  SOFTWARE_ID,
  graph,
  orgStub,
  orgRef,
  webPage,
  breadcrumb,
  clinicService,
  inrOffer,
  JsonLd,
} from "@/lib/seo/jsonld";

const clinicsGraph = graph([
  orgStub(),
  webPage({
    path: "/clinics",
    name: "Synthycon for Clinics & Hospitals — Voice AI, WhatsApp Flow & Growth OS",
    description:
      "24/7 multilingual AI voice receptionist, calendar-aware OPD booking, Connected Healthcare Network, follow-up & vaccination reminders, and Care Pass PWA.",
  }),
  breadcrumb("/clinics", [{ name: "Home", path: "" }, { name: "For Clinics & Hospitals" }]),
  clinicService({
    path: "/clinics",
    name: "Synthycon Clinic & Hospital Operating System",
    description:
      "24/7 multilingual AI voice receptionist, calendar-aware WhatsApp OPD booking, Connected Healthcare Network (DOC-ID / CLN-ID / PAT-ID), and Patient Care Pass PWA.",
    serviceType: "Clinic Automation & Healthcare CRM",
    price: "999",
    audience: ["Clinics", "Polyclinics", "Hospitals", "Diagnostic Centres"],
  }),
  {
    "@type": "SoftwareApplication",
    "@id": SOFTWARE_ID,
    name: "Synthycon Clinic OS",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web, Android, iOS",
    url: `${SITE}/clinics`,
    publisher: orgRef(),
    description:
      "24/7 multilingual AI Voice Receptionist, WhatsApp appointment booking, Connected Healthcare Network (DOC-ID / CLN-ID / PAT-ID), Care Pass PWA, and automated follow-ups for clinics and hospitals.",
    offers: inrOffer("999", "Clinic Core"),
  },
]);

export default function ClinicsPage() {
  return (
    <main id="main-content" className="min-h-screen bg-[#FAF7F2] text-[#0B1F3A] font-sans selection:bg-[#F97316]/20 selection:text-[#0B1F3A]">
      <JsonLd data={clinicsGraph} />
      <EditorialNavbar />
      <ClinicEditorialHero />
      <ClinicIntelligenceGrid />
      <ClinicDashboardPreview />
      <ClinicPatientJourneySection />
      <ClinicCarePassShowcase />
      <ClinicEditorialPricing />
      <ClinicTrustAndFaqSection />
      <EcosystemTrustStrip variant="warm" />
      <FooterSection />
    </main>
  );
}
