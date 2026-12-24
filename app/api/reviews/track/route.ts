import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { UUID_RE } from "@/lib/patient/security";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      reviewRequestId?: string | null;
      event?: string;
    };

    const reqId = typeof body.reviewRequestId === "string" ? body.reviewRequestId.trim() : "";
    if (!reqId) {
      return NextResponse.json({ ok: true, skipped: true });
    }
    if (!UUID_RE.test(reqId)) {
      return NextResponse.json({ error: "Invalid review request id" }, { status: 400 });
    }

    const admin = createAdminClient();
    const { data: row } = await admin
      .from("review_requests")
      .select("id, metadata, clicked_at, status")
      .eq("id", reqId)
      .maybeSingle();

    if (!row) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const nowIso = new Date().toISOString();
    const prevMeta = (row.metadata as Record<string, unknown>) || {};
    const nextMeta = {
      ...prevMeta,
      google_cta_clicked_at: prevMeta.google_cta_clicked_at || nowIso,
      google_cta_clicks: Number(prevMeta.google_cta_clicks || 0) + 1,
    };

    await admin
      .from("review_requests")
      .update({
        clicked_at: row.clicked_at || nowIso,
        status: row.status === "sent" || row.status === "queued" ? "clicked" : row.status,
        metadata: nextMeta,
        updated_at: nowIso,
      })
      .eq("id", row.id);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: String(err) }, { status: 500 });
  }
}
