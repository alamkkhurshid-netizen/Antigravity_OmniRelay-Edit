import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { generateReviewShortCode, resolveGoogleReviewUrl } from "@/lib/reviews/links";
import { dispatchDueReviewRequests, type ReviewDispatchSummary } from "@/lib/reviews/dispatcher";

export async function GET() {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { organization } = gate;

  const revEnt = await checkFeatureEntitlement(organization.id, "google_reviews_enabled");
  if (!revEnt.allowed) {
    return NextResponse.json(
      { error: revEnt.reason || "5-Star Google Review Engine requires Pro Growth Suite or GEO/AEO Add-On.", code: "UPGRADE_REQUIRED" },
      { status: 402 }
    );
  }

  const admin = createAdminClient();
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const [locationsRes, requestsRes, feedbackRes] = await Promise.all([
    admin
      .from("business_locations")
      .select("id, name, address, phone, google_place_id, google_review_url, google_maps_url, review_automation_enabled, review_delay_minutes, review_cooldown_days, active")
      .eq("organization_id", organization.id)
      .eq("active", true)
      .order("name"),
    admin
      .from("review_requests")
      .select("id, location_id, customer_name, customer_phone, customer_email, channel, status, short_code, scheduled_for, sent_at, clicked_at, failure_reason, metadata, created_at, location:business_locations(name)")
      .eq("organization_id", organization.id)
      .gte("created_at", thirtyDaysAgo)
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("private_feedback")
      .select("id, location_id, rating, comment, customer_name, customer_contact, resolved, created_at, location:business_locations(name)")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const requests = requestsRes.data || [];
  const feedback = feedbackRes.data || [];
  const locations = (locationsRes.data || []).map((loc) => ({
    ...loc,
    resolved_review_url: resolveGoogleReviewUrl(loc),
  }));

  const sentCount = requests.filter((r) => ["sent", "clicked", "feedback_submitted"].includes(r.status)).length;
  const clickedCount = requests.filter((r) => Boolean(r.clicked_at) && r.channel !== "qr").length;
  const googleCtaClicks = requests.filter((r) => Boolean((r.metadata as Record<string, unknown> | null)?.google_cta_clicked_at)).length;
  const qrScans = requests.filter((r) => r.channel === "qr").length;
  const ctrPercent = sentCount > 0 ? Math.round((clickedCount / sentCount) * 100) : 0;

  return NextResponse.json({
    organization: {
      id: organization.id,
      name: organization.name,
      vertical: (organization as { vertical?: string }).vertical || "clinic",
    },
    kpis: {
      sent30d: sentCount,
      clicks30d: clickedCount,
      googleCtaClicks30d: googleCtaClicks,
      ctrPercent,
      qrScans30d: qrScans,
      privateFeedbackTotal: feedback.length,
      unresolvedFeedback: feedback.filter((f) => !f.resolved).length,
    },
    locations,
    requests,
    feedback,
  });
}

export async function POST(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { organization } = gate;

  const revEnt = await checkFeatureEntitlement(organization.id, "google_reviews_enabled");
  if (!revEnt.allowed) {
    return NextResponse.json(
      { error: revEnt.reason || "5-Star Google Review Engine requires Pro Growth Suite or GEO/AEO Add-On.", code: "UPGRADE_REQUIRED" },
      { status: 402 }
    );
  }

  try {
    const body = (await request.json()) as {
      locationId?: string;
      customerName?: string;
      customerPhone?: string;
      customerEmail?: string;
    };

    if (!body.locationId) {
      return NextResponse.json({ error: "Please select a location." }, { status: 400 });
    }
    if (!body.customerPhone?.trim() && !body.customerEmail?.trim()) {
      return NextResponse.json({ error: "Provide a phone number or email address." }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: loc } = await admin
      .from("business_locations")
      .select("id, google_place_id, google_review_url, google_maps_url")
      .eq("id", body.locationId)
      .eq("organization_id", organization.id)
      .maybeSingle();

    if (!loc || !resolveGoogleReviewUrl(loc)) {
      return NextResponse.json({ error: "Add a Google Review URL, Place ID, or Google Maps link for this location first." }, { status: 400 });
    }

    const phone = body.customerPhone?.trim() || null;
    const email = body.customerEmail?.trim() || null;
    const channel = phone && email ? "whatsapp_and_email" : phone ? "whatsapp" : "email";

    const { error: insertErr } = await admin.from("review_requests").insert({
      organization_id: organization.id,
      location_id: loc.id,
      customer_name: body.customerName?.trim() || "Valued Guest",
      customer_phone: phone,
      customer_email: email,
      channel,
      status: "queued",
      short_code: generateReviewShortCode("rv"),
      scheduled_for: new Date().toISOString(),
    });

    if (insertErr) {
      return NextResponse.json({ error: insertErr.message }, { status: 500 });
    }

    const summary: ReviewDispatchSummary = {
      swept: 0,
      enqueued: 1,
      dispatched: 0,
      skipped_cooldown: 0,
      failed: 0,
    };
    await dispatchDueReviewRequests(admin, summary);

    return NextResponse.json({ success: true, summary });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { organization } = gate;

  const revEnt = await checkFeatureEntitlement(organization.id, "google_reviews_enabled");
  if (!revEnt.allowed) {
    return NextResponse.json(
      { error: revEnt.reason || "5-Star Google Review Engine requires Pro Growth Suite or GEO/AEO Add-On.", code: "UPGRADE_REQUIRED" },
      { status: 402 }
    );
  }

  try {
    const body = (await request.json()) as { feedbackId?: string; resolved?: boolean };
    if (!body.feedbackId) {
      return NextResponse.json({ error: "feedbackId is required" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { error } = await admin
      .from("private_feedback")
      .update({ resolved: Boolean(body.resolved) })
      .eq("id", body.feedbackId)
      .eq("organization_id", organization.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
