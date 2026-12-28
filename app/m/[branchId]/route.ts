import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isSafeGoogleMapsUrl } from "@/lib/whatsapp/short-links";

export const dynamic = "force-dynamic";

const SECURE_REDIRECT_HEADERS = {
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-store, no-cache, must-revalidate",
  "X-Robots-Tag": "noindex, nofollow",
};

export async function GET(
  _request: Request,
  context: { params: Promise<{ branchId: string }> }
) {
  const { branchId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(branchId || "")) {
    return NextResponse.json({ error: "Location not found" }, { status: 404, headers: SECURE_REDIRECT_HEADERS });
  }

  const admin = createAdminClient();
  const { data: loc } = await admin
    .from("business_locations")
    .select("google_maps_url, google_review_url, location_type, parent_branch_id, active")
    .eq("id", branchId)
    .eq("active", true)
    .maybeSingle();

  let candidateUrl = loc?.google_maps_url || loc?.google_review_url || "";
  if (!isSafeGoogleMapsUrl(candidateUrl) && loc?.parent_branch_id) {
    const { data: parentLoc } = await admin
      .from("business_locations")
      .select("google_maps_url, google_review_url")
      .eq("id", loc.parent_branch_id)
      .eq("active", true)
      .maybeSingle();
    candidateUrl = parentLoc?.google_maps_url || parentLoc?.google_review_url || "";
  }
  if (!isSafeGoogleMapsUrl(candidateUrl)) {
    return NextResponse.json(
      { error: "Verified Google Maps location is not configured for this branch." },
      { status: 404, headers: SECURE_REDIRECT_HEADERS }
    );
  }

  return NextResponse.redirect(candidateUrl, {
    status: 302,
    headers: SECURE_REDIRECT_HEADERS,
  });
}
