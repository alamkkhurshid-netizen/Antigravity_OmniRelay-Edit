import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sanitizeGoogleReviewUrl } from "@/lib/voice/security";

export const dynamic = "force-dynamic";

const FALLBACK_REVIEW_URL = "https://g.page/r/neoclinic-kolkata/review";

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token) {
    return NextResponse.redirect(FALLBACK_REVIEW_URL, 302);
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

      const safeTarget = sanitizeGoogleReviewUrl(row.google_review_url) || FALLBACK_REVIEW_URL;
      return NextResponse.redirect(safeTarget, 302);
    }
  } catch (err) {
    console.warn("[Review Redirect] Lookup failed, using fallback:", err);
  }

  return NextResponse.redirect(FALLBACK_REVIEW_URL, 302);
}
