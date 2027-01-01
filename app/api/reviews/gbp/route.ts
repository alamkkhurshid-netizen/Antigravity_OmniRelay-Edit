import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { NO_STORE_HEADERS, UUID_RE } from "@/lib/patient/security";
import {
  draftZeroPhiReviewReply,
  validateZeroPhiReviewReply,
  type ReplyLanguage,
} from "@/lib/geo/zero-phi-reply";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status, headers: NO_STORE_HEADERS });
  }
  const { organization } = gate;

  const geoEnt = await checkFeatureEntitlement(organization.id, "geo_ai_growth").catch(() => null);
  if (!geoEnt?.allowed) {
    return NextResponse.json(
      { error: geoEnt?.reason || "Google Business Profile AI Inbox requires the GEO add-on or Specialty Flagship plan.", code: "UPGRADE_REQUIRED" },
      { status: 402, headers: NO_STORE_HEADERS }
    );
  }
  const admin = createAdminClient();
  const locationId = new URL(request.url).searchParams.get("locationId")?.trim() || "";

  let reviewsQ = admin
    .from("gbp_reviews")
    .select("*")
    .eq("organization_id", organization.id)
    .order("review_created_at", { ascending: false })
    .limit(50);
  if (UUID_RE.test(locationId)) reviewsQ = reviewsQ.eq("location_id", locationId);

  let postsQ = admin
    .from("gbp_local_posts")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(20);
  if (UUID_RE.test(locationId)) postsQ = postsQ.eq("location_id", locationId);

  const [connRes, revRes, postsRes] = await Promise.all([
    admin.from("gbp_connections").select("id, location_id, google_account_id, gbp_location_name, api_status, qpm_limit, last_synced_at, last_error").eq("organization_id", organization.id),
    reviewsQ,
    postsQ,
  ]);

  if (connRes.error && /relation|does not exist/i.test(connRes.error.message || "")) {
    return NextResponse.json(
      { migrationPending: true, connections: [], reviews: [], posts: [] },
      { headers: NO_STORE_HEADERS }
    );
  }

  return NextResponse.json(
    {
      connections: connRes.data ?? [],
      reviews: revRes.data ?? [],
      posts: postsRes.data ?? [],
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
    checkFeatureEntitlement(organization.id, "geo_ai_growth"),
  ]);
  if (!ent.allowed) {
    return NextResponse.json(
      { error: ent.reason || "GBP API Autopilot requires the GEO/AEO Growth Add-On or Specialty Flagship plan." },
      { status: 402, headers: NO_STORE_HEADERS }
    );
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action ?? "").trim();

  if (action === "draft_reply") {
    const reviewId = String(body.reviewId ?? "").trim();
    const language: ReplyLanguage =
      body.language === "hi" || body.language === "bn" ? body.language : "en";
    if (!UUID_RE.test(reviewId)) {
      return NextResponse.json({ error: "Valid reviewId is required." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const { data: rev } = await admin
      .from("gbp_reviews")
      .select("*")
      .eq("id", reviewId)
      .eq("organization_id", organization.id)
      .maybeSingle();
    if (!rev) {
      return NextResponse.json({ error: "Review not found." }, { status: 404, headers: NO_STORE_HEADERS });
    }

    const res = await draftZeroPhiReviewReply({
      clinicName: organization.name,
      reviewerName: String(rev.reviewer_name || "Patient"),
      rating: Number(rev.rating || 5),
      reviewText: String(rev.review_text || ""),
      language,
    });

    await admin
      .from("gbp_reviews")
      .update({
        ai_reply_draft: res.draft,
        reply_language: res.language,
        phi_guard_passed: res.phiGuardPassed,
        reply_state: rev.reply_state === "NONE" ? "DRAFT" : rev.reply_state,
        updated_at: new Date().toISOString(),
      })
      .eq("id", rev.id)
      .eq("organization_id", organization.id);

    return NextResponse.json({ ok: true, ...res }, { headers: NO_STORE_HEADERS });
  }

  if (action === "submit_reply") {
    const reviewId = String(body.reviewId ?? "").trim();
    const replyText = String(body.replyText ?? "").trim().slice(0, 1500);
    if (!UUID_RE.test(reviewId) || !replyText) {
      return NextResponse.json({ error: "Valid reviewId and replyText are required." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const phiCheck = validateZeroPhiReviewReply(replyText);
    if (!phiCheck.safe) {
      return NextResponse.json(
        {
          error: `Blocked by Zero-PHI / Google Policy Guard: ${phiCheck.violations.join(" ")}`,
          violations: phiCheck.violations,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { data: rev } = await admin
      .from("gbp_reviews")
      .select("id, location_id, external_review_id")
      .eq("id", reviewId)
      .eq("organization_id", organization.id)
      .maybeSingle();
    if (!rev) {
      return NextResponse.json({ error: "Review not found." }, { status: 404, headers: NO_STORE_HEADERS });
    }

    const { data: conn } = await admin
      .from("gbp_connections")
      .select("api_status, qpm_limit, gbp_location_name")
      .eq("organization_id", organization.id)
      .eq("location_id", rev.location_id)
      .maybeSingle();

    const apiReady = conn?.api_status === "connected" && Number(conn?.qpm_limit ?? 0) > 0;
    const nextState = apiReady ? "PENDING" : "DRAFT";

    const { data: updated, error } = await admin
      .from("gbp_reviews")
      .update({
        reply_text: replyText,
        phi_guard_passed: true,
        reply_state: nextState,
        policy_violation_reason: apiReady ? null : "Saved locally: awaiting Google GBP API QPM approval & OAuth connection.",
        updated_at: new Date().toISOString(),
      })
      .eq("id", rev.id)
      .eq("organization_id", organization.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
    }

    return NextResponse.json({ ok: true, review: updated, apiReady }, { headers: NO_STORE_HEADERS });
  }

  if (action === "create_post") {
    const locationId = String(body.locationId ?? "").trim();
    const summary = String(body.summary ?? "").trim().slice(0, 1400);
    const ctaType = ["BOOK", "CALL", "LEARN_MORE"].includes(String(body.ctaType))
      ? String(body.ctaType)
      : "BOOK";
    if (!UUID_RE.test(locationId) || !summary) {
      return NextResponse.json({ error: "Valid locationId and summary are required." }, { status: 400, headers: NO_STORE_HEADERS });
    }

    const { data: ownedLoc } = await admin
      .from("business_locations")
      .select("id")
      .eq("id", locationId)
      .eq("organization_id", organization.id)
      .maybeSingle();
    if (!ownedLoc) {
      return NextResponse.json({ error: "Location not found for this organization." }, { status: 404, headers: NO_STORE_HEADERS });
    }

    const phiCheck = validateZeroPhiReviewReply(summary);
    if (!phiCheck.safe) {
      return NextResponse.json(
        { error: `Post blocked by policy guard: ${phiCheck.violations.join(" ")}` },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const { data: bp } = await admin
      .from("booking_pages")
      .select("slug")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .limit(1)
      .maybeSingle();

    const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || "https://synthycon.com").replace(/\/+$/, "");
    const ctaUrl = bp?.slug
      ? `${siteUrl}/book/${bp.slug}?source=gbp_post&utm_source=google_maps&utm_medium=gbp_post`
      : `${siteUrl}/clinics`;

    const { data: post, error } = await admin
      .from("gbp_local_posts")
      .insert({
        organization_id: organization.id,
        location_id: locationId,
        topic_type: "STANDARD",
        summary,
        call_to_action_type: ctaType,
        call_to_action_url: ctaUrl,
        recurrence_info: body.recurrenceInfo || null,
        scheduled_for: body.scheduledFor ? String(body.scheduledFor) : new Date().toISOString(),
        status: "scheduled",
        created_by: user.id,
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE_HEADERS });
    }
    return NextResponse.json({ ok: true, post }, { status: 201, headers: NO_STORE_HEADERS });
  }

  return NextResponse.json({ error: "Unsupported GBP action." }, { status: 400, headers: NO_STORE_HEADERS });
}
