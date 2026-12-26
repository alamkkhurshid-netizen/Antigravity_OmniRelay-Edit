import { NextResponse } from "next/server";
import { requireClinicMember } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { runAdminScanForOrg } from "@/lib/agents/admin-scanner";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";

export async function POST(req: Request) {
  try {
    const gate = await requireClinicMember("admin");
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });

    const [{ data: orgFlags }, ent] = await Promise.all([
      gate.supabase
        .from("organizations")
        .select("premium_admin_agent_active")
        .eq("id", gate.organization.id)
        .maybeSingle(),
      checkFeatureEntitlement(gate.organization.id, "admin_watchdog_agent").catch(() => null),
    ]);

    if (!ent?.allowed) {
      return NextResponse.json(
        { error: ent?.reason || "Pro Growth Suite Required: The Admin Watchdog Agent requires Pro Growth Suite or higher.", code: "UPGRADE_REQUIRED" },
        { status: 402 }
      );
    }
    if (orgFlags?.premium_admin_agent_active === false && ent.status !== "trialing") {
      return NextResponse.json(
        { error: "Admin Watchdog Agent is paused in organization settings." },
        { status: 403 }
      );
    }

    const body = (await req.json().catch(() => ({}))) as {
      runSilentMaintenance?: boolean;
      sendMorningBrief?: boolean;
    };

    const admin = createAdminClient();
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
