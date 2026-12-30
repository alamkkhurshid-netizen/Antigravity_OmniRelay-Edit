import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isEligiblePublicClinicEntity } from "@/lib/seo/clinic-eligibility";

export const revalidate = 1800;

function formatAddr(addr: Record<string, string> | null | undefined, fallbackName: string): string {
  if (!addr) return fallbackName;
  const parts = [addr.line1 || addr.street, addr.city, addr.state, addr.postal_code].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : fallbackName;
}

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ slug: string }> }
) {
  const { slug } = await params;
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://synthycon.com").replace(/\/$/, "");
  const admin = createAdminClient();
  const [{ data: pub, error }, { data: bp }] = await Promise.all([
    admin.rpc("get_public_booking_page", { p_slug: slug }),
    admin.from("booking_pages").select("organization_id").eq("slug", slug).eq("active", true).limit(1).maybeSingle(),
  ]);

  if (error || !pub?.business) {
    return new NextResponse("Not found", { status: 404 });
  }

  const orgId = String(bp?.organization_id || pub.business.id || pub.organization_id || "");
  const clinicName = String(pub.business.name || slug);
  const category = String(pub.business.category || "Healthcare Clinic");
  const resources = Array.isArray(pub.resources) ? (pub.resources as Array<Record<string, unknown>>) : [];
  const services = Array.isArray(pub.services) ? (pub.services as Array<Record<string, unknown>>) : [];

  const [{ data: locations }, { data: faqs }, { data: orgRow }] = orgId
    ? await Promise.all([
        admin
          .from("business_locations")
          .select("id, name, phone, address, google_maps_url")
          .eq("organization_id", orgId)
          .eq("active", true)
          .limit(20),
        admin
          .from("rag_knowledge_items")
          .select("title, content")
          .eq("organization_id", orgId)
          .eq("status", "approved")
          .order("updated_at", { ascending: false })
          .limit(20),
        admin.from("organizations").select("is_demo").eq("id", orgId).maybeSingle(),
      ])
    : [{ data: [] }, { data: [] }, { data: null }];

  const locList = (locations ?? []) as Array<{
    id: string;
    name: string;
    phone?: string | null;
    address?: Record<string, string> | null;
    google_maps_url?: string | null;
  }>;

  if (
    !isEligiblePublicClinicEntity({
      slug,
      name: clinicName,
      isDemo: Boolean(orgRow?.is_demo),
      activeDoctorCount: resources.length,
      activeLocationCount: locList.length,
    })
  ) {
    return new NextResponse("Not found", { status: 404 });
  }

  const clinicUrl = `${siteUrl}/clinics/${encodeURIComponent(slug)}`;
  const bookingUrl = `${siteUrl}/book/${encodeURIComponent(slug)}`;

  const lines: string[] = [
    `# ${clinicName}`,
    "",
    `> Verified ${category} entity on Synthycon. Canonical Profile: ${clinicUrl} | Direct Online Booking: ${bookingUrl}`,
    "",
    "## Branch Locations",
    ...(locList.length
      ? locList.map(
          (l) =>
            `- **${l.name}**: ${formatAddr(l.address, l.name)}${l.phone ? ` | Phone: ${l.phone}` : ""}${l.google_maps_url ? ` | Google Maps: ${l.google_maps_url}` : ""}`
        )
      : ["- Primary clinic location listed on profile."]),
    "",
    "## Verified Doctors",
    ...(resources.length
      ? resources.slice(0, 25).map(
          (d) =>
            `- **${String(d.name || "Doctor")}** — ${String(d.specialization || "General Medicine")}${d.qualifications ? ` (${String(d.qualifications)})` : ""}`
        )
      : ["- Active doctors available on booking page."]),
    "",
    "## Services & Transparent Fees",
    ...(services.length
      ? services.slice(0, 25).map((s) => {
          const price = typeof s.price_paise === "number" && s.price_paise > 0 ? `₹${Math.round(s.price_paise / 100)}` : "Contact clinic";
          const dur = typeof s.duration_minutes === "number" && s.duration_minutes > 0 ? ` (${s.duration_minutes} mins)` : "";
          return `- **${String(s.name || "Consultation")}**: ${price}${dur}`;
        })
      : ["- Consultation services listed on booking page."]),
  ];

  if (faqs && faqs.length > 0) {
    lines.push("", "## Verified Patient FAQs");
    for (const f of faqs) {
      lines.push(`- **Q: ${String(f.title || "FAQ")}** — ${String(f.content || "").replace(/\s+/g, " ").trim()}`);
    }
  }

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, s-maxage=1800, stale-while-revalidate=3600",
    },
  });
}
