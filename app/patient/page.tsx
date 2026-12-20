import type { Metadata } from "next";
import { PatientPortal } from "./patient-portal";
import { DemoCarePassView } from "@/components/patient/demo-care-pass";

export const metadata: Metadata = {
  title: "Synthycon Care Pass",
  manifest: "/patient-manifest.webmanifest",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PatientPage({
  searchParams,
}: {
  searchParams: Promise<{
    token?: string;
    demo?: string;
    clinic?: string;
    doctor?: string;
    name?: string;
    vertical?: string;
    goal?: string;
  }>;
}) {
  const {
    token = "",
    demo = "",
    clinic = "Aurelia Medicity",
    doctor = "Dr. Aarav Sengupta (MD)",
    name = "Guest Patient",
    vertical = "healthcare",
    goal = "",
  } = await searchParams;

  if (demo === "portal" || token === "demo-portal") {
    return <PatientPortal token="demo-portal" />;
  }

  if (demo === "1" || token === "demo") {
    return (
      <DemoCarePassView
        clinicName={clinic}
        doctorName={doctor}
        visitorName={name}
        vertical={vertical}
        workflowGoal={goal}
      />
    );
  }

  return <PatientPortal token={token} />;
}
