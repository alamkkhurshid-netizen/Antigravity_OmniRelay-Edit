import type { SupabaseClient } from "@supabase/supabase-js";
import { checkFeatureEntitlement } from "@/lib/billing/subscription";

export type ManagedAgentKey = "admin_watchdog_agent" | "growth_officer_agent" | "support_agent";

const ORG_FLAG_BY_AGENT: Record<
  ManagedAgentKey,
  "premium_admin_agent_active" | "premium_growth_agent_active" | "premium_support_agent_active"
> = {
  admin_watchdog_agent: "premium_admin_agent_active",
  growth_officer_agent: "premium_growth_agent_active",
  support_agent: "premium_support_agent_active",
};

export interface AgentAccessResult {
  allowed: boolean;
  reason?: string;
  status?: string;
  pausedByOrg?: boolean;
}

/**
 * Single source of truth for whether an automated AI executive agent
 * may run for an organization (UI, manual scan, and cron all share this).
 *
 * Rules:
 * 1. Subscription plan entitlement must allow the feature (`checkFeatureEntitlement`).
 * 2. An explicit `false` on `organizations.premium_*_agent_active` pauses the agent
 *    outside of trial (while `true` OR `null` allows it once entitled).
 */
export async function canRunAgentForOrg(
  admin: SupabaseClient,
  organizationId: string,
  agentKey: ManagedAgentKey
): Promise<AgentAccessResult> {
  const flagCol = ORG_FLAG_BY_AGENT[agentKey];
  const [{ data: orgRow }, ent] = await Promise.all([
    admin.from("organizations").select(flagCol).eq("id", organizationId).maybeSingle(),
    checkFeatureEntitlement(organizationId, agentKey).catch(() => null),
  ]);

  if (!ent?.allowed) {
    return {
      allowed: false,
      status: ent?.status,
      reason: ent?.reason || "Upgrade required to enable this executive agent.",
    };
  }

  const rawFlag = (orgRow as Record<string, unknown> | null)?.[flagCol];
  if (rawFlag === false && ent.status !== "trialing") {
    return {
      allowed: false,
      status: ent.status,
      pausedByOrg: true,
      reason: "Agent is paused in organization settings.",
    };
  }

  return {
    allowed: true,
    status: ent.status,
  };
}
