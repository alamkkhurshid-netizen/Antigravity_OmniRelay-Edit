import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { JsonLd } from "@/lib/seo/jsonld";
import { isEligiblePublicClinicEntity } from "@/lib/seo/clinic-eligibility";
import { toEntitySlug } from "@/lib/seo/nap";
import { ArrowRight, CheckCircle2, MapPin } from "lucide-react";

export const revalidate = 3600;

interface CityClinicCard {
  slug: string;
  name: string;
  category: string;
  branchName: string;
  branchSlug: string;
  city: string;
  addressLine: string;
  doctorCount: number;
}

async function loadEligibleCityClinics(citySlug: string): Promise<{
  cityName: string;
  clinics: CityClinicCard[];
}> {
  const admin = createAdminClient();
  const { data: bpRows } = await admin
    .from("booking_pages")
    .select("slug, organization_id, organization:organizations(name, is_demo)")
    .eq("active", true)
    .limit(300);

  const orgIds = Array.from(new Set((bpRows ?? []).map((r) => String(r.organization_id || "")).filter(Boolean)));
  if (!orgIds.length) return { cityName: citySlug, clinics: [] };

  const [{ data: locs }, { data: docs }] = await Promise.all([
    admin.from("business_locations").select("id, name, organization_id, address").in("organization_id", orgIds).eq("active", true),
    admin.from("booking_resources").select("id, organization_id").in("organization_id", orgIds).eq("active", true),
  ]);

  const docCountMap = new Map<string, number>();
  for (const d of docs ?? []) {
    const oid = String(d.organization_id);
    docCountMap.set(oid, (docCountMap.get(oid) ?? 0) + 1);
  }

  const locsByOrg = new Map<string, Array<{ id: string; name: string; address: Record<string, string> | null }>>();
  for (const l of locs ?? []) {
    const oid = String(l.organization_id);
    const list = locsByOrg.get(oid) ?? [];
    list.push({ id: String(l.id), name: String(l.name), address: (l.address as Record<string, string> | null) ?? null });
    locsByOrg.set(oid, list);
  }

  let resolvedCityName = "";
  const cards: CityClinicCard[] = [];

  for (const row of bpRows ?? []) {
    const slug = String(row.slug || "").trim();
    const orgId = String(row.organization_id || "");
    const orgObj = Array.isArray((row as any).organization) ? (row as any).organization[0] : (row as any).organization;
    const orgLocs = locsByOrg.get(orgId) ?? [];
    const docCount = docCountMap.get(orgId) ?? 0;

    if (
      !isEligiblePublicClinicEntity({
        slug,
        name: orgObj?.name,
        isDemo: Boolean(orgObj?.is_demo),
        activeDoctorCount: docCount,
        activeLocationCount: orgLocs.length,
      })
    ) {
      continue;
    }

    const matchingLoc = orgLocs.find((l) => toEntitySlug(String(l.address?.city || "")) === citySlug);
    if (!matchingLoc) continue;

    const city = String(matchingLoc.address?.city || citySlug).trim();
    if (!resolvedCityName) resolvedCityName = city;
    const addr = matchingLoc.address || {};
    const addressLine = [addr.line1 || addr.street, addr.city, addr.state].filter(Boolean).join(", ") || matchingLoc.name;

    cards.push({
      slug,
      name: String(orgObj?.name || slug),
      category: "Healthcare Clinic",
      branchName: matchingLoc.name,
      branchSlug: toEntitySlug(matchingLoc.name),
      city,
      addressLine,
      doctorCount: docCount,
    });
  }

  return { cityName: resolvedCityName || citySlug, clinics: cards };
}

export async function generateMetadata({ params }: { params: Promise<{ citySlug: string }> }) {
  const { citySlug } = await params;
  const { cityName, clinics } = await loadEligibleCityClinics(citySlug);
  if (clinics.length < 3) {
    return { title: "Clinics Directory", robots: { index: false, follow: false } };
  }
  return {
    title: `Verified Clinics & Doctors in ${cityName} | Synthycon`,
    description: `Browse ${clinics.length} verified clinics, branch timings, doctor rosters, and direct online OPD booking in ${cityName}.`,
    alternates: { canonical: `/clinics/city/${encodeURIComponent(citySlug)}` },
  };
}

export default async function CityClinicsHubPage({ params }: { params: Promise<{ citySlug: string }> }) {
  const { citySlug } = await params;
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");
  const { cityName, clinics } = await loadEligibleCityClinics(citySlug);

  // Anti-thin-content gate: strictly require >= 3 verified active real clinics per city hub
  if (clinics.length < 3) {
    notFound();
  }

  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: `Verified Clinics in ${cityName}`,
    itemListElement: clinics.map((c, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: c.name,
      url: `${siteUrl}/clinics/${encodeURIComponent(c.slug)}`,
    })),
  };

  return (
    <main className="min-h-screen bg-[#FAF7F2] text-[#0B1F3A]">
      <JsonLd data={itemListJsonLd} />
      <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
        <header className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#199A8E]">
            <CheckCircle2 className="size-3.5" /> {clinics.length} Verified Clinics in {cityName}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">
            Verified Clinics &amp; OPD Booking in {cityName}
          </h1>
          <p className="text-sm text-slate-600">
            Direct clinic profiles with verified doctors, branch directions, transparent fees, and instant slot booking—zero aggregator commissions.
          </p>
        </header>

        <div className="grid gap-4 sm:grid-cols-2">
          {clinics.map((c) => (
            <div key={c.slug} className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#199A8E]">
                  {c.category} · {c.doctorCount} Doctors
                </span>
                <h2 className="text-lg font-bold text-slate-900">{c.name}</h2>
                <p className="flex items-start gap-1.5 text-xs text-slate-600">
                  <MapPin className="size-3.5 mt-0.5 text-[#199A8E] shrink-0" />
                  <span>{c.addressLine}</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Link
                  href={`/clinics/${encodeURIComponent(c.slug)}`}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#199A8E] px-4 py-2 text-xs font-bold text-white hover:bg-[#137c72]"
                >
                  View Clinic <ArrowRight className="size-3.5" />
                </Link>
                {c.branchSlug && (
                  <Link
                    href={`/clinics/${encodeURIComponent(c.slug)}/${encodeURIComponent(c.branchSlug)}`}
                    className="inline-flex items-center rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {c.branchName} Branch
                  </Link>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}
