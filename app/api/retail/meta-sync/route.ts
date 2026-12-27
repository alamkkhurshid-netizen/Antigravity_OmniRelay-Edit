import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { buildMetaCatalogBatchPayload, RetailProduct } from "@/lib/retail/catalog";

export async function POST(request: Request) {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { supabase, organization } = gate;

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const orgExtra = (organization.extra || {}) as Record<string, unknown>;
    if (orgExtra.business_category !== "Retail & e-commerce" && orgExtra.whatsapp_catalog_enabled !== true) {
      return NextResponse.json({ error: "Retail catalog sync is not enabled for this workspace." }, { status: 403 });
    }
    const storedCatalogId = String((orgExtra.meta_catalog_id as string) || "").trim();
    const rawCatalogId = body.access_token
      ? String((body.catalog_id as string) || storedCatalogId).trim()
      : storedCatalogId;
    const accessToken = (body.access_token as string) || (storedCatalogId ? process.env.META_ACCESS_TOKEN : undefined);

    // Fetch all active products
    const { data: products, error } = await supabase
      .from("retail_products")
      .select("*")
      .eq("organization_id", organization.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const productList = (products || []) as RetailProduct[];
    const batchPayload = buildMetaCatalogBatchPayload(productList);

    // If Meta Catalog ID and Access Token are available, sync directly via Meta Graph API v21.0
    if (rawCatalogId && accessToken) {
      if (!/^\d{5,30}$/.test(rawCatalogId)) {
        return NextResponse.json({ error: "Invalid numeric Meta catalog_id." }, { status: 400 });
      }
      const metaUrl = `https://graph.facebook.com/v21.0/${rawCatalogId}/batch`;
      const res = await fetch(metaUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify(batchPayload),
      });

      const metaRes = await res.json();
      return NextResponse.json({
        success: res.ok,
        synced_count: productList.length,
        meta_response: metaRes,
      });
    }

    // In testing or without direct catalog ID, return the formatted feed batch
    return NextResponse.json({
      success: true,
      synced_count: productList.length,
      mode: "payload_generated",
      feed_url: `/api/retail/catalog?org_id=${organization.id}`,
      batch_payload: batchPayload,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
