import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWorkspace } from "@/lib/workspace";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";
import {
  getQuickActionsContext,
  runQuickAction,
  type QuickActionType,
} from "@/lib/quick-actions/engine";

export const dynamic = "force-dynamic";

const ALLOWED_TYPES = new Set<QuickActionType>([
  "opd_delay",
  "emergency_leave",
  "extra_slots_waitlist",
  "substitute_doctor",
  "clinic_closure",
  "health_camp",
  "queue_nudge",
  "walk_in_token",
  "care_pass_blast",
]);

export async function GET() {
  const { organization, user, isVisitingDoctorOnly, doctorProfile } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (!organization?.id) {
    return NextResponse.json({ error: "Clinic workspace not found." }, { status: 409 });
  }

  const ent = await checkFeatureEntitlement(String(organization.id), "quick_actions");
  if (!ent.allowed) {
    return NextResponse.json(
      { error: ent.reason || "Quick Actions requires Clinic Core or higher.", code: "UPGRADE_REQUIRED" },
      { status: 402 }
    );
  }

  const admin = createAdminClient();
  const context = await getQuickActionsContext({
    admin,
    organizationId: String(organization.id),
    organizationName: String(organization.name || "Synthycon Clinic"),
    isVisitingDoctorOnly,
    doctorProfileId: doctorProfile?.id ? String(doctorProfile.id) : null,
  });

  return NextResponse.json(context);
}

export async function POST(request: Request) {
  const { organization, user, isVisitingDoctorOnly, doctorProfile, memberRole } = await getWorkspace();
  if (!user) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 });
  }
  if (!organization?.id) {
    return NextResponse.json({ error: "Clinic workspace not found." }, { status: 409 });
  }
  if (!isVisitingDoctorOnly && !memberRole) {
    return NextResponse.json({ error: "Workspace access denied." }, { status: 403 });
  }

  const ent = await checkFeatureEntitlement(String(organization.id), "quick_actions");
  if (!ent.allowed) {
    return NextResponse.json(
      { error: ent.reason || "Quick Actions requires Clinic Core or higher.", code: "UPGRADE_REQUIRED" },
      { status: 402 }
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    mode?: string;
    actionType?: string;
    payload?: Record<string, unknown>;
  };

  const mode = body.mode === "execute" ? "execute" : "preview";
  const actionType = String(body.actionType ?? "") as QuickActionType;
  if (!ALLOWED_TYPES.has(actionType)) {
    return NextResponse.json({ error: "Unsupported Quick Action type." }, { status: 400 });
  }

  const ADMIN_ONLY_ACTIONS = new Set<QuickActionType>(["substitute_doctor", "clinic_closure", "health_camp"]);
  const isOwnerOrAdmin = !isVisitingDoctorOnly && ["owner", "admin"].includes(String(memberRole ?? "").toLowerCase());
  if (ADMIN_ONLY_ACTIONS.has(actionType) && !isOwnerOrAdmin) {
    return NextResponse.json(
      { error: "Clinic Owner or Admin role is required for hospital closures, doctor handovers, or health camps." },
      { status: 403 }
    );
  }

  if (actionType === "health_camp" || actionType === "care_pass_blast") {
    const broadcastEnt = await checkFeatureEntitlement(String(organization.id), "campaigns_broadcast");
    if (!broadcastEnt.allowed) {
      return NextResponse.json(
        { error: broadcastEnt.reason || "Mass broadcasts require Pro Growth Suite or higher.", code: "UPGRADE_REQUIRED" },
        { status: 402 }
      );
    }
  }

  try {
    const admin = createAdminClient();
    const result = await runQuickAction({
      mode,
      actionType,
      payload: body.payload && typeof body.payload === "object" ? body.payload : {},
      admin,
      organizationId: String(organization.id),
      organizationName: String(organization.name || "Synthycon Clinic"),
      userId: user.id,
      isVisitingDoctorOnly,
      doctorProfileId: doctorProfile?.id ? String(doctorProfile.id) : null,
    });
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Quick Action failed.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
