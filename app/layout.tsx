import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { PwaRegistry } from "../components/pwa-registry";
import { PwaInstallBanner } from "../components/pwa-install-banner";
import { GoogleOneTap } from "../components/google-one-tap";
import "./globals.css";
import "./impact.css";
import "./calendar.css";
import "./clinical-completion.css";
import "./booking.css";
import "./action-centre-actions.css";
import "./readiness.css";
import "./whatsapp-calculator.css";
import "./whatsapp-calculator-layout.css";
import "./billing-controls.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const editorialSerif = Playfair_Display({
  variable: "--font-editorial",
  subsets: ["latin"],
  weight: ["600", "700"],
});

export const viewport: Viewport = {
  themeColor: "#071426",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com"),
  alternates: {
    canonical: "/",
  },
  keywords: [
    "AI voice receptionist India",
    "clinic appointment automation",
    "WhatsApp clinic booking",
    "hospital AI phone agent",
    "Synthycon Voice",
    "Synthycon Flow",
    "medical follow-up automation",
  ],
  robots: {
    index: true,
    follow: true,
  },
  title: {
    default: "Synthycon — Agentic AI Support, Voice & Flow",
    template: "%s | Synthycon",
  },
  description:
    "Agentic AI Voice, WhatsApp Flow, bookings, and local growth automation for clinics, retail, and hospitality.",
  icons: {
    icon: [
      { url: "/favicon.svg?v=2", type: "image/svg+xml" },
      { url: "/favicon-32x32.png?v=2", type: "image/png", sizes: "32x32" },
      { url: "/favicon.ico?v=2", sizes: "any" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  manifest: "/site.webmanifest",
  openGraph: {
    type: "website",
    siteName: "Synthycon",
    title: "Synthycon — Agentic AI Support, Voice & Flow",
    description:
      "Agentic AI Voice, WhatsApp Flow, bookings, and local growth automation for modern service businesses.",
    images: [
      {
        url: "/brand/social/og-image-1200x630.png",
        width: 1200,
        height: 630,
        alt: "Synthycon",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Synthycon — Agentic AI Support, Voice & Flow",
    description:
      "Agentic AI Voice, WhatsApp Flow, bookings, and local growth automation.",
    images: ["/brand/social/twitter-card-1200x600.png"],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Synthycon",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} ${editorialSerif.variable}`}>
      <body className="antialiased font-sans">
        {children}
        <PwaRegistry />
        <PwaInstallBanner />
        <GoogleOneTap />
        <SpeedInsights />
      </body>
    </html>
  );
}
