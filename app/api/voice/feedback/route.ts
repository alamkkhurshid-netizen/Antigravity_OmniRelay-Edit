import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { maskPhoneNumber } from "@/lib/voice/privacy";
import { getActorVoiceRole, recordVoiceTranscriptAccessAudit } from "@/lib/voice/security";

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
    const phoneFilter = url.searchParams.get("phone")?.trim();

    if (phoneFilter) {
      const cleanDigits = phoneFilter.replace(/\D/g, "").slice(-10);
      if (!cleanDigits || cleanDigits.length < 4) {
        return NextResponse.json({ error: "Provide at least 4 digits for phone search." }, { status: 400 });
      }
      const { canViewTranscripts } = await getActorVoiceRole(supabase, organization.id, user.id);
      const [feedbackRes, apptsRes, callsRes] = await Promise.all([
        supabase
          .from("patient_feedback")
          .select("*")
          .eq("organization_id", organization.id)
          .ilike("patient_phone", `%${cleanDigits}%`)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("appointments")
          .select("id, customer_name, customer_phone, starts_at, ends_at, status, notes, created_at")
          .eq("organization_id", organization.id)
          .ilike("customer_phone", `%${cleanDigits}%`)
          .order("starts_at", { ascending: false })
          .limit(20),
        supabase
          .from("voice_call_logs")
          .select("id, exotel_call_sid, contact_phone, direction, agent_type, duration_seconds, outcome, summary, transcript, recording_path, doctor_name, patient_name, created_at")
          .eq("org_id", organization.id)
          .ilike("contact_phone", `%${cleanDigits}%`)
          .order("created_at", { ascending: false })
          .limit(20),
      ]);

      const rawCalls = callsRes.data || [];
      if (canViewTranscripts && rawCalls.length > 0) {
        const callIds = rawCalls.map((c: any) => c.id).filter(Boolean);
        await recordVoiceTranscriptAccessAudit(organization.id, user.id, callIds, request);
      }

      const safeCalls = rawCalls.map((c: any) => ({
        ...c,
        contact_phone: maskPhoneNumber(String(c.contact_phone || "")),
        recording_path: canViewTranscripts ? c.recording_path : null,
        transcript: canViewTranscripts
          ? c.transcript
          : [{ speaker: "system", text: "[TRANSCRIPT_RESTRICTED: Accessible only to clinical doctors and workspace owners]" }],
      }));

      return NextResponse.json({
        patient_cross_view: {
          phone: maskPhoneNumber(phoneFilter),
          feedback: (feedbackRes.data || []).map((f: any) => ({
            ...f,
            patient_phone: maskPhoneNumber(String(f.patient_phone || "")),
          })),
          appointments: (apptsRes.data || []).map((a: any) => ({
            ...a,
            customer_phone: maskPhoneNumber(String(a.customer_phone || "")),
          })),
          calls: safeCalls,
        },
      });
    }

    const { data: rows, error } = await supabase
      .from("patient_feedback")
      .select("*")
      .eq("organization_id", organization.id)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      const missingTable =
        error.code === "42P01" ||
        error.code === "PGRST205" ||
        error.message?.includes("patient_feedback");
      if (missingTable) {
        return NextResponse.json({
          migrationRequired: true,
          feedback: [],
          funnel: { totalCalls: 0, positiveCount: 0, linksSent: 0, linksClicked: 0, openEscalations: 0, avgRating: 0 },
          doctorScorecards: [],
          tagBreakdown: [],
        });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const items = rows || [];
    const totalCalls = items.length;
    const positiveCount = items.filter((r) => r.sentiment === "positive").length;
    const linksSent = items.filter((r) => r.google_review_sent).length;
    const linksClicked = items.filter((r) => Boolean(r.review_link_clicked_at)).length;
    const openEscalations = items.filter((r) => r.escalation_status === "open").length;
    const rated = items.filter((r) => typeof r.rating === "number");
    const avgRating = rated.length
      ? Number((rated.reduce((s, r) => s + (r.rating || 0), 0) / rated.length).toFixed(2))
      : 0;

    const docMap = new Map<string, { count: number; positive: number; ratingSum: number; ratedCount: number; tags: Record<string, number> }>();
    const tagCounts: Record<string, number> = {};

    for (const item of items) {
      const doc = item.doctor_name || "Clinic Team";
      const entry = docMap.get(doc) || { count: 0, positive: 0, ratingSum: 0, ratedCount: 0, tags: {} };
      entry.count += 1;
      if (item.sentiment === "positive") entry.positive += 1;
      if (typeof item.rating === "number") {
        entry.ratingSum += item.rating;
        entry.ratedCount += 1;
      }
      const tags: string[] = Array.isArray(item.category_tags) ? item.category_tags : [];
      for (const t of tags) {
        entry.tags[t] = (entry.tags[t] || 0) + 1;
        tagCounts[t] = (tagCounts[t] || 0) + 1;
      }
      docMap.set(doc, entry);
    }

    const doctorScorecards = Array.from(docMap.entries()).map(([doctor_name, d]) => {
      const topTag = Object.entries(d.tags).sort((a, b) => b[1] - a[1])[0]?.[0] || "doctor_care";
      return {
        doctor_name,
        total_responses: d.count,
        avg_rating: d.ratedCount ? Number((d.ratingSum / d.ratedCount).toFixed(2)) : 0,
        positive_pct: d.count ? Math.round((d.positive / d.count) * 100) : 0,
        top_tag: topTag,
      };
    });

    const tagBreakdown = Object.entries(tagCounts)
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);

    return NextResponse.json({
      migrationRequired: false,
      feedback: items,
      funnel: { totalCalls, positiveCount, linksSent, linksClicked, openEscalations, avgRating },
      doctorScorecards,
      tagBreakdown,
    });
  } catch (err: any) {
    console.error("[VOICE_FEEDBACK_GET] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const { supabase, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const id = body?.id;
    const status = body?.escalation_status === "resolved" ? "resolved" : "open";
    if (!id) {
      return NextResponse.json({ error: "Feedback id is required" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("patient_feedback")
      .update({
        escalation_status: status,
        resolved_at: status === "resolved" ? new Date().toISOString() : null,
      })
      .eq("id", id)
      .eq("organization_id", organization.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ item: data });
  } catch (err: any) {
    console.error("[VOICE_FEEDBACK_PATCH] Error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
