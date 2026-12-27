import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

type AuditInput = {
  organizationId: string;
  actorUserId: string;
  subjectAgentId?: string | null;
  eventType: string;
  summary: string;
  metadata?: Record<string, string | number | boolean | null>;
};

export async function recordTeamAudit(input: AuditInput) {
  const admin = createAdminClient();
  await admin.from("team_audit_events").insert({
    organization_id: input.organizationId,
    actor_user_id: input.actorUserId,
    subject_agent_id: input.subjectAgentId ?? null,
    event_type: input.eventType,
    summary: input.summary,
    metadata: input.metadata ?? {},
  });
}

export async function recordOperationalError(input: {
  organizationId?: string | null;
  actorUserId?: string | null;
  source: string;
  code: string;
  safeMessage: string;
  severity?: "warning" | "error" | "critical";
  metadata?: Record<string, string | number | boolean | null>;
}) {
  try {
    const admin = createAdminClient();
    await admin.from("operational_events").insert({
      organization_id: input.organizationId ?? null,
      actor_user_id: input.actorUserId ?? null,
      event_source: input.source,
      error_code: input.code,
      safe_message: input.safeMessage,
      severity: input.severity ?? "error",
      metadata: input.metadata ?? {},
    });
  } catch {
    // Observability must never replace or mask the original application error.
  }
}

const fallbackRateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkFallbackRateLimit(key: string, limit: number, windowSeconds: number): boolean {
  const now = Date.now();
  const entry = fallbackRateBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    fallbackRateBuckets.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }
  if (entry.count >= limit) return false;
  entry.count += 1;
  return true;
}

export async function consumeRateLimit(
  supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>>,
  bucket: "team_invite" | "team_role_change" | "team_deactivate" | "team_reactivate" | "billing_order" | "conversation_start" | "deposit_acceptance_prepare" | "mobile_alert_test",
  limit: number,
  windowSeconds: number,
) {
  const { data, error } = await supabase.rpc("consume_api_rate_limit", {
    p_bucket: bucket,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) {
    // Only fall back to scoped in-memory limiter if DB RPC doesn't yet list this bucket
    if (/invalid rate limit configuration/i.test(error.message || "")) {
      const { data: authData } = await supabase.auth.getUser().catch(() => ({ data: { user: null } }));
      const actorKey = `${bucket}:${authData?.user?.id || "anon"}`;
      return checkFallbackRateLimit(actorKey, limit, windowSeconds);
    }
    return false;
  }
  return data === true;
}
