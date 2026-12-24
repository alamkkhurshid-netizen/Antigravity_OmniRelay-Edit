import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import { runGeoGridScan, type GridSize } from "@/lib/reviews/geo-grid";

export async function GET(request: Request) {
  const gate = await requireClinicMember("member");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { organization } = gate;

  const ent = await checkFeatureEntitlement(organization.id, "google_reviews_enabled");
  if (!ent.allowed) {
    return NextResponse.json(
      { error: ent.reason || "Local Geo-Grid SEO requires Pro Growth Suite or higher.", code: "UPGRADE_REQUIRED", required_plan: "pro_growth" },
      { status: 402 }
    );
  }

  const { searchParams } = new URL(request.url);
  const locationId = searchParams.get("locationId");

  const admin = createAdminClient();
  let query = admin
    .from("geo_grid_scans")
    .select("*")
    .eq("organization_id", organization.id)
    .order("created_at", { ascending: false })
    .limit(20);

  if (locationId) {
    query = query.eq("location_id", locationId);
  }

  const { data: scans, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({
    dataforseoConfigured: Boolean(
      process.env.DATAFORSEO_LOGIN?.trim() && process.env.DATAFORSEO_PASSWORD?.trim()
    ),
    scans: scans || [],
  });
}

export async function POST(request: Request) {
  const gate = await requireClinicMember("admin");
  if (!gate.ok) {
    return NextResponse.json({ error: gate.error }, { status: gate.status });
  }
  const { organization } = gate;

  const ent = await checkFeatureEntitlement(organization.id, "google_reviews_enabled");
  if (!ent.allowed) {
    return NextResponse.json(
      { error: ent.reason || "Local Geo-Grid SEO requires Pro Growth Suite or higher.", code: "UPGRADE_REQUIRED", required_plan: "pro_growth" },
      { status: 402 }
    );
  }

  try {
    const body = (await request.json()) as {
      locationId?: string;
      keyword?: string;
      gridSize?: number;
      radiusKm?: number;
      centerLat?: number;
      centerLng?: number;
    };
    if (body.centerLat !== undefined && (!Number.isFinite(Number(body.centerLat)) || Number(body.centerLat) < -90 || Number(body.centerLat) > 90)) {
      return NextResponse.json({ error: "Invalid centerLat coordinate." }, { status: 400 });
    }
    if (body.centerLng !== undefined && (!Number.isFinite(Number(body.centerLng)) || Number(body.centerLng) < -180 || Number(body.centerLng) > 180)) {
      return NextResponse.json({ error: "Invalid centerLng coordinate." }, { status: 400 });
    }

    const keyword = body.keyword?.trim();
    if (!body.locationId || !keyword) {
      return NextResponse.json(
        { error: "Location and search keyword are required." },
        { status: 400 }
      );
    }

    const gridSize = (body.gridSize === 5 || body.gridSize === 7 ? body.gridSize : 3) as GridSize;
    const radiusKm = Math.min(50, Math.max(0.5, Number(body.radiusKm || 2)));
    const centerLat = Number(body.centerLat);
    const centerLng = Number(body.centerLng);

    if (!Number.isFinite(centerLat) || !Number.isFinite(centerLng)) {
      return NextResponse.json(
        { error: "Valid center latitude and longitude are required." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: location } = await admin
      .from("business_locations")
      .select("id, name, google_place_id")
      .eq("id", body.locationId)
      .eq("organization_id", organization.id)
      .maybeSingle();

    if (!location) {
      return NextResponse.json({ error: "Location not found." }, { status: 404 });
    }

    // Persist coordinates on the location for future scans
    await admin
      .from("business_locations")
      .update({ latitude: centerLat, longitude: centerLng })
      .eq("id", location.id)
      .eq("organization_id", organization.id);

    const scanResult = await runGeoGridScan({
      centerLat,
      centerLng,
      gridSize,
      radiusKm,
      keyword,
      businessName: location.name || organization.name || "Clinic",
      googlePlaceId: location.google_place_id || null,
    });

    const { data: inserted, error: insertError } = await admin
      .from("geo_grid_scans")
      .insert({
        organization_id: organization.id,
        location_id: location.id,
        keyword,
        grid_size: gridSize,
        radius_km: radiusKm,
        center_lat: centerLat,
        center_lng: centerLng,
        business_name: location.name || organization.name || "Clinic",
        google_place_id: location.google_place_id || null,
        avg_rank: scanResult.avgRank,
        top3_share: scanResult.top3Share,
        solv_score: scanResult.solvScore,
        source: scanResult.source,
        points: scanResult.points,
      })
      .select("*")
      .single();

    if (insertError) {
      return NextResponse.json({ error: insertError.message }, { status: 400 });
    }

    return NextResponse.json({ scan: inserted });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to run geo-grid scan." },
      { status: 500 }
    );
  }
}
