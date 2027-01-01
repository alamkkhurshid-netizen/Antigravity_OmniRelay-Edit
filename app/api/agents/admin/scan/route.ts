import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { runAdminScanForOrg } from "@/lib/agents/admin-scanner";
import { canRunAgentForOrg } from "@/lib/agents/entitlement";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

    const rl = checkRateLimit(`admin_scan:${gate.organization.id}`, 6, 60 * 1000);
    if (!rl.success) {
      return NextResponse.json({ error: "Too many scans requested. Please wait a minute." }, { status: 429 });
    }

    const admin = createAdminClient();
    const access = await canRunAgentForOrg(admin, gate.organization.id, "admin_watchdog_agent");
    if (!access.allowed) {
      return NextResponse.json(
        {
          error: access.reason || "Pro Growth Suite Required: The Admin Watchdog Agent requires Pro Growth Suite or higher.",
          code: access.pausedByOrg ? "PAUSED_BY_ORG" : "UPGRADE_REQUIRED",
        },
        { status: access.pausedByOrg ? 403 : 402 }
      );
    }

    const rawBody = await req.text();
    let body: { runSilentMaintenance?: boolean; sendMorningBrief?: boolean } = {};
    if (rawBody.trim()) {
      try {
        body = JSON.parse(rawBody) as { runSilentMaintenance?: boolean; sendMorningBrief?: boolean };
      } catch {
        return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
      }
    }

    const result = await runAdminScanForOrg(admin, gate.organization.id, {
      runSilentMaintenance: body.runSilentMaintenance !== false,
      sendMorningBrief: Boolean(body.sendMorningBrief),
    });

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error("[Admin Agent Scan Error]", error);
    return NextResponse.json(
      { error: "Failed to run Admin Agent scan." },
      { status: 500 }
    );
  }
}
