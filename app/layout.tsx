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
    default: "Synthycon — Outcome-Led Revenue Growth & Operations Engine",
    template: "%s | Synthycon",
  },
  description:
    "Synthycon turns missed calls and unconfirmed slots into attended visits, repeat revenue, and 5★ Google reviews — powered by 24/7 voice reception, 0% markup WhatsApp, and Patient Care Pass.",
  keywords: [
    "Synthycon",
    "Revenue Growth Engine",
    "Therasynergy Biomedex",
    "missed call revenue recovery",
    "WhatsApp appointment booking software",
    "0% markup WhatsApp Business API",
    "clinic management software India",
    "hospital CRM India",
    "patient retention and follow up automation",
    "Synthycon Care Pass",
    "multilingual voice automation",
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
    title: "Synthycon — Outcome-Led Revenue Growth & Operations Engine",
    description:
      "Every enquiry attended, every visit satisfied, and every satisfied patient converted into repeat care and 5★ reviews.",
    images: [
      {
        url: "/synthycon-icon-512.png?v=4",
        width: 512,
        height: 512,
        alt: "Synthycon — Revenue Growth & Operations Engine",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Synthycon — Outcome-Led Revenue Growth & Operations Engine",
    description:
      "Turn missed calls and empty slots into measurable revenue growth with 24/7 voice, 0% markup WhatsApp, and Patient Care Pass.",
    images: ["/synthycon-icon-512.png?v=4"],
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
      <body className="antialiased font-sans">
        {children}
        <MarketingSiteChrome />
        <PwaRegistry />
        <SpeedInsights />
      </body>
    </html>
  );
}
