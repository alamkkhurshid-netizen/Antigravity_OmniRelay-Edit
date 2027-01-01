import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { NO_STORE_HEADERS } from "@/lib/patient/security";
import { runAiVisibilityAudit } from "@/lib/geo/audit-engine";
import { computeClinicTechnicalGeoScore } from "@/lib/geo/schema-builder";
import { notifyIndexNow } from "@/lib/geo/indexnow";

export const dynamic = "force-dynamic";

async function loadTechnicalSnapshot(admin: ReturnType<typeof createAdminClient>, organizationId: string) {
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString();
  const [{ data: bp }, { data: locs }, { data: res }, { data: svcs }, { data: faqs }, { count: revCount }] =
    await Promise.all([
      admin.from("booking_pages").select("slug").eq("organization_id", organizationId).eq("active", true).limit(1).maybeSingle(),
      admin.from("business_locations").select("id, address, phone, google_place_id, google_review_url, google_maps_url").eq("organization_id", organizationId).eq("active", true),
      admin.from("booking_resources").select("id").eq("organization_id", organizationId).eq("active", true),
      admin.from("organization_services").select("id").eq("organization_id", organizationId).eq("active", true),
      admin.from("rag_knowledge_items").select("id").eq("organization_id", organizationId).eq("status", "approved"),
      admin.from("review_requests").select("*", { count: "exact", head: true }).eq("organization_id", organizationId).gte("created_at", thirtyDaysAgo),
    ]);

  const locList = locs ?? [];
  const hasAddressAndPhone = locList.some((l: any) => Boolean(l.phone) && Boolean(l.address));
  const hasGoogleReviewUrl = locList.some((l: any) => Boolean(l.google_review_url || l.google_place_id || l.google_maps_url));

  const context = {
    slug: bp?.slug || null,
    hasLocations: locList.length > 0,
    hasAddressAndPhone,
    hasGoogleReviewUrl,
    doctorCount: (res ?? []).length,
    serviceCount: (svcs ?? []).length,
    faqCount: (faqs ?? []).length,
    recentReviews30d: revCount ?? 0,
  };

  return { context, score: computeClinicTechnicalGeoScore(context), mainLoc: locList[0] as any };
}

export async function GET() {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { organization } = gate;

  const geoEnt = await checkFeatureEntitlement(organization.id, "geo_ai_growth").catch(() => null);
  if (!geoEnt?.allowed) {
    return NextResponse.json(
      { error: geoEnt?.reason || "GEO & AEO Radar requires the GEO Standalone add-on or Specialty Flagship plan.", code: "UPGRADE_REQUIRED" },
      { status: 402, headers: NO_STORE_HEADERS }
    );
  }

  const admin = createAdminClient();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString();

  const [tech, auditsRes, attrRes, svcsRes] = await Promise.all([
    loadTechnicalSnapshot(admin, organization.id),
    admin
      .from("ai_visibility_audits")
      .select("id, share_code, clinic_name, city, locality, specialty, competitors, overall_mention_rate, gemini_score, openai_score, perplexity_score, readiness_score, citations, fact_drift_alerts, engine_status, summary_text, created_at")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(12),
    admin
      .from("appointments")
      .select("id, status, service_id, attribution_metadata, created_at")
      .eq("organization_id", organization.id)
      .not("attribution_metadata", "is", null)
      .gte("created_at", thirtyDaysAgo)
      .limit(500),
    admin
      .from("organization_services")
      .select("id, price_paise")
      .eq("organization_id", organization.id)
      .limit(100),
  ]);

  const svcPriceMap = new Map<string, number>();
  for (const s of (svcsRes.data ?? []) as Array<{ id: string; price_paise?: number | null }>) {
    if (typeof s.price_paise === "number" && s.price_paise > 0) {
      svcPriceMap.set(String(s.id), s.price_paise);
    }
  }

  const attrBuckets: Record<string, { bookings: number; revenuePaise: number }> = {};
  for (const a of (attrRes.data ?? []) as any[]) {
    if (a.status === "cancelled") continue;
    const grp = String(a.attribution_metadata?.channel_group || "organic_or_direct");
    if (!attrBuckets[grp]) attrBuckets[grp] = { bookings: 0, revenuePaise: 0 };
    attrBuckets[grp].bookings += 1;
    attrBuckets[grp].revenuePaise += a.service_id ? svcPriceMap.get(String(a.service_id)) || 0 : 0;
  }

  return NextResponse.json(
    {
      entitySlug: tech.context.slug,
      technicalReadiness: tech.score,
      audits: auditsRes.error ? [] : (auditsRes.data ?? []),
      attribution30d: attrBuckets,
    },
    { headers: NO_STORE_HEADERS }
  );
}

