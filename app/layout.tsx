import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { PwaRegistry } from "../components/pwa-registry";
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
  maximumScale: 1,
};

const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Synthycon — AI Voice Receptionist, WhatsApp Flow & Healthcare Network OS",
    template: "%s | Synthycon",
  },
  description:
    "Synthycon is a multi-vertical AI operating system for clinics, hospitals, and service businesses — featuring 24/7 multilingual AI Voice Receptionist (Maya), WhatsApp booking & recall, Connected Healthcare Network (DOC-ID / CLN-ID / PAT-ID), and Care Pass PWA.",
  keywords: [
    "Synthycon",
    "AI voice receptionist India",
    "AI voice receptionist for clinics",
    "WhatsApp appointment booking software",
    "Connected Healthcare Network",
    "clinic management software India",
    "hospital CRM India",
    "patient follow up and vaccination reminder software",
    "Synthycon Care Pass",
    "multilingual voice AI healthcare",
    "multi-vertical AI automation",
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
    title: "Synthycon — AI Voice Receptionist, WhatsApp Flow & Healthcare Network OS",
    description:
      "24/7 multilingual AI voice receptionist, WhatsApp appointment automation, Connected Healthcare Network (DOC-ID & CLN-ID), and Patient Care Pass PWA.",
    images: [
      {
        url: "/synthycon-icon-512.png",
        width: 512,
        height: 512,
        alt: "Synthycon — AI Voice & WhatsApp Operating System",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Synthycon — AI Voice Receptionist & WhatsApp Automation OS",
    description:
      "Never miss a call or follow-up. 24/7 AI Voice Receptionist, WhatsApp booking, and Connected Healthcare Network.",
    images: ["/synthycon-icon-512.png"],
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
      { url: "/favicon.svg?v=3", type: "image/svg+xml" },
      { url: "/favicon-32x32.png?v=3", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16x16.png?v=3", type: "image/png", sizes: "16x16" },
      { url: "/synthycon-icon-192.png?v=3", type: "image/png", sizes: "192x192" },
      { url: "/synthycon-icon-512.png?v=3", type: "image/png", sizes: "512x512" },
    ],
    shortcut: "/favicon.ico?v=3",
    apple: [
      { url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
      { url: "/synthycon-icon-512.png", sizes: "512x512", type: "image/png" },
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
        <PwaRegistry />
        <SpeedInsights />
      </body>
    </html>
  );
}
