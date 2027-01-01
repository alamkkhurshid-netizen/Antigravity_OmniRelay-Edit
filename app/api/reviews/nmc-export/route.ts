import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { NO_STORE_HEADERS } from "@/lib/patient/security";
import { isWithinIstQuietHours } from "@/lib/reviews/dispatcher";

export const dynamic = "force-dynamic";

function csvEscape(value: unknown): string {
  let s = String(value ?? "").replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export async function GET(request: Request) {
  const gate = await requireClinicMember("admin");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { organization } = gate;

  const revEnt = await checkFeatureEntitlement(organization.id, "google_reviews_enabled").catch(() => null);
  if (!revEnt?.allowed) {
    return NextResponse.json(
      { error: revEnt?.reason || "NMC/GEO compliance export requires Reviews & Growth access.", code: "UPGRADE_REQUIRED" },
      { status: 402, headers: NO_STORE_HEADERS }
    );
  }
  const format = new URL(request.url).searchParams.get("format") || "json";

  const admin = createAdminClient();
  const ninetyDaysAgo = new Date(Date.now() - 90 * 86400000).toISOString();

  const [locsRes, resourcesRes, profilesRes, faqsRes, reqsRes, gbpRevsRes, waSettingsRes] =
    await Promise.all([
      admin
        .from("business_locations")
        .select("id, name, phone, google_place_id, google_maps_url, review_automation_enabled")
        .eq("organization_id", organization.id)
        .eq("active", true),
      admin
        .from("booking_resources")
        .select("id, name")
        .eq("organization_id", organization.id)
        .eq("active", true),
      admin
        .from("provider_profiles")
        .select("resource_id, specialization, qualifications, registration_number")
        .eq("organization_id", organization.id),
      admin
        .from("rag_knowledge_items")
        .select("id, title, source_type, status, updated_at")
        .eq("organization_id", organization.id)
        .eq("status", "approved")
        .limit(100),
      admin
        .from("review_requests")
        .select("id, status, channel, sent_at, created_at")
        .eq("organization_id", organization.id)
        .gte("created_at", ninetyDaysAgo)
        .order("created_at", { ascending: false })
        .limit(500),
      admin
        .from("gbp_reviews")
        .select("id, rating, reply_state, phi_guard_passed, updated_at")
        .eq("organization_id", organization.id)
        .order("updated_at", { ascending: false })
        .limit(200),
      admin
        .from("whatsapp_booking_settings")
        .select("day1_experience_mode, skip_blind_day0_reviews")
        .eq("organization_id", organization.id)
        .maybeSingle(),
    ]);

  const profileMap = new Map<
    string,
    { specialization?: string | null; qualifications?: string | null; registration_number?: string | null }
  >();
  for (const p of (profilesRes.data ?? []) as any[]) {
    profileMap.set(String(p.resource_id), p);
  }

  const doctors = ((resourcesRes.data ?? []) as Array<{ id: string; name: string }>).map((r) => {
    const prof = profileMap.get(String(r.id));
    return {
      id: r.id,
      name: r.name,
      specialization: prof?.specialization || null,
      qualifications: prof?.qualifications || null,
      registration_number: prof?.registration_number || null,
    };
  });

  const requests = (reqsRes.data ?? []) as Array<{
    id: string;
    status: string;
    channel: string;
    sent_at: string | null;
    created_at: string;
  }>;
  const quietHoursViolations = requests.filter(
    (r) => r.sent_at && !isWithinIstQuietHours(new Date(r.sent_at))
  ).length;

  const gbpReviews = (gbpRevsRes.data ?? []) as Array<{
    id: string;
    rating: number;
    reply_state: string;
    phi_guard_passed: boolean | null;
  }>;
  const zeroPhiPassedCount = gbpReviews.filter((r) => r.phi_guard_passed === true).length;
  const zeroPhiAllPassed = gbpReviews.length === 0 || zeroPhiPassedCount === gbpReviews.length;

  const day1Mode = String((waSettingsRes.data as any)?.day1_experience_mode || "off");
  const sentimentGatingEnabled =
    day1Mode !== "off" && (waSettingsRes.data as any)?.skip_blind_day0_reviews !== false;

  const report = {
    generatedAt: new Date().toISOString(),
    organization: { id: organization.id, name: organization.name },
    compliance: {
      nmcEthicsStandard: "R-13014/01/2024-Ethics (Oct 2026)",
      sentimentGatingEnabled,
      quietHoursWindowIst: "09:00-20:00 IST",
      reviewRequests90d: requests.length,
      quietHoursViolations90d: quietHoursViolations,
      gbpRepliesAudited: gbpReviews.length,
      zeroPhiGuardPassedCount: zeroPhiPassedCount,
    },
    branches: locsRes.data ?? [],
    doctors,
    approvedFaqsCount: (faqsRes.data ?? []).length,
  };

  if (format === "csv") {
    const rows = [
      ["Section", "Identifier", "Detail", "ComplianceStatus"],
      ...report.branches.map((b: any) => [
        "Branch",
        b.name,
        b.google_maps_url || b.google_place_id || b.phone || "No Maps URL",
        b.google_maps_url || b.google_place_id ? "VERIFIED" : "NEEDS_MAPS_LINK",
      ]),
      ...report.doctors.map((d) => [
        "Doctor",
        d.name,
        `${d.specialization || "General"} | ${d.qualifications || "No qualifications"} | Reg: ${d.registration_number || "MISSING"}`,
        d.qualifications && d.registration_number ? "OK" : "ADD_CREDENTIALS",
      ]),
      [
        "SentimentGatingCheck",
        "Day+1 Mode",
        `day1_experience_mode=${day1Mode}`,
        sentimentGatingEnabled ? "REVIEW_NEEDED" : "PASS",
      ],
      [
        "ReviewQuietHours",
        "Last 90 Days",
        `Total=${report.compliance.reviewRequests90d}, Violations=${quietHoursViolations}`,
        quietHoursViolations === 0 ? "PASS" : "REVIEW_NEEDED",
      ],
      [
        "ZeroPhiReplies",
        "GBP Reviews",
        `Audited=${report.compliance.gbpRepliesAudited}, Passed=${zeroPhiPassedCount}`,
        zeroPhiAllPassed ? "PASS" : "REVIEW_NEEDED",
      ],
    ];
    const csv = rows.map((r) => r.map(csvEscape).join(",")).join("\n");
    return new NextResponse(csv, {
      headers: {
        ...NO_STORE_HEADERS,
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="nmc-geo-audit-${organization.id}.csv"`,
      },
    });
  }

  return NextResponse.json(report, { headers: NO_STORE_HEADERS });
}
