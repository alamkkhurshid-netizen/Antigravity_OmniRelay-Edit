import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { StorefrontClient } from "./storefront-client";
import { RetailProduct, RetailCategory } from "@/lib/retail/catalog";

export const metadata = {
  title: "Online Store — Powered by Synthycon",
  description: "Browse products and order directly on WhatsApp.",
};

export default async function PublicStorefrontPage({
  params,
}: {
  params: Promise<{ workspace: string }>;
}) {
  const { workspace } = await params;
  const admin = createAdminClient();

  // 1. Resolve organization strictly by UUID or exact name/slug (no PostgREST .or() interpolation)
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(workspace);
  let org: { id: string; name: string; extra: unknown } | null = null;
  if (isUuid) {
    const { data } = await admin.from("organizations").select("id, name, extra").eq("id", workspace).maybeSingle();
    org = data;
  } else {
    const cleanName = decodeURIComponent(workspace).replace(/[,()*%]/g, " ").trim();
    if (cleanName) {
      const { data } = await admin.from("organizations").select("id, name, extra").ilike("name", cleanName).limit(1).maybeSingle();
      org = data;
    }
  }

  if (!org) {
    notFound();
  }

  const orgExtra = (org.extra || {}) as Record<string, unknown>;
  if (orgExtra.business_category !== "Retail & e-commerce" && orgExtra.whatsapp_catalog_enabled !== true) {
    notFound();
  }
  const storePhone = String(
    orgExtra.whatsapp_phone ||
    orgExtra.phone ||
    orgExtra.support_phone ||
    ""
  );

  // 2. Fetch active products
  const { data: rawProducts } = await admin
    .from("retail_products")
    .select("*, retail_categories(id, name, slug)")
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false });

  // 3. Fetch categories
  const { data: rawCategories } = await admin
    .from("retail_categories")
    .select("*")
    .eq("organization_id", org.id)
    .order("display_order", { ascending: true });

  const products = (rawProducts || []) as RetailProduct[];
  const categories = (rawCategories || []) as RetailCategory[];

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <StorefrontClient
        organization={{
          id: org.id,
          name: org.name || "Store",
          phone: storePhone,
          description: typeof orgExtra.description === "string" ? orgExtra.description : "Official WhatsApp Store",
          logoUrl: typeof orgExtra.logo_url === "string" ? orgExtra.logo_url : null,
        }}
        initialProducts={products}
        categories={categories}
      />
    </main>
  );
}
