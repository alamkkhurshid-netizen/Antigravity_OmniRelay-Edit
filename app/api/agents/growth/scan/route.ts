import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { runGrowthScanForOrg } from "@/lib/agents/growth-scanner";
import { canRunAgentForOrg } from "@/lib/agents/entitlement";
import { checkRateLimit } from "@/lib/rate-limit";

export async function POST() {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

    const rl = checkRateLimit(`growth_scan:${gate.organization.id}`, 6, 60 * 1000);
    if (!rl.success) {
      return NextResponse.json({ error: "Too many scans requested. Please wait a minute." }, { status: 429 });
    }

    const admin = createAdminClient();
    const access = await canRunAgentForOrg(admin, gate.organization.id, "growth_officer_agent");
    if (!access.allowed) {
      return NextResponse.json(
        {
          error: access.reason || "Pro Growth Suite Required: The Growth Officer Agent requires Pro Growth Suite or higher.",
          code: access.pausedByOrg ? "PAUSED_BY_ORG" : "UPGRADE_REQUIRED",
        },
        { status: access.pausedByOrg ? 403 : 402 }
      );
    }

    const result = await runGrowthScanForOrg(admin, gate.organization.id);

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error("[Growth Agent Scan Error]", error);
    return NextResponse.json(
      { error: "Failed to run Growth Agent scan." },
      { status: 500 }
    );
  }
}
