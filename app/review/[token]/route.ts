import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeGoogleReviewUrl } from "@/lib/voice/security";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token) {
    return NextResponse.json({ error: "Review link not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const admin = createAdminClient();
    const { data: row } = await admin
      .from("patient_feedback")
      .select("id, google_review_url, review_link_clicked_at, review_click_count")
      .eq("review_token", token)
      .maybeSingle();

    if (row) {
      await admin
        .from("patient_feedback")
        .update({
          review_link_clicked_at: row.review_link_clicked_at || new Date().toISOString(),
          review_click_count: (row.review_click_count || 0) + 1,
        })
        .eq("id", row.id);

      const safeTarget = sanitizeGoogleReviewUrl(row.google_review_url);
      if (safeTarget) {
        const res = NextResponse.redirect(safeTarget, 302);
        res.headers.set("Cache-Control", "no-store");
        return res;
      }
    }
  } catch (err) {
    console.warn("[Review Redirect] Lookup failed:", err);
  }

  return NextResponse.json(
    { error: "This review link is invalid, expired, or not configured by the clinic." },
    { status: 404, headers: { "Cache-Control": "no-store" } }
  );
}
