import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { SEO_SOLUTIONS } from "@/lib/seo-solutions";
import { SEO_ALTERNATIVES } from "@/lib/seo-alternatives";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: `${siteUrl}/clinics`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/pricing`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/alternatives`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.85,
    },
    ...Object.keys(SEO_ALTERNATIVES).map((slug) => ({
      url: `${siteUrl}/alternatives/${slug}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.85,
    })),
    ...Object.keys(SEO_SOLUTIONS).map((slug) => ({
      url: `${siteUrl}/solutions/${slug}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.9,
    })),
    {
      url: `${siteUrl}/about`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/privacy`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
    },
    {
      url: `${siteUrl}/terms`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.3,
    },
  ];

  try {
    const admin = createAdminClient();
    const { data: orgs } = await admin
      .from("organizations")
      .select("slug,updated_at")
      .not("slug", "is", null)
      .limit(200);

    const clinicRoutes: MetadataRoute.Sitemap = (orgs ?? [])
      .filter((o) => o.slug && String(o.slug).trim().length > 0)
      .map((o) => ({
        url: `${siteUrl}/book/${encodeURIComponent(String(o.slug).trim())}`,
        lastModified: o.updated_at ? new Date(o.updated_at) : now,
        changeFrequency: "daily",
        priority: 0.8,
      }));

    return [...staticRoutes, ...clinicRoutes];
  } catch {
    return staticRoutes;
  }
}
