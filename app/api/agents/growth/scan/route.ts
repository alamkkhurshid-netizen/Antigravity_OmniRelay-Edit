import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { runGrowthScanForOrg } from "@/lib/agents/growth-scanner";

export async function POST() {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

    const { data: orgFlags } = await gate.supabase
      .from("organizations")
      .select("premium_growth_agent_active")
      .eq("id", gate.organization.id)
      .maybeSingle();

    if (orgFlags?.premium_growth_agent_active === false) {
      return NextResponse.json(
        { error: "PRO Tier Required: The Growth Officer Agent is only available on active plans." },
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
