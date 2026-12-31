import type { Metadata } from "next";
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

export const metadata: Metadata = {
  title: "Synthycon for Clinics & Hospitals (Legacy Archive)",
  description:
    "Archived previous Synthycon Clinics page kept available for comparison or rollback.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function LegacyClinicsPage() {
  return (
    <main id="main-content" className="min-h-screen bg-[#FAF7F2] text-[#0B1F3A] font-sans selection:bg-[#F97316]/20 selection:text-[#0B1F3A]">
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
