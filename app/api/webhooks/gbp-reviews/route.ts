import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { draftZeroPhiReviewReply } from "@/lib/geo/zero-phi-reply";

export const dynamic = "force-dynamic";

/**
 * Same-project Google Cloud Pub/Sub webhook receiver for Google Business Profile new review events.
 */
export async function POST(request: Request) {
  const configuredSecret = process.env.GBP_PUBSUB_SECRET?.trim();
  const incomingToken = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();

  if (!configuredSecret || configuredSecret.length < 16) {
    return NextResponse.json({ error: "GBP webhook secret not configured" }, { status: 500 });
  }
  if (!timingSafeTokenEqual(incomingToken, configuredSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    locationName?: string;
    reviewId?: string;
    reviewerName?: string;
    rating?: number;
    comment?: string;
  };

  if (!body.locationName || !body.reviewId) {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const admin = createAdminClient();
  const { data: conn } = await admin
    .from("gbp_connections")
    .select("organization_id, location_id, organization:organizations(name)")
    .eq("gbp_location_name", body.locationName)
    .maybeSingle();

  if (!conn) {
    return NextResponse.json({ ok: true, unmatched: true });
  }

  const geoEnt = await checkFeatureEntitlement(String(conn.organization_id), "geo_ai_growth").catch(() => null);
  const revEnt = geoEnt?.allowed
    ? geoEnt
    : await checkFeatureEntitlement(String(conn.organization_id), "google_reviews_enabled").catch(() => null);
  if (!revEnt?.allowed) {
    return NextResponse.json({ ok: true, skipped: "plan_inactive_for_gbp" });
  }

  const orgObj = Array.isArray((conn as any).organization) ? (conn as any).organization[0] : (conn as any).organization;
  const clinicName = String(orgObj?.name || "Clinic");
  const rating = Math.max(1, Math.min(5, Math.round(Number(body.rating ?? 5))));
  const draft = await draftZeroPhiReviewReply({
    clinicName,
    reviewerName: body.reviewerName || "Patient",
    rating,
    reviewText: body.comment || "",
    language: "en",
  });

  await admin.from("gbp_reviews").upsert(
    {
      organization_id: conn.organization_id,
      location_id: conn.location_id,
      external_review_id: body.reviewId,
      reviewer_name: String(body.reviewerName || "Patient").slice(0, 120),
      rating,
      review_text: body.comment ? String(body.comment).slice(0, 2000) : null,
      ai_reply_draft: draft.draft,
      reply_language: draft.language,
      reply_state: "DRAFT",
      phi_guard_passed: draft.phiGuardPassed,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "organization_id,external_review_id" }
  );

  return NextResponse.json({ ok: true });
}
