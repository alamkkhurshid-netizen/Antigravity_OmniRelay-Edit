import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { maskPhoneNumber } from "@/lib/voice/privacy";
import {
  escapeIlikePattern,
  getActorVoiceRole,
  recordVoiceTranscriptAccessAudit,
} from "@/lib/voice/security";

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
      query = query.ilike("doctor_name", `%${escapeIlikePattern(doctorFilter)}%`);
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

    const { canViewTranscripts } = await getActorVoiceRole(supabase, organization.id, user.id);

    let items = rows || [];
    if (searchQ) {
      items = items.filter(
        (r: any) =>
          (r.patient_name || "").toLowerCase().includes(searchQ) ||
          (r.contact_phone || "").toLowerCase().includes(searchQ) ||
          (r.doctor_name || "").toLowerCase().includes(searchQ)
      );
    }

    if (canViewTranscripts && items.length > 0) {
      const ids = items.map((r: any) => r.id).filter(Boolean);
      await recordVoiceTranscriptAccessAudit(organization.id, user.id, ids, request);
    }

    const safeItems = items.map((r: any) => ({
      ...r,
      contact_phone: maskPhoneNumber(String(r.contact_phone || "")),
      recording_path: canViewTranscripts ? r.recording_path : null,
      transcript: canViewTranscripts
        ? r.transcript
        : [{ speaker: "system", text: "[TRANSCRIPT_RESTRICTED: Accessible only to clinical doctors and workspace owners]" }],
    }));

    const doctors = Array.from(
      new Set(
        (rows || [])
          .map((r: any) => r.doctor_name)
          .filter((d: any) => typeof d === "string" && d.trim().length > 0)
      )
    ).sort();

    return NextResponse.json({
      recordings: safeItems,
      doctors,
      retention_days: 60,
      transcript_access_granted: canViewTranscripts,
    });
  } catch (err: any) {
    console.error("[VOICE_RECORDINGS_GET] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
