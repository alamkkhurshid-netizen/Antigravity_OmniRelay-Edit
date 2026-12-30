import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildClinicEntityJsonLd } from "@/lib/geo/schema-builder";
import { JsonLd } from "@/lib/seo/jsonld";
import { isEligiblePublicClinicEntity } from "@/lib/seo/clinic-eligibility";
import { toEntitySlug } from "@/lib/seo/nap";
import { Calendar, CheckCircle2, MapPin, Phone, Stethoscope } from "lucide-react";

export const revalidate = 1800;

function formatAddress(addr: Record<string, string> | null | undefined, fallbackName: string): string {
  if (!addr) return fallbackName;
  const parts = [addr.line1 || addr.street, addr.city, addr.state, addr.postal_code].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : fallbackName;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const admin = createAdminClient();
  const [{ data: pub }, { data: bp }] = await Promise.all([
    admin.rpc("get_public_booking_page", { p_slug: slug }),
    admin.from("booking_pages").select("organization_id").eq("slug", slug).eq("active", true).limit(1).maybeSingle(),
  ]);
  if (!pub?.business) {
    return { title: "Clinic Profile | Synthycon", robots: { index: false, follow: false } };
  }
  const orgId = String(bp?.organization_id || pub.business.id || pub.organization_id || "");
  const name = String(pub.business.name || slug);
  const resources = Array.isArray(pub.resources) ? pub.resources : [];
  const [{ count: locCount }, { data: orgRow }] = orgId
    ? await Promise.all([
        admin.from("business_locations").select("id", { count: "exact", head: true }).eq("organization_id", orgId).eq("active", true),
        admin.from("organizations").select("is_demo").eq("id", orgId).maybeSingle(),
      ])
    : [{ count: 0 }, { data: null }];

  const eligible = isEligiblePublicClinicEntity({
    slug,
    name,
    isDemo: Boolean(orgRow?.is_demo),
    activeDoctorCount: resources.length,
    activeLocationCount: locCount ?? 0,
  });

  return {
    title: `${name} — Doctors, Timings, Prep Guides & Online Booking`,
    description: `Verified specialists, branch locations, consultation & diagnostic procedures, patient FAQs, and instant live slot booking at ${name}.`,
    alternates: { canonical: `/clinics/${encodeURIComponent(slug)}` },
    ...(eligible ? {} : { robots: { index: false, follow: false } }),
  };
}

