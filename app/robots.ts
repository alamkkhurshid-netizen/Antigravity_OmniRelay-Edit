import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/clinics", "/pricing", "/alternatives", "/solutions/", "/about", "/book/", "/privacy", "/terms"],
        disallow: [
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
        ],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
