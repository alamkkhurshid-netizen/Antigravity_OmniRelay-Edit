import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";

const normalizeQuery = (value: string | null) =>
  (value ?? "").trim().replace(/\s+/g, " ").slice(0, 80);

export async function GET(request: Request) {
  const { supabase, organization } = await getWorkspace();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (!organization) {
    return NextResponse.json({ error: "Workspace not found." }, { status: 409 });
  }

  const query = normalizeQuery(new URL(request.url).searchParams.get("q"));
  if (query.length < 2) {
    return NextResponse.json({ entries: [], ready: true });
  }

  const [{ data, error }, { data: customHistory }] = await Promise.all([
    supabase.rpc("search_active_medicines", { p_query: query, p_limit: 12 }),
    supabase
      .from("prescription_items")
      .select("medicine_name, dosage, frequency, duration, instructions, catalogue_snapshot, prescription:prescriptions!inner(organization_id)")
      .eq("prescription.organization_id", organization.id)
      .ilike("medicine_name", `%${query}%`)
      .order("created_at", { ascending: false })
      .limit(12),
  ]);

  if (error) {
    return NextResponse.json(
      { error: "Medicine catalogue search is temporarily unavailable." },
      { status: 503 },
    );
  }

  const baseEntries = Array.isArray(data) ? data : [];
  const seenNames = new Set(
    baseEntries.map((item: { display_name?: string }) =>
      (item.display_name || "").trim().toLowerCase(),
    ),
  );

  const clinicEntries: Array<{
    id: number;
    source_identifier: string;
    entry_type: "brand";
    display_name: string;
    generic_name: string | null;
    supplier_name: string | null;
    dose_form_name: string | null;
    route_names: string[];
    recentDefaults?: {
      dosage: string;
      frequency: string;
      duration: string;
      instructions: string;
    };
  }> = [];

  for (let i = 0; i < (customHistory ?? []).length; i++) {
    const row = customHistory![i] as {
      medicine_name: string;
      dosage: string | null;
      frequency: string | null;
      duration: string | null;
      instructions: string | null;
      catalogue_snapshot?: { generic_name?: string | null; dose_form_name?: string | null } | null;
    };
    const key = (row.medicine_name || "").trim().toLowerCase();
    if (!key || seenNames.has(key)) continue;
    seenNames.add(key);
    clinicEntries.push({
      id: -(900000 + i),
      source_identifier: `clinic_saved:${key}`,
      entry_type: "brand",
      display_name: row.medicine_name.trim(),
      generic_name: row.catalogue_snapshot?.generic_name ?? null,
      supplier_name: "Clinic Saved Formulary",
      dose_form_name: row.catalogue_snapshot?.dose_form_name ?? null,
      route_names: [],
      recentDefaults: {
        dosage: row.dosage || "",
        frequency: row.frequency || "1-0-1",
        duration: row.duration || "5 days",
        instructions: row.instructions || "After food",
      },
    });
  }

  return NextResponse.json(
    { entries: [...clinicEntries, ...baseEntries].slice(0, 14), ready: true },
    {
      headers: {
        "Cache-Control": "private, max-age=300, stale-while-revalidate=3600",
      },
    },
  );
}
