import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { supabase, membership, organization } = await getWorkspace();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = String(membership?.role || "").toLowerCase();
    if (role !== "owner" && role !== "admin") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }

    const admin = createAdminClient();
    const { data: logs, error } = await admin
      .from("concierge_question_logs")
      .select("question_normalized, question_redacted, language, answer_source, top_score, needs_review, created_at")
      .order("created_at", { ascending: false })
      .limit(500);

    if (error) {
      return NextResponse.json({ error: "Unable to read concierge logs." }, { status: 500 });
    }

    const counts = new Map<
      string,
      { question: string; count: number; needsReview: boolean; lastAskedAt: string; avgScore: number }
    >();
    const gapList: Array<{ question: string; language: string; source: string; createdAt: string }> = [];

    for (const row of logs || []) {
      const key = String(row.question_normalized || "").trim();
      if (!key) continue;
      const existing = counts.get(key);
      if (existing) {
        existing.count += 1;
        existing.avgScore = Math.round((existing.avgScore + (row.top_score || 0)) / 2);
        if (row.needs_review) existing.needsReview = true;
      } else {
        counts.set(key, {
          question: String(row.question_redacted || key),
          count: 1,
          needsReview: Boolean(row.needs_review),
          lastAskedAt: String(row.created_at || ""),
          avgScore: Number(row.top_score || 0),
        });
      }
      if (row.needs_review && gapList.length < 25) {
        gapList.push({
          question: String(row.question_redacted || key),
          language: String(row.language || "en-IN"),
          source: String(row.answer_source || "fallback"),
          createdAt: String(row.created_at || ""),
        });
      }
    }

    const topQuestions = Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 20);

    return NextResponse.json({
      ok: true,
      totalAnalyzed: logs?.length || 0,
      topQuestions,
      knowledgeGaps: gapList,
    });
  } catch (err) {
    console.error("[Concierge Insights Error]:", err);
    return NextResponse.json({ error: "Failed to load concierge insights." }, { status: 500 });
  }
}
