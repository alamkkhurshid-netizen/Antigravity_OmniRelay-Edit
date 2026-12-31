import type { Metadata, Viewport } from "next";
import { redirect } from "next/navigation";
import Link from "next/link";
import { PatientPortal } from "./patient-portal";
import { DemoCarePassView } from "@/components/patient/demo-care-pass";

export const viewport: Viewport = {
  themeColor: "#199A8E",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: "Synthycon Care Pass",
  alternates: { canonical: "/patient" },
  manifest: "/patient-manifest.webmanifest",
  appleWebApp: {
    capable: true,
    title: "Care Pass",
    statusBarStyle: "default",
  },
  icons: {
    apple: "/pwa-assets/apple-icon-180.png",
    icon: "/pwa-assets/manifest-icon-192.maskable.png",
  },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function PatientPage({
  searchParams,
}: {
  searchParams: Promise<{
    token?: string;
    demo?: string;
    view?: string;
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
    view = "",
    clinic = "Aurelia Medicity",
    doctor = "Dr. Aarav Sengupta (MD)",
    name = "Guest Patient",
    vertical = "healthcare",
    goal = "",
  } = await searchParams;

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

  // Default all Care Pass links to the 3D Patient App (/patient/v3) unless ?view=classic is selected
  if (view !== "classic") {
    const qs = new URLSearchParams();
    if (token) qs.set("token", token);
    if (demo) qs.set("demo", demo);
    const suffix = qs.toString();
    redirect(suffix ? `/patient/v3?${suffix}` : "/patient/v3");
  }

  const v3Href = token ? `/patient/v3?token=${encodeURIComponent(token)}` : "/patient/v3";

  return (
    <>
      <div className="sticky top-0 z-50 flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-900 px-3 py-2 text-xs text-white">
        <span>Viewing Classic Care Pass</span>
        <Link
          href={v3Href}
          className="rounded-full bg-[#4442C9] px-3 py-1 font-bold text-white hover:bg-[#3836b0] transition"
        >
          Switch to 3D View →
        </Link>
      </div>
      {demo === "portal" || token === "demo-portal" ? (
        <PatientPortal token="demo-portal" />
      ) : (
        <PatientPortal token={token} />
      )}
    </>
  );
}
