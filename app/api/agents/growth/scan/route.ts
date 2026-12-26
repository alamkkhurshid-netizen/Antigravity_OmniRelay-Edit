import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { runGrowthScanForOrg } from "@/lib/agents/growth-scanner";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";

export async function POST() {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

    const [{ data: orgFlags }, ent] = await Promise.all([
      gate.supabase
        .from("organizations")
        .select("premium_growth_agent_active")
        .eq("id", gate.organization.id)
        .maybeSingle(),
      checkFeatureEntitlement(gate.organization.id, "growth_officer_agent").catch(() => null),
    ]);

    if (!ent?.allowed) {
      return NextResponse.json(
        { error: ent?.reason || "Pro Growth Suite Required: The Growth Officer Agent requires Pro Growth Suite or higher.", code: "UPGRADE_REQUIRED" },
        { status: 402 }
      );
    }
    if (orgFlags?.premium_growth_agent_active === false && ent.status !== "trialing") {
      return NextResponse.json(
        { error: "Growth Officer Agent is paused in organization settings." },
        { status: 403 }
      );
    }

    const admin = createAdminClient();
    const result = await runGrowthScanForOrg(admin, gate.organization.id);

    return NextResponse.json({ ok: true, result });
  } catch (error) {
    console.error("[Growth Agent Scan Error]", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to run Growth Agent scan." },
      { status: 500 }
    );
  }
}
