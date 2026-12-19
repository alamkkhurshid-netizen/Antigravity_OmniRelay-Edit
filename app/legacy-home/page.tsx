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

export const metadata: Metadata = {
  title: "Synthycon (Legacy Archive) — AI Voice Receptionist & Multi-Vertical CRM",
  description:
    "Archived previous Synthycon homepage kept available for instant comparison or rollback.",
  robots: {
    index: false,
    follow: false,
  },
};

export default function LegacyHomePage() {
  return (
    <main className="min-h-screen bg-white text-slate-900 font-sans selection:bg-[#087fb9]/20 selection:text-[#087fb9]">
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
