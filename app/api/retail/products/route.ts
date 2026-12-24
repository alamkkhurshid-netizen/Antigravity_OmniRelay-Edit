import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { evaluateProductStock } from "@/lib/retail/catalog";

function safeFilterTerm(raw: string): string {
  return raw.replace(/[,()%_\\]/g, " ").trim().slice(0, 80);
}

export async function GET(request: Request) {
  try {
    const gate = await requireClinicMember("member");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { supabase, organization } = gate;

    const { searchParams } = new URL(request.url);
    const categoryId = searchParams.get("category_id");
    const lowStockOnly = searchParams.get("low_stock") === "true";
    const search = searchParams.get("q");

    let query = supabase
      .from("retail_products")
      .select("*, retail_categories(id, name, slug)")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false });

    if (categoryId) {
      query = query.eq("category_id", categoryId);
    }

    if (search) {
      const term = safeFilterTerm(search);
      if (term) {
        query = query.or(`title.ilike.%${term}%,sku.ilike.%${term}%,description.ilike.%${term}%`);
      }
    }

    const { data: products, error } = await query;
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let result = products || [];

    if (lowStockOnly) {
      result = result.filter((p) => {
        const { isLowStock, isOutOfStock } = evaluateProductStock(p);
        return isLowStock || isOutOfStock;
      });
    }

    return NextResponse.json({ products: result });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { supabase, organization } = gate;

    const body = await request.json();
    const {
      sku,
      title,
      description,
      price,
      currency = "INR",
      category_id,
      image_link,
      images = [],
      brand,
      inventory_count = 0,
      variants = [],
      low_stock_threshold = 5,
      availability = "in stock",
      condition = "new",
      tags = [],
    } = body;

    if (!sku || !title || price === undefined) {
      return NextResponse.json({ error: "Missing required fields: sku, title, price" }, { status: 400 });
    }
    const numPrice = Number(price);
    const numInventory = Number(inventory_count);
    const numLowStock = Number(low_stock_threshold);
    if (!Number.isFinite(numPrice) || numPrice < 0 || !Number.isFinite(numInventory) || numInventory < 0 || !Number.isFinite(numLowStock) || numLowStock < 0) {
      return NextResponse.json({ error: "Price and inventory values must be non-negative numbers." }, { status: 400 });
    }

    const link = body.link || `/${organization.id}/store?sku=${encodeURIComponent(sku)}`;

    const { data: newProduct, error } = await supabase
      .from("retail_products")
      .insert({
        organization_id: organization.id,
        sku,
        title,
        description: description || null,
        price: Number(price),
        currency,
        category_id: category_id || null,
        link,
        image_link: image_link || (images[0] || ""),
        images,
        brand: brand || null,
        inventory_count: Number(inventory_count),
        variants,
        low_stock_threshold: Number(low_stock_threshold),
        availability,
        condition,
        tags,
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ product: newProduct }, { status: 201 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { supabase, organization } = gate;

    const body = (await request.json()) as Record<string, unknown>;
    const id = typeof body.id === "string" ? body.id.trim() : "";

    if (!id) {
      return NextResponse.json({ error: "Product id is required" }, { status: 400 });
    }

    const allowedKeys = [
      "sku",
      "title",
      "description",
      "price",
      "currency",
      "category_id",
      "link",
      "image_link",
      "images",
      "brand",
      "inventory_count",
      "variants",
      "low_stock_threshold",
      "availability",
      "condition",
      "tags",
    ] as const;
    const updates: Record<string, unknown> = {};
    for (const key of allowedKeys) {
      if (body[key] !== undefined) updates[key] = body[key];
    }

    if (updates.price !== undefined) {
      const n = Number(updates.price);
      if (!Number.isFinite(n) || n < 0) return NextResponse.json({ error: "Invalid price." }, { status: 400 });
      updates.price = n;
    }
    if (updates.inventory_count !== undefined) {
      const n = Number(updates.inventory_count);
      if (!Number.isFinite(n) || n < 0) return NextResponse.json({ error: "Invalid inventory count." }, { status: 400 });
      updates.inventory_count = n;
    }
    if (updates.low_stock_threshold !== undefined) {
      const n = Number(updates.low_stock_threshold);
      if (!Number.isFinite(n) || n < 0) return NextResponse.json({ error: "Invalid low stock threshold." }, { status: 400 });
      updates.low_stock_threshold = n;
    }

    const { data: updated, error } = await supabase
      .from("retail_products")
      .update(updates)
      .eq("id", id)
      .eq("organization_id", organization.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ product: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) {
      return NextResponse.json({ error: gate.error }, { status: gate.status });
    }
    const { supabase, organization } = gate;

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");

    if (!id) {
      return NextResponse.json({ error: "Product id is required" }, { status: 400 });
    }

    const { error } = await supabase
      .from("retail_products")
      .delete()
      .eq("id", id)
      .eq("organization_id", organization.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal Server Error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