export async function POST(request: Request) {
  const gate = await requireClinicMember("admin");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { organization, user } = gate;

  const admin = createAdminClient();
  const [{ data: _orgGeo }, ent] = await Promise.all([
    admin.from("organizations").select("geo_audit_enabled").eq("id", organization.id).maybeSingle(),
    checkFeatureEntitlement(organization.id, "geo_ai_growth").catch(() => null),
  ]);
  if (!ent?.allowed) {
    return NextResponse.json(
      { error: ent?.reason || "AI Search (GEO/AEO) & Visibility Radar requires the GEO/AEO Growth Add-On or Specialty Flagship plan." },
      { status: 402, headers: NO_STORE_HEADERS }
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "run_audit");
  const tech = await loadTechnicalSnapshot(admin, organization.id);

  if (action === "ping_indexnow") {
    if (!tech.context.slug) {
      return NextResponse.json({ error: "Public clinic slug must be active before IndexNow ping." }, { status: 400, headers: NO_STORE_HEADERS });
    }
    const res = await notifyIndexNow([
      `/clinics/${tech.context.slug}`,
      `/book/${tech.context.slug}`,
    ]);
    return NextResponse.json({ ok: true, indexnow: res }, { headers: NO_STORE_HEADERS });
  }

  // Enforce per-clinic weekly call budget before executing multi-engine queries
  const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();
  const [{ data: orgMeta }, { count: weeklyCount }] = await Promise.all([
    admin.from("organizations").select("geo_weekly_call_budget").eq("id", organization.id).maybeSingle(),
    admin.from("ai_visibility_audits").select("*", { count: "exact", head: true }).eq("organization_id", organization.id).gte("created_at", weekAgo),
  ]);

  const budgetAuditsPerWeek = Math.max(1, Math.min(10, Math.floor(Number(orgMeta?.geo_weekly_call_budget ?? 30) / 10)));
  if ((weeklyCount ?? 0) >= budgetAuditsPerWeek) {
    return NextResponse.json(
      { error: `Weekly AI Visibility audit budget reached (${weeklyCount}/${budgetAuditsPerWeek}). Next slot unlocks cleanly next week.` },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }

  const city = String(body.city || tech.mainLoc?.address?.city || "Kolkata").trim().slice(0, 80);
  const locality = String(body.locality || tech.mainLoc?.address?.line1 || "").trim().slice(0, 80);
  const specialty = String(body.specialty || "Specialty Healthcare Clinic").trim().slice(0, 120);
  const competitors = Array.isArray(body.competitors)
    ? body.competitors.map((c) => String(c).trim()).filter(Boolean).slice(0, 3)
    : [];

  const report = await runAiVisibilityAudit({
    clinicName: organization.name,
    city,
    locality,
    specialty,
    competitors,
    languageFocus: String(body.languageFocus || "en"),
    targetPhone: tech.mainLoc?.phone || null,
    maxPrompts: 6,
    technicalContext: tech.context,
  });

  const { data: saved, error } = await admin
    .from("ai_visibility_audits")
    .insert({
      share_code: report.shareCode,
      organization_id: organization.id,
      is_prospect: false,
      clinic_name: report.clinicName,
      city: report.city,
      locality: report.locality,
      specialty: report.specialty,
      competitors: report.competitors,
      prompts_run: report.prompts,
      overall_mention_rate: report.overallMentionRate,
      gemini_score: report.geminiScore,
      openai_score: report.openaiScore,
      perplexity_score: report.perplexityScore,
      maps_score: report.mapsScore,
      readiness_score: report.readinessScore,
      technical_checks: report.technicalChecks,
      citations: report.topCitations,
      fact_drift_alerts: report.factDriftAlerts,
      engine_status: report.engineStatus,
      summary_text: report.summaryText,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ ok: true, audit: saved, report }, { status: 201, headers: NO_STORE_HEADERS });
}
