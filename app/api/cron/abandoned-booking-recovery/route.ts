import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { timingSafeTokenEqual } from "@/lib/voice/security";
import { runAbandonedBookingRecovery } from "@/lib/whatsapp/abandoned-recovery";

export async function GET(request: Request) {
  const token = (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const cronSecret = process.env.CRON_SECRET;
  if (!cronSecret || !timingSafeTokenEqual(token, cronSecret)) {
    return NextResponse.json({ error: "Unauthorized cron invocation." }, { status: 401 });
  }

  const admin = createAdminClient();
  const summary = await runAbandonedBookingRecovery(admin);
  return NextResponse.json({ ok: true, ...summary });
}
