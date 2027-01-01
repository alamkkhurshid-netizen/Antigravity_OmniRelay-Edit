import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { runAdminScanForOrg } from "@/lib/agents/admin-scanner";
import { canRunAgentForOrg } from "@/lib/agents/entitlement";

export async function POST(req: Request) {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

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

    const body = (await req.json().catch(() => ({}))) as {
      runSilentMaintenance?: boolean;
      sendMorningBrief?: boolean;
    };

    const result = await runAdminScanForOrg(admin, gate.organization.id, {
      runSilentMaintenance: body.runSilentMaintenance !== false,
      sendMorningBrief: Boolean(body.sendMorningBrief),
    });

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error("[Admin Agent Scan Error]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to run Admin Agent scan." },
      { status: 500 }
    );
  }
}
