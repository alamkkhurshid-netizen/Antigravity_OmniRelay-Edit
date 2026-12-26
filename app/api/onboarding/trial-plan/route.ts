import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { normalizePlanId } from "@/lib/billing/subscription";

export async function POST(request: Request) {
  const { user, organization, memberRole } = await getWorkspace();
  if (!user || !organization?.id) {
    return NextResponse.json({ error: "Workspace authentication required." }, { status: 401 });
  }
  if (!["owner", "admin"].includes(String(memberRole ?? "").toLowerCase())) {
    return NextResponse.json({ error: "Owner/Admin required." }, { status: 403 });
  }

  const body = (await request.json().catch(() => ({}))) as { planId?: string };
  const normalizedPlan = normalizePlanId(body.planId || "starter");

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("set_initial_trial_plan", {
    p_organization_id: organization.id,
    p_plan_id: normalizedPlan,
  });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true, trial: data });
}
