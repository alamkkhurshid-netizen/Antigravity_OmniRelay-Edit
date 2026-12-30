import type { Metadata, Viewport } from "next";
import { PatientPortalV2 } from "@/components/patient-v2/PatientPortalV2";

export const viewport: Viewport = {
  themeColor: "#1B63F6",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

export const metadata: Metadata = {
  title: "Synthycon Care Pass · Clinical Light",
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

export default async function PatientV2Page({
  searchParams,
}: {
  searchParams: Promise<{
    token?: string;
    demo?: string;
  }>;
}) {
  const { token = "", demo = "" } = await searchParams;

  if (demo === "portal" || token === "demo-portal") {
    return <PatientPortalV2 token="demo-portal" />;
  }

  return <PatientPortalV2 token={token} />;
}
