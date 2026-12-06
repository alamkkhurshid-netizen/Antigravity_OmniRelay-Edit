import { NextRequest, NextResponse } from "next/server";
import { runVoiceAuditPipeline } from "@/lib/voice/audit-engine";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { sendWeeklyAuditDigests } from "@/lib/voice/audit-digest";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const authHeader = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();

  if (!cronSecret || !timingSafeTokenEqual(authHeader, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runVoiceAuditPipeline({ scope: "weekly_cron" });
    const digests = await sendWeeklyAuditDigests(result.runId);
    return NextResponse.json({ ok: true, ...result, digests });
  } catch (err: any) {
    console.error("[CRON_VOICE_AUDIT] Error:", err);
    return NextResponse.json({ error: err?.message || "Audit cron failed" }, { status: 500 });
  }
}
