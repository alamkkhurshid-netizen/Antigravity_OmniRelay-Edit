import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { isMissingRelationOrRpcError } from "@/lib/copilot/workflow-engine";
import { resolvePreferenceRoleScope } from "@/lib/copilot/memory-helpers";

export const dynamic = "force-dynamic";

const DEFAULT_PREFS = {
  landingView: "ai_home" as const,
  defaultLeaveChannel: "whatsapp_voice" as const,
  weeklyDigestOptIn: false,
  monthlyDigestOptIn: false,
};

/**
 * GET /api/copilot/preferences
 * Reads the authenticated caller's own row in `copilot_user_preferences` (under RLS).
 */
export async function GET() {
  try {
    const { supabase, user, organization, memberRole, isVisitingDoctorOnly, doctorProfile } = await getWorkspace();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!organization) return NextResponse.json({ error: "Workspace setup required" }, { status: 400 });

    const isVisitingInActiveOrg = isVisitingDoctorOnly || (!memberRole && Boolean(doctorProfile?.id));
    if (!memberRole && !isVisitingInActiveOrg) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const roleScope = resolvePreferenceRoleScope(memberRole, isVisitingInActiveOrg);
    const defaultLanding = roleScope === "owner" || roleScope === "admin" ? "ai_home" : "classic_crm";
    const { data, error } = await supabase
      .from("copilot_user_preferences")
      .select("landing_view, default_leave_channel, weekly_digest_opt_in, monthly_digest_opt_in")
      .eq("user_id", user.id)
      .eq("organization_id", organization.id)
      .eq("role_scope", roleScope)
      .maybeSingle();

    if (error) {
      if (isMissingRelationOrRpcError(error)) {
        return NextResponse.json({ migrationReady: false, roleScope, preferences: DEFAULT_PREFS });
      }
      console.error("[copilot-prefs] GET error:", error.message);
      return NextResponse.json({ error: "Preferences unavailable" }, { status: 500 });
    }

    return NextResponse.json({
      migrationReady: true,
      roleScope,
      preferences: data
        ? {
            landingView: String(data.landing_view),
            defaultLeaveChannel: String(data.default_leave_channel),
            weeklyDigestOptIn: Boolean(data.weekly_digest_opt_in),
            monthlyDigestOptIn: Boolean(data.monthly_digest_opt_in),
          }
        : { ...DEFAULT_PREFS, landingView: defaultLanding },
    });
  } catch (err) {
    console.error("[copilot-prefs] GET failed:", err instanceof Error ? err.message : "unknown_error");
    return NextResponse.json({ error: "Preferences unavailable" }, { status: 500 });
  }
}

/**
 * PATCH /api/copilot/preferences
 * Saves only the authenticated caller's own preferences scoped strictly to their real role.
 */
export async function PATCH(request: Request) {
  try {
    const { supabase, user, organization, memberRole, isVisitingDoctorOnly, doctorProfile } = await getWorkspace();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!organization) return NextResponse.json({ error: "Workspace setup required" }, { status: 400 });

    const isVisitingInActiveOrg = isVisitingDoctorOnly || (!memberRole && Boolean(doctorProfile?.id));
    if (!memberRole && !isVisitingInActiveOrg) {
      return NextResponse.json({ error: "Insufficient permissions" }, { status: 403 });
    }

    const raw = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }

    const roleScope = resolvePreferenceRoleScope(memberRole, isVisitingInActiveOrg);
    const isAdminOrOwner = roleScope === "owner" || roleScope === "admin";
    let hasValidUpdate = false;
    const updates: Record<string, unknown> = {
      user_id: user.id,
      organization_id: organization.id,
      role_scope: roleScope,
      updated_at: new Date().toISOString(),
    };

    if (raw.landingView !== undefined) {
      if (raw.landingView !== "ai_home" && raw.landingView !== "classic_crm") {
        return NextResponse.json({ error: "Invalid landingView" }, { status: 400 });
      }
      updates.landing_view = raw.landingView;
      hasValidUpdate = true;
    }
    if (raw.defaultLeaveChannel !== undefined) {
      if (
        raw.defaultLeaveChannel !== "whatsapp" &&
        raw.defaultLeaveChannel !== "whatsapp_voice" &&
        raw.defaultLeaveChannel !== "substitute"
      ) {
        return NextResponse.json({ error: "Invalid defaultLeaveChannel" }, { status: 400 });
      }
      updates.default_leave_channel = raw.defaultLeaveChannel;
      hasValidUpdate = true;
    }
    if (raw.weeklyDigestOptIn !== undefined) {
      if (typeof raw.weeklyDigestOptIn !== "boolean") {
        return NextResponse.json({ error: "weeklyDigestOptIn must be boolean" }, { status: 400 });
      }
      if (raw.weeklyDigestOptIn && !isAdminOrOwner) {
        return NextResponse.json({ error: "Digest emails are owner/admin only" }, { status: 403 });
      }
      updates.weekly_digest_opt_in = raw.weeklyDigestOptIn;
      hasValidUpdate = true;
    }
    if (raw.monthlyDigestOptIn !== undefined) {
      if (typeof raw.monthlyDigestOptIn !== "boolean") {
        return NextResponse.json({ error: "monthlyDigestOptIn must be boolean" }, { status: 400 });
      }
      if (raw.monthlyDigestOptIn && !isAdminOrOwner) {
        return NextResponse.json({ error: "Digest emails are owner/admin only" }, { status: 403 });
      }
      updates.monthly_digest_opt_in = raw.monthlyDigestOptIn;
      hasValidUpdate = true;
    }

    if (!hasValidUpdate) {
      return NextResponse.json({ error: "Provide at least one preference field to update." }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("copilot_user_preferences")
      .upsert(updates, { onConflict: "user_id,organization_id,role_scope" })
      .select("landing_view, default_leave_channel, weekly_digest_opt_in, monthly_digest_opt_in")
      .single();

    if (error) {
      if (isMissingRelationOrRpcError(error)) {
        return NextResponse.json({ error: "Preferences table not ready yet." }, { status: 503 });
      }
      console.error("[copilot-prefs] PATCH error:", error.message);
      return NextResponse.json({ error: "Could not save preferences" }, { status: 500 });
    }

    return NextResponse.json({
      ok: true,
      preferences: {
        landingView: String(data.landing_view),
        defaultLeaveChannel: String(data.default_leave_channel),
        weeklyDigestOptIn: Boolean(data.weekly_digest_opt_in),
        monthlyDigestOptIn: Boolean(data.monthly_digest_opt_in),
      },
    });
  } catch (err) {
    console.error("[copilot-prefs] PATCH failed:", err instanceof Error ? err.message : "unknown_error");
    return NextResponse.json({ error: "Could not save preferences" }, { status: 500 });
  }
}
