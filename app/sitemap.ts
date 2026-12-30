import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { SEO_SOLUTIONS } from "@/lib/seo-solutions";
import { SEO_ALTERNATIVES } from "@/lib/seo-alternatives";
import { SEO_LEARN_ARTICLES } from "@/lib/seo-learn";
import { isEligiblePublicClinicEntity } from "@/lib/seo/clinic-eligibility";
import { toEntitySlug } from "@/lib/seo/nap";

export const revalidate = 3600;

const STATIC_LAST_MODIFIED = new Date("2026-12-29T00:00:00.000Z");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");
  const now = STATIC_LAST_MODIFIED;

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
      url: `${siteUrl}/for-doctors`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/compliance`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.85,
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
      url: `${siteUrl}/0-percent-whatsapp-markup`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/tools/vaccination-schedule-calculator`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${siteUrl}/learn`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    ...Object.keys(SEO_LEARN_ARTICLES).map((slug) => ({
      url: `${siteUrl}/learn/${slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    })),
    {
      url: `${siteUrl}/about`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/contact`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.7,
    },
    {
      url: `${siteUrl}/book-a-demo`,
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.85,
    },
    {
      url: `${siteUrl}/security`,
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
    const { data: bpRows } = await admin
      .from("booking_pages")
      .select("slug, organization_id, updated_at, organization:organizations(name, is_demo)")
      .eq("active", true)
      .limit(200);

    const orgIds = Array.from(new Set((bpRows ?? []).map((r) => String(r.organization_id || "")).filter(Boolean)));
    const [{ data: doctorRows }, { data: locationRows }] = orgIds.length
      ? await Promise.all([
          admin.from("booking_resources").select("id, name, organization_id").in("organization_id", orgIds).eq("active", true),
          admin.from("business_locations").select("id, name, organization_id, address").in("organization_id", orgIds).eq("active", true),
        ])
      : [{ data: [] }, { data: [] }];

    const doctorsByOrg = new Map<string, Array<{ id: string; name: string }>>();
    for (const d of doctorRows ?? []) {
      const id = String(d.organization_id);
      const list = doctorsByOrg.get(id) ?? [];
      list.push({ id: String(d.id), name: String(d.name || d.id) });
      doctorsByOrg.set(id, list);
    }
    const locationsByOrg = new Map<string, Array<{ id: string; name: string; citySlug: string }>>();
    for (const l of locationRows ?? []) {
      const id = String(l.organization_id);
      const list = locationsByOrg.get(id) ?? [];
      const addr = (l.address as Record<string, string> | null) ?? null;
      list.push({
        id: String(l.id),
        name: String(l.name || l.id),
        citySlug: toEntitySlug(String(addr?.city || "")),
      });
      locationsByOrg.set(id, list);
    }

    const clinicRoutes: MetadataRoute.Sitemap = [];
    const cityClinicSets = new Map<string, Set<string>>();
    for (const row of bpRows ?? []) {
      const s = row.slug ? String(row.slug).trim() : "";
      const orgId = String(row.organization_id || "");
      const orgObj = Array.isArray((row as any).organization)
        ? (row as any).organization[0]
        : (row as any).organization;

      const orgDoctors = doctorsByOrg.get(orgId) ?? [];
      const orgLocations = locationsByOrg.get(orgId) ?? [];

      if (
        !isEligiblePublicClinicEntity({
          slug: s,
          name: orgObj?.name,
          isDemo: Boolean(orgObj?.is_demo),
          activeDoctorCount: orgDoctors.length,
          activeLocationCount: orgLocations.length,
        })
      ) {
        continue;
      }

      const lm = row.updated_at ? new Date(row.updated_at) : now;
      clinicRoutes.push({
        url: `${siteUrl}/clinics/${encodeURIComponent(s)}`,
        lastModified: lm,
        changeFrequency: "daily",
        priority: 0.85,
      });

      for (const loc of orgLocations) {
        if (loc.citySlug) {
          const set = cityClinicSets.get(loc.citySlug) ?? new Set<string>();
          set.add(orgId);
          cityClinicSets.set(loc.citySlug, set);
        }
        const bSlug = toEntitySlug(loc.name);
        if (bSlug) {
          clinicRoutes.push({
            url: `${siteUrl}/clinics/${encodeURIComponent(s)}/${encodeURIComponent(bSlug)}`,
            lastModified: lm,
            changeFrequency: "weekly",
            priority: 0.8,
          });
        }
      }

      for (const doc of orgDoctors) {
        const dSlug = toEntitySlug(doc.name);
        if (dSlug) {
          clinicRoutes.push({
            url: `${siteUrl}/clinics/${encodeURIComponent(s)}/doctors/${encodeURIComponent(dSlug)}`,
            lastModified: lm,
            changeFrequency: "weekly",
            priority: 0.75,
          });
        }
      }
    }

    for (const [citySlug, orgSet] of cityClinicSets.entries()) {
      if (orgSet.size >= 3) {
        clinicRoutes.push({
          url: `${siteUrl}/clinics/city/${encodeURIComponent(citySlug)}`,
          lastModified: now,
          changeFrequency: "weekly",
          priority: 0.8,
        });
      }
    }

    return [...staticRoutes, ...clinicRoutes];
  } catch {
    return staticRoutes;
  }
}
