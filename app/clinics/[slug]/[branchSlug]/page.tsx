import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildClinicEntityJsonLd } from "@/lib/geo/schema-builder";
import { JsonLd } from "@/lib/seo/jsonld";
import { isEligiblePublicClinicEntity } from "@/lib/seo/clinic-eligibility";
import { toEntitySlug } from "@/lib/seo/nap";
import { ArrowLeft, Calendar, CheckCircle2, MapPin, Phone, Stethoscope } from "lucide-react";

export const revalidate = 1800;

function formatAddress(addr: Record<string, string> | null | undefined, fallbackName: string): string {
  if (!addr) return fallbackName;
  const parts = [addr.line1 || addr.street, addr.city, addr.state, addr.postal_code].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : fallbackName;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; branchSlug: string }>;
}) {
  const { slug, branchSlug } = await params;
  const admin = createAdminClient();
  const [{ data: pub }, { data: bp }] = await Promise.all([
    admin.rpc("get_public_booking_page", { p_slug: slug }),
    admin.from("booking_pages").select("organization_id").eq("slug", slug).eq("active", true).limit(1).maybeSingle(),
  ]);
  if (!pub?.business) return { title: "Clinic Branch", robots: { index: false, follow: false } };

  const orgId = String(bp?.organization_id || pub.business.id || pub.organization_id || "");
  const clinicName = String(pub.business.name || slug);
  const resources = Array.isArray(pub.resources) ? pub.resources : [];
  const [{ data: locs }, { data: orgRow }] = orgId
    ? await Promise.all([
        admin.from("business_locations").select("id, name, address").eq("organization_id", orgId).eq("active", true),
        admin.from("organizations").select("is_demo").eq("id", orgId).maybeSingle(),
      ])
    : [{ data: [] as any[] }, { data: null }];

  const branch = (locs ?? []).find((l: any) => toEntitySlug(String(l.name || "")) === branchSlug);
  const eligible =
    Boolean(branch) &&
    isEligiblePublicClinicEntity({
      slug,
      name: clinicName,
      isDemo: Boolean(orgRow?.is_demo),
      activeDoctorCount: resources.length,
      activeLocationCount: (locs ?? []).length,
    });

  const city = (branch?.address as Record<string, string> | null)?.city;
  return {
    title: `${clinicName} — ${branch?.name || branchSlug}${city ? ` (${city})` : ""} | Doctors & Booking`,
    description: `Address, directions, timings, doctors, and direct appointment booking at ${clinicName} (${branch?.name || branchSlug}).`,
    alternates: { canonical: `/clinics/${encodeURIComponent(slug)}/${encodeURIComponent(branchSlug)}` },
    ...(eligible ? {} : { robots: { index: false, follow: false } }),
  };
}

export default async function ClinicBranchPage({
  params,
}: {
  params: Promise<{ slug: string; branchSlug: string }>;
}) {
  const { slug, branchSlug } = await params;
  const admin = createAdminClient();
  const [{ data: pub, error }, { data: bp }] = await Promise.all([
    admin.rpc("get_public_booking_page", { p_slug: slug }),
    admin.from("booking_pages").select("organization_id").eq("slug", slug).eq("active", true).limit(1).maybeSingle(),
  ]);
  if (error || !pub?.business) notFound();

  const orgId = String(bp?.organization_id || pub.business.id || pub.organization_id || "");
  const clinicName = String(pub.business.name || "Medical Centre");
  const category = String(pub.business.category || "Healthcare Clinic");

  const { data: locations } = orgId
    ? await admin
        .from("business_locations")
        .select("id, name, phone, address, google_maps_url")
        .eq("organization_id", orgId)
        .eq("active", true)
    : { data: [] as any[] };

  const branch = (locations ?? []).find((l: any) => toEntitySlug(String(l.name || "")) === branchSlug);
  if (!branch) notFound();

  const resources = Array.isArray(pub.resources) ? (pub.resources as any[]) : [];
  const services = Array.isArray(pub.services) ? (pub.services as any[]) : [];

  const branchJsonLd = buildClinicEntityJsonLd({
    id: orgId || slug,
    name: `${clinicName} — ${branch.name}`,
    slug,
    category,
    phone: branch.phone || pub.business.phone || null,
    locations: [
      {
        id: String(branch.id),
        name: String(branch.name),
        phone: branch.phone ? String(branch.phone) : null,
        address: (branch.address as Record<string, string> | null) ?? null,
        google_maps_url: branch.google_maps_url ? String(branch.google_maps_url) : null,
      },
    ],
    doctors: resources.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      specialization: r.specialization ? String(r.specialization) : null,
      qualifications: r.qualifications ? String(r.qualifications) : null,
    })),
    services: services.map((s) => ({
      id: String(s.id),
      name: String(s.name),
      description: s.description ? String(s.description) : null,
      price_paise: typeof s.price_paise === "number" ? s.price_paise : null,
      duration_minutes: typeof s.duration_minutes === "number" ? s.duration_minutes : null,
    })),
    faqs: [],
  });

  return (
    <main className="min-h-screen bg-[#FAF7F2] text-[#0B1F3A]">
      <JsonLd data={branchJsonLd} />
      <div className="mx-auto max-w-4xl px-4 py-10 space-y-6">
        <Link
          href={`/clinics/${encodeURIComponent(slug)}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#199A8E] hover:underline"
        >
          <ArrowLeft className="size-3.5" /> Back to {clinicName}
        </Link>

        <header className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#199A8E]">
            <CheckCircle2 className="size-3.5" /> Verified Branch · {category}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">
            {clinicName} — {branch.name}
          </h1>
          <div className="space-y-1.5 text-sm text-slate-600">
            <p className="flex items-start gap-2">
              <MapPin className="size-4 mt-0.5 text-[#199A8E] shrink-0" />
              <span>{formatAddress(branch.address, branch.name)}</span>
            </p>
            {branch.phone && (
              <p className="flex items-center gap-2">
                <Phone className="size-4 text-[#199A8E]" />
                <span>{branch.phone}</span>
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={`/book/${encodeURIComponent(slug)}?location=${encodeURIComponent(branch.id)}&source=branch_page`}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#199A8E] px-5 py-3 text-sm font-bold text-white hover:bg-[#137c72]"
            >
              <Calendar className="size-4" /> Book at {branch.name}
            </Link>
            {branch.google_maps_url && (
              <a
                href={branch.google_maps_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-sm font-bold text-slate-800 hover:bg-slate-50"
              >
                <MapPin className="size-4 text-[#199A8E]" /> Google Maps Directions
              </a>
            )}
          </div>
        </header>

        {resources.length > 0 && (
          <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Stethoscope className="size-5 text-[#199A8E]" /> Specialists Available
            </h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {resources.map((doc) => (
                <Link
                  key={doc.id}
                  href={`/clinics/${encodeURIComponent(slug)}/doctors/${encodeURIComponent(toEntitySlug(String(doc.name || doc.id)))}`}
                  className="rounded-2xl border border-slate-100 bg-slate-50 p-4 hover:border-teal-200 transition"
                >
                  <div className="font-bold text-slate-900">{doc.name}</div>
                  <div className="text-xs font-medium text-[#199A8E]">
                    {doc.specialization || "General Medicine"}
                  </div>
                  {doc.qualifications && (
                    <div className="mt-1 text-xs text-slate-500">{doc.qualifications}</div>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
