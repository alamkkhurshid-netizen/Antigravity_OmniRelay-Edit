import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { runGrowthScanForOrg } from "@/lib/agents/growth-scanner";

export async function POST() {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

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
