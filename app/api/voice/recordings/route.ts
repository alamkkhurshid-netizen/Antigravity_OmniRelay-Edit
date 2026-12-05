import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!organization) {
      return NextResponse.json({ error: "Organization not found." }, { status: 404 });
    }

    const url = new URL(request.url);
    const doctorFilter = url.searchParams.get("doctor")?.trim();
    const outcomeFilter = url.searchParams.get("outcome")?.trim();
    const dateFrom = url.searchParams.get("from")?.trim();
    const searchQ = url.searchParams.get("q")?.trim().toLowerCase();

    const sixtyDaysAgo = new Date(Date.now() - 60 * 24 * 3600 * 1000).toISOString();

    let query = supabase
      .from("voice_call_logs")
      .select(
        "id, contact_phone, direction, agent_type, duration_seconds, outcome, summary, transcript, created_at, recording_path, doctor_name, patient_name"
      )
      .eq("org_id", organization.id)
      .gte("created_at", dateFrom || sixtyDaysAgo)
      .order("created_at", { ascending: false })
      .limit(150);

    if (doctorFilter && doctorFilter !== "all") {
      query = query.ilike("doctor_name", `%${doctorFilter}%`);
    }
    if (outcomeFilter && outcomeFilter !== "all") {
      query = query.eq("outcome", outcomeFilter);
    }

    let { data: rows, error } = await query;

    if (error && (error.code === "42703" || error.message?.includes("recording_path"))) {
      // Migration pending fallback: query without new columns
      const fallbackRes = await supabase
        .from("voice_call_logs")
        .select("id, contact_phone, direction, agent_type, duration_seconds, outcome, summary, transcript, created_at")
        .eq("org_id", organization.id)
        .gte("created_at", dateFrom || sixtyDaysAgo)
        .order("created_at", { ascending: false })
        .limit(150);
      rows = (fallbackRes.data || []).map((r: any) => ({
        ...r,
        recording_path: null,
        doctor_name: null,
        patient_name: null,
      }));
      error = fallbackRes.error;
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    let items = rows || [];
    if (searchQ) {
      items = items.filter(
        (r: any) =>
          (r.patient_name || "").toLowerCase().includes(searchQ) ||
          (r.contact_phone || "").toLowerCase().includes(searchQ) ||
          (r.doctor_name || "").toLowerCase().includes(searchQ)
      );
    }

    const doctors = Array.from(
      new Set(
        (rows || [])
          .map((r: any) => r.doctor_name)
          .filter((d: any) => typeof d === "string" && d.trim().length > 0)
      )
    ).sort();

    return NextResponse.json({
      recordings: items,
      doctors,
      retention_days: 60,
    });
  } catch (err: any) {
    console.error("[VOICE_RECORDINGS_GET] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
