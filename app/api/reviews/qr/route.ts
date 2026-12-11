import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { buildLocationQrLandingUrl, generateQrDataUrl, generateQrSvg, resolveGoogleReviewUrl } from "@/lib/reviews/links";

export async function GET(request: Request) {
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || !organization) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ent = await checkFeatureEntitlement(organization.id, "google_reviews_enabled");
  if (!ent.allowed) {
    return NextResponse.json(
      { error: ent.reason || "Google Review QR requires Pro Growth Suite or higher.", code: "UPGRADE_REQUIRED", required_plan: "pro_growth" },
      { status: 402 }
    );
  }

  const url = new URL(request.url);
  const locationId = url.searchParams.get("locationId");
  const format = url.searchParams.get("format") || "json";

  if (!locationId) {
    return NextResponse.json({ error: "locationId is required" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: location, error } = await admin
    .from("business_locations")
    .select("id, name, organization_id, google_place_id, google_review_url, google_maps_url")
    .eq("id", locationId)
    .eq("organization_id", organization.id)
    .maybeSingle();

  if (error || !location) {
    return NextResponse.json({ error: "Location not found" }, { status: 404 });
  }

  const googleReviewUrl = resolveGoogleReviewUrl(location);
  const origin = url.origin;
  const landingUrl = buildLocationQrLandingUrl(location.id, origin);
  const svg = await generateQrSvg(landingUrl);

  if (format === "svg") {
    return new NextResponse(svg, {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Content-Disposition": `attachment; filename="review-qr-${location.id.slice(0, 8)}.svg"`,
      },
    });
  }

  const dataUrl = await generateQrDataUrl(landingUrl);
  return NextResponse.json({
    locationId: location.id,
    locationName: location.name,
    landingUrl,
    googleReviewUrl,
    svg,
    dataUrl,
  });
}
