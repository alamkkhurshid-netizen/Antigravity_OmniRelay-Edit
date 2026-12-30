import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { JsonLd } from "@/lib/seo/jsonld";
import { isEligiblePublicClinicEntity } from "@/lib/seo/clinic-eligibility";
import { toEntitySlug } from "@/lib/seo/nap";
import { ArrowLeft, Calendar, CheckCircle2, MapPin, Stethoscope } from "lucide-react";

export const revalidate = 1800;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; doctorSlug: string }>;
}) {
  const { slug, doctorSlug } = await params;
  const admin = createAdminClient();
  const [{ data: pub }, { data: bp }] = await Promise.all([
    admin.rpc("get_public_booking_page", { p_slug: slug }),
    admin.from("booking_pages").select("organization_id").eq("slug", slug).eq("active", true).limit(1).maybeSingle(),
  ]);
  if (!pub?.business) return { title: "Doctor Profile", robots: { index: false, follow: false } };

  const orgId = String(bp?.organization_id || pub.business.id || pub.organization_id || "");
  const clinicName = String(pub.business.name || slug);
  const resources = Array.isArray(pub.resources) ? (pub.resources as any[]) : [];
  const doc = resources.find((r) => toEntitySlug(String(r.name || r.id)) === doctorSlug);

  const [{ count: locCount }, { data: orgRow }] = orgId
    ? await Promise.all([
        admin.from("business_locations").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("active", true),
        admin.from("organizations").select("is_demo").eq("id", orgId).maybeSingle(),
      ])
    : [{ count: 0 }, { data: null }];

  const eligible =
    Boolean(doc) &&
    isEligiblePublicClinicEntity({
      slug,
      name: clinicName,
      isDemo: Boolean(orgRow?.is_demo),
      activeDoctorCount: resources.length,
      activeLocationCount: locCount ?? 0,
    });

  return {
    title: `${doc?.name || doctorSlug} (${doc?.specialization || "Specialist"}) — ${clinicName}`,
    description: `Book an OPD appointment with ${doc?.name || doctorSlug}${doc?.qualifications ? ` (${doc.qualifications})` : ""} at ${clinicName}.`,
    alternates: { canonical: `/clinics/${encodeURIComponent(slug)}/doctors/${encodeURIComponent(doctorSlug)}` },
    ...(eligible ? {} : { robots: { index: false, follow: false } }),
  };
}

export default async function ClinicDoctorPage({
  params,
}: {
  params: Promise<{ slug: string; doctorSlug: string }>;
}) {
  const { slug, doctorSlug } = await params;
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");
  const admin = createAdminClient();
  const [{ data: pub, error }, { data: bp }] = await Promise.all([
    admin.rpc("get_public_booking_page", { p_slug: slug }),
    admin.from("booking_pages").select("organization_id").eq("slug", slug).eq("active", true).limit(1).maybeSingle(),
  ]);
  if (error || !pub?.business) notFound();

  const orgId = String(bp?.organization_id || pub.business.id || pub.organization_id || "");
  const clinicName = String(pub.business.name || "Medical Centre");
  const resources = Array.isArray(pub.resources) ? (pub.resources as any[]) : [];
  const doc = resources.find((r) => toEntitySlug(String(r.name || r.id)) === doctorSlug);
  if (!doc) notFound();

  const { data: locations } = orgId
    ? await admin
        .from("business_locations")
        .select("id, name, address, google_maps_url")
        .eq("organization_id", orgId)
        .eq("active", true)
    : { data: [] as any[] };

  const physicianJsonLd = {
    "@context": "https://schema.org",
    "@type": "Physician",
    "@id": `${siteUrl}/clinics/${encodeURIComponent(slug)}/doctors/${encodeURIComponent(doctorSlug)}`,
    name: String(doc.name),
    medicalSpecialty: String(doc.specialization || "General Medicine"),
    ...(doc.qualifications ? { description: String(doc.qualifications) } : {}),
    ...(doc.registration_number
      ? {
          identifier: {
            "@type": "PropertyValue",
            propertyID: "NMC/HPR",
            value: String(doc.registration_number),
          },
        }
      : {}),
    worksFor: {
      "@type": "MedicalClinic",
      name: clinicName,
      url: `${siteUrl}/clinics/${encodeURIComponent(slug)}`,
    },
  };

  return (
    <main className="min-h-screen bg-[#FAF7F2] text-[#0B1F3A]">
      <JsonLd data={physicianJsonLd} />
      <div className="mx-auto max-w-4xl px-4 py-10 space-y-6">
        <Link
          href={`/clinics/${encodeURIComponent(slug)}`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#199A8E] hover:underline"
        >
          <ArrowLeft className="size-3.5" /> Back to {clinicName}
        </Link>

        <header className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#199A8E]">
            <CheckCircle2 className="size-3.5" /> Verified Doctor · {clinicName}
          </span>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#0B1F3A] flex items-center gap-2">
            <Stethoscope className="size-7 text-[#199A8E]" /> {doc.name}
          </h1>
          <p className="text-base font-semibold text-[#199A8E]">
            {doc.specialization || "General Medicine"}
          </p>
          {doc.qualifications && <p className="text-sm text-slate-600">{doc.qualifications}</p>}
          <div className="pt-2">
            <Link
              href={`/book/${encodeURIComponent(slug)}?provider=${encodeURIComponent(doc.id)}&source=doctor_page`}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#199A8E] px-5 py-3 text-sm font-bold text-white hover:bg-[#137c72]"
            >
              <Calendar className="size-4" /> Book Appointment with {doc.name}
            </Link>
          </div>
        </header>

        {locations && locations.length > 0 && (
          <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-bold">Practice Locations</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {locations.map((loc: any) => (
                <Link
                  key={loc.id}
                  href={`/clinics/${encodeURIComponent(slug)}/${encodeURIComponent(toEntitySlug(String(loc.name || loc.id)))}`}
                  className="rounded-2xl border border-slate-100 bg-slate-50 p-4 hover:border-teal-200 transition"
                >
                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                    <MapPin className="size-4 text-[#199A8E]" /> {loc.name}
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
