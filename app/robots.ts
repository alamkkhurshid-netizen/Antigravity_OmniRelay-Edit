import type { MetadataRoute } from "next";

const ALLOW_PATHS = [
  "/",
  "/clinics",
  "/clinics/",
  "/pricing",
  "/alternatives",
  "/solutions/",
  "/tools/",
  "/learn",
  "/learn/",
  "/0-percent-whatsapp-markup",
  "/about",
  "/contact",
  "/security",
  "/book/",
  "/llms.txt",
  "/privacy",
  "/terms",
  "/refund-policy",
  "/data-deletion",
];

const DISALLOW_PATHS = [
  "/app/",
  "/oem/",
  "/api/",
  "/admin/",
  "/onboarding/",
  "/login",
  "/auth/",
  "/pay/",
  "/patient/",
  "/booking/",
  "/voice-audit/",
  "/audit/",
  "/verify/",
  "/camp/",
  "/review/",
  "/doc/",
  "/r/",
  "/legacy-home",
];

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: ALLOW_PATHS,
        disallow: DISALLOW_PATHS,
      },
      {
        userAgent: ["Googlebot", "Google-Extended", "OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "bingbot"],
        allow: ALLOW_PATHS,
        disallow: DISALLOW_PATHS,
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
