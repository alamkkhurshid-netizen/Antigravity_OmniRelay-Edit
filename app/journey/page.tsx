import type { Metadata } from "next";
import { EcosystemJourneyPage } from "@/components/journey/EcosystemJourneyPage";

export const metadata: Metadata = {
  title: "Meera’s Connected Care Journey (22 Steps) — Synthycon",
  description:
    "Follow one patient’s complete 22-step outpatient journey across 24/7 AI voice booking, free SynthiCare Care Pass, live OPD & waitlist rebooking, MoM & digital Rx, lab reviews, and Google/AI discovery.",
  alternates: {
    canonical: "/journey",
  },
};

export default function JourneyPage() {
  return <EcosystemJourneyPage />;
}
