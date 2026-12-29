import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { analyzeAndCacheDocument } from "@/lib/ocr/analyze-pipeline";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization") || "";
  const secret = process.env.CRON_SECRET?.trim();
  if (secret && authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const staleCutoff = new Date(Date.now() - 90_000).toISOString();
  const { data: rows } = await admin
    .from("patient_documents")
    .select("id")
    .in("document_type", ["lab_report", "imaging"])
    .or(`ocr_status.eq.pending,and(ocr_status.eq.processing,ocr_started_at.lt.${staleCutoff})`)
    .order("created_at", { ascending: true })
    .limit(5);

  let processed = 0;
  for (const row of rows ?? []) {
    const res = await analyzeAndCacheDocument({ admin, documentId: String(row.id) }).catch(() => null);
    if (res?.ok) processed += 1;
  }

  return NextResponse.json({ ok: true, scanned: (rows ?? []).length, processed });
}
