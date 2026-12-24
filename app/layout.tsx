import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { PwaRegistry } from "../components/pwa-registry";
import { MarketingSiteChrome } from "../components/ringg-home/MarketingSiteChrome";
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

export const viewport: Viewport = {
  themeColor: "#071426",
  width: "device-width",
  initialScale: 1,
};

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Synthycon — AI Voice, WhatsApp & GEO Revenue Engine",
    template: "%s | Synthycon",
  },
  description:
    "24/7 AI voice agent, 0% markup WhatsApp, Consultation MOM, pediatric vaccines & GEO AI Search Radar—the revenue engine for clinics and service teams.",
  keywords: [
    "revenue engine",
    "AI voice agent",
    "healthcare automation",
    "healthcare GEO AI visibility",
    "0% markup WhatsApp Business API",
    "Consultation MOM transcript",
    "IVF dental clinic automation",
    "Synthycon",
  ],
  applicationName: "Synthycon",
  authors: [{ name: "Synthycon" }],
  creator: "Synthycon",
  publisher: "Synthycon",
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/",
    siteName: "Synthycon",
    title: "Synthycon — AI Voice, WhatsApp & GEO Revenue Engine",
    description:
      "24/7 AI voice agent, 0% markup WhatsApp, Consultation MOM, pediatric vaccines & GEO AI Search Radar—the revenue engine for clinics and service teams.",
    images: [
      {
        url: "/og-synthycon-home.png",
        width: 1200,
        height: 630,
        alt: "Synthycon — Outcome-Led Revenue Growth Engine with AI Voice Agents, WhatsApp & GEO",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Synthycon — AI Voice, WhatsApp & GEO Revenue Engine",
    description:
      "Outcome-led revenue engine: 24/7 AI voice, 0% markup WhatsApp, Consultation MOM, immunization & GEO AI Search Radar.",
    images: ["/og-synthycon-home.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: [
      { url: "/favicon.svg?v=4", type: "image/svg+xml" },
      { url: "/favicon-32x32.png?v=4", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16x16.png?v=4", type: "image/png", sizes: "16x16" },
      { url: "/synthycon-icon-192.png?v=4", type: "image/png", sizes: "192x192" },
      { url: "/synthycon-icon-512.png?v=4", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico?v=4",
    apple: [
      { url: "/apple-touch-icon.png?v=4", sizes: "180x180", type: "image/png" },
      { url: "/synthycon-icon-512.png?v=4", sizes: "512x512", type: "image/png" },
    ],
  },
  manifest: "/manifest.json",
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
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="antialiased font-sans">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:rounded-lg focus:bg-[#071426] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
        >
          Skip to content
        </a>
        {children}
        <MarketingSiteChrome />
        <PwaRegistry />
        <SpeedInsights />
      </body>
    </html>
  );
}
