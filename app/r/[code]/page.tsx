import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { generateReviewShortCode, resolveGoogleReviewUrl } from "@/lib/reviews/links";
import { ReviewLandingClient } from "@/components/reviews/review-landing-client";

export const dynamic = "force-dynamic";

const BOT_UA_RE = /whatsapp|facebookexternalhit|facebot|googlebot|bingbot|twitterbot|slackbot|telegrambot|discordbot|linkedinbot|applebot|bot|crawler|spider|preview/i;

export default async function ReviewLandingPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const hdrs = await headers();
  const isBot = BOT_UA_RE.test(hdrs.get("user-agent") || "");
  const admin = createAdminClient();

  // Case 1: Walk-in QR code (loc-<locationId>)
  if (code.startsWith("loc-")) {
    const locationId = code.slice(4);
    const { data: location } = await admin
      .from("business_locations")
      .select("id, name, organization_id, google_place_id, google_review_url, google_maps_url, organization:organizations(name)")
      .eq("id", locationId)
      .maybeSingle();

    if (!location) notFound();

    const org = (Array.isArray(location.organization) ? location.organization[0] : location.organization) as
      | { name?: string }
      | null;

    const nowIso = new Date().toISOString();
    const { data: qrRow } = isBot
      ? { data: null }
      : await admin
          .from("review_requests")
          .insert({
            organization_id: location.organization_id,
            location_id: location.id,
            customer_name: "Walk-in QR Visitor",
            channel: "qr",
            status: "clicked",
            short_code: generateReviewShortCode("qr"),
            scheduled_for: nowIso,
            sent_at: nowIso,
            clicked_at: nowIso,
          })
          .select("id")
          .maybeSingle();

    return (
      <ReviewLandingClient
        organizationId={location.organization_id}
        organizationName={org?.name || "Our Clinic"}
        locationId={location.id}
        locationName={location.name}
        googleReviewUrl={resolveGoogleReviewUrl(location)}
        reviewRequestId={qrRow?.id ?? null}
      />
    );
  }

  // Case 2: Individual tracked review invite (rv_...)
  const { data: req } = await admin
    .from("review_requests")
    .select(`
      id, organization_id, location_id, customer_name, status, clicked_at,
      location:business_locations(id, name, google_place_id, google_review_url, google_maps_url),
      organization:organizations(name)
    `)
    .eq("short_code", code)
    .maybeSingle();

  if (!req) notFound();

  if (!req.clicked_at && !isBot) {
    await admin
      .from("review_requests")
      .update({
        clicked_at: new Date().toISOString(),
        status: req.status === "sent" || req.status === "queued" ? "clicked" : req.status,
        updated_at: new Date().toISOString(),
      })
      .eq("id", req.id);
  }

  const loc = (Array.isArray(req.location) ? req.location[0] : req.location) as {
    id: string;
    name: string;
    google_place_id?: string | null;
    google_review_url?: string | null;
    google_maps_url?: string | null;
  } | null;

  const org = (Array.isArray(req.organization) ? req.organization[0] : req.organization) as
    | { name?: string }
    | null;

  if (!loc) notFound();

  return (
    <ReviewLandingClient
      organizationId={req.organization_id}
      organizationName={org?.name || "Our Clinic"}
      locationId={loc.id}
      locationName={loc.name}
      googleReviewUrl={resolveGoogleReviewUrl(loc)}
      reviewRequestId={req.id}
      customerName={req.customer_name}
    />
  );
}
