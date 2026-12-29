import crypto from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { analyzeAndCacheDocument } from "@/lib/ocr/analyze-pipeline";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function safeTokenMatch(actual: string, expected: string): boolean {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function GET(request: Request) {
  const authHeader = request.headers.get("authorization") || "";
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret || !safeTokenMatch(authHeader, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const staleCutoff = new Date(Date.now() - 90_000).toISOString();
  const { data: rows, error: queryErr } = await admin
    .from("patient_documents")
    .select("id")
    .in("document_type", ["lab_report", "imaging"])
    .or(
      `ocr_status.eq.pending,and(ocr_status.eq.processing,or(ocr_started_at.is.null,ocr_started_at.lt.${staleCutoff}))`
    )
    .order("created_at", { ascending: true })
    .limit(5);

  if (queryErr) {
    console.error("[OCR Sweep] Query failed:", queryErr.message);
    return NextResponse.json({ error: "OCR sweep query failed" }, { status: 500 });
  }

  let processed = 0;
  for (const row of rows ?? []) {
    const res = await analyzeAndCacheDocument({ admin, documentId: String(row.id) }).catch((err) => {
      console.error("[OCR Sweep] Document failed:", row.id, err);
      return null;
    });
    if (res?.ok && !res.cached) processed += 1;
  }

  return NextResponse.json({ ok: true, scanned: (rows ?? []).length, processed });
}
