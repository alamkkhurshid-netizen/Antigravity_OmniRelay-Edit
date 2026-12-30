import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { runPatientDocumentRetentionSweep } from "@/lib/storage/patient-retention";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const cronSecret = process.env.CRON_SECRET;
  const auth = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!cronSecret || !timingSafeTokenEqual(auth, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const result = await runPatientDocumentRetentionSweep({ admin });

  return NextResponse.json({
    ok: true,
    ...result,
    checked_at: new Date().toISOString(),
  });
}