export default async function ClinicEntityPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const admin = createAdminClient();
  const [{ data: pub, error }, { data: bp }] = await Promise.all([
    admin.rpc("get_public_booking_page", { p_slug: slug }),
    admin.from("booking_pages").select("organization_id").eq("slug", slug).eq("active", true).limit(1).maybeSingle(),
  ]);
  if (error || !pub?.business) notFound();

  const orgId = String(bp?.organization_id || pub.business.id || pub.organization_id || "");
  const clinicName = String(pub.business.name || "Medical Centre");
  const category = String(pub.business.category || "Healthcare Clinic");

  const [{ data: locations }, { data: knowledgeRows }] = orgId
    ? await Promise.all([
        admin
          .from("business_locations")
          .select("id, name, phone, address, google_maps_url")
          .eq("organization_id", orgId)
          .eq("active", true)
          .limit(10),
        admin
          .from("rag_knowledge_items")
          .select("title, content, source_type")
          .eq("organization_id", orgId)
          .eq("status", "approved")
          .order("updated_at", { ascending: false })
          .limit(20),
      ])
    : [{ data: [] as any[] }, { data: [] as any[] }];

  const resources = Array.isArray(pub.resources) ? (pub.resources as any[]) : [];
  const services = Array.isArray(pub.services) ? (pub.services as any[]) : [];

  const faqs = (knowledgeRows ?? []).map((k: any) => ({
    question: String(k.title || "Patient Information"),
    answer: String(k.content || ""),
  }));

  const entityJsonLd = buildClinicEntityJsonLd({
    id: orgId || slug,
    name: clinicName,
    slug,
    category,
    phone: pub.business.phone || locations?.[0]?.phone || null,
    locations: (locations ?? []).map((l: any) => ({
      id: String(l.id),
      name: String(l.name),
      phone: l.phone ? String(l.phone) : null,
      address: (l.address as Record<string, string> | null) ?? null,
      google_maps_url: l.google_maps_url ? String(l.google_maps_url) : null,
    })),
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
    faqs,
  });

  return (
    <main className="min-h-screen bg-[#FAF7F2] text-[#0B1F3A]">
      <JsonLd data={entityJsonLd} />

      <div className="mx-auto max-w-5xl px-4 py-10 space-y-8">
        <header className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-[#199A8E]">
                <CheckCircle2 className="size-3.5" /> Verified Clinical Entity · {category}
              </span>
              <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-[#0B1F3A]">
                {clinicName}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                {pub.description || "Verified doctor rosters, branch timings, transparent consultation fees, and live appointment booking."}
              </p>
            </div>
            <Link
              href={`/book/${encodeURIComponent(slug)}?source=clinic_entity_page`}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#199A8E] px-5 py-3 text-sm font-bold text-white hover:bg-[#137c72]"
            >
              <Calendar className="size-4" /> Book Appointment
            </Link>
          </div>
        </header>

        {/* Branches & Verified Contact Facts */}
        {(locations ?? []).length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-extrabold text-[#0B1F3A]">Locations &amp; Contact Information</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(locations ?? []).map((loc: any) => (
                <Link
                  key={loc.id}
                  href={`/clinics/${encodeURIComponent(slug)}/${encodeURIComponent(toEntitySlug(String(loc.name || loc.id)))}`}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm space-y-1.5 hover:border-teal-200 transition block"
                >
                  <div className="font-bold text-slate-900">{loc.name}</div>
                  <div className="flex items-start gap-1.5 text-xs text-slate-600">
                    <MapPin className="size-3.5 mt-0.5 text-[#199A8E] shrink-0" />
                    <span>{formatAddress(loc.address, loc.name)}</span>
                  </div>
                  {loc.phone && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-700">
                      <Phone className="size-3.5 text-[#199A8E]" />
                      <span>{loc.phone}</span>
                    </div>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Specialists Roster */}
        {resources.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-extrabold text-[#0B1F3A]">Medical Specialists &amp; Consultants</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {resources.map((doc) => (
                <Link
                  key={doc.id}
                  href={`/clinics/${encodeURIComponent(slug)}/doctors/${encodeURIComponent(toEntitySlug(String(doc.name || doc.id)))}`}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-4 text-sm space-y-1 hover:border-teal-200 transition block"
                >
                  <div className="flex items-center gap-2 font-bold text-slate-900">
                    <Stethoscope className="size-4 text-[#199A8E]" />
                    <span>{doc.name}</span>
                  </div>
                  <p className="text-xs text-slate-600">
                    {doc.specialization || "Specialist Consultation"}
                    {doc.qualifications ? ` · ${doc.qualifications}` : ""}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Procedures, Services & Transparent INR Fees */}
        {services.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-extrabold text-[#0B1F3A]">Consultations, Procedures &amp; Fee Structure</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 pr-4">Service / Procedure</th>
                    <th className="py-2 pr-4">Duration</th>
                    <th className="py-2">Consultation Fee</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {services.map((svc) => (
                    <tr key={svc.id}>
                      <td className="py-2.5 pr-4">
                        <strong className="text-slate-900 block">{svc.name}</strong>
                        {svc.description && <span className="text-xs text-slate-500">{svc.description}</span>}
                      </td>
                      <td className="py-2.5 pr-4 text-xs text-slate-600">{svc.duration_minutes || 20} mins</td>
                      <td className="py-2.5 text-xs font-bold text-[#0B1F3A]">
                        {svc.price_paise != null && svc.price_paise > 0
                          ? `₹${Math.round(svc.price_paise / 100).toLocaleString("en-IN")}`
                          : "At Clinic"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Doctor-Approved FAQs & Preparation Guides */}
        {faqs.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <h2 className="text-base font-extrabold text-[#0B1F3A]">Patient Preparation Guides &amp; FAQs</h2>
            <div className="space-y-3">
              {faqs.map((faq, idx) => (
                <article key={idx} className="rounded-xl border border-slate-100 bg-slate-50 p-4 space-y-1">
                  <h3 className="text-sm font-bold text-slate-900">{faq.question}</h3>
                  <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-line">{faq.answer}</p>
                </article>
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
