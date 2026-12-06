import type { Metadata } from "next";
import { PatientPortal } from "./patient-portal";

export const metadata: Metadata = {
  title: "Synthycon Care Pass",
  manifest: "/patient-manifest.webmanifest",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PatientPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; demo?: string }>;
}) {
  const { token = "", demo = "" } = await searchParams;
  const allowDemoPreview = process.env.VERCEL_ENV !== "production";
  return <PatientPortal token={token} initialDemo={allowDemoPreview && demo === "1"} allowDemo={allowDemoPreview} />;
}
