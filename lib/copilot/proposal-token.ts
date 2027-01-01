import crypto from "node:crypto";

export type CopilotExecutableAction =
  | "opd_delay"
  | "emergency_leave"
  | "clinic_closure"
  | "substitute_doctor"
  | "walk_in_token"
  | "queue_nudge"
  | "extra_slots_waitlist"
  | "health_camp"
  | "care_pass_blast"
  | "single_appointment_cancel"
  | "single_appointment_reschedule"
  | "approve_agent_draft"
  | "reject_agent_draft"
  | "dispatch_doctor_roster"
  | "schedule_patient_followup"
  // Wave 1 (Tier 1 — Daily Clinic Execution)
  | "bulk_reschedule_doctor_date"
  | "create_appointment"
  | "update_appointment_status"
  | "manage_voice_reminder"
  | "send_patient_message"
  | "trigger_voice_call"
  // Wave 2 (Tier 2 — Ops, Queue, Campaigns & Schedule)
  | "decide_booking_request"
  | "manage_care_task"
  | "ops_recovery_action"
  | "send_recall_or_review_campaign"
  | "update_schedule_rule"
  // Wave 3 (Tier 3 — Reviews, GEO, Vaccines, KB/Fees, Billing & Kill-Switches)
  | "reply_gbp_review"
  | "geo_or_report_action"
  | "schedule_vaccine_followup"
  | "upsert_knowledge_or_fee"
  | "payment_or_refund_action"
  | "toggle_service_control";

export interface SignedCopilotProposalData {
  organizationId: string;
  userId: string;
  actionType: CopilotExecutableAction;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  issuedAt: number;
  expiresAt: number;
}

const PROPOSAL_TTL_MS = 15 * 60 * 1000;
const consumedKeys = new Map<string, number>();

function getSigningSecret(): string {
  const dedicated = String(process.env.COPILOT_PROPOSAL_SECRET ?? "").trim();
  if (dedicated.length >= 16) return dedicated;

  // Domain-separated HKDF-style derivation if dedicated secret is unset
  const fallbackBase =
    String(process.env.SUPABASE_SECRET_KEY ?? "").trim() ||
    String(process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim() ||
    String(process.env.WHATSAPP_APP_SECRET ?? "").trim();
  if (fallbackBase.length >= 16) {
    return crypto
      .createHmac("sha256", fallbackBase)
      .update("synthycon-copilot-proposal-v1")
      .digest("hex");
  }
  throw new Error("Server signing secret is not configured for Copilot action confirmation.");
}

export function signCopilotProposal(input: {
  organizationId: string;
  userId: string;
  actionType: CopilotExecutableAction;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  ttlMs?: number;
}): string {
  const now = Date.now();
  const data: SignedCopilotProposalData = {
    organizationId: input.organizationId,
    userId: input.userId,
    actionType: input.actionType,
    payload: input.payload,
    idempotencyKey: input.idempotencyKey,
    issuedAt: now,
    expiresAt: now + (input.ttlMs ?? PROPOSAL_TTL_MS),
  };
  const bodyB64 = Buffer.from(JSON.stringify(data), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getSigningSecret()).update(bodyB64).digest("base64url");
  return `${bodyB64}.${sig}`;
}

export function verifyCopilotProposal(params: {
  token: string;
  expectedOrganizationId: string;
  expectedUserId: string;
}): { ok: true; data: SignedCopilotProposalData } | { ok: false; error: string } {
  const raw = String(params.token ?? "").trim();
  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0 || dotIdx === raw.length - 1) {
    return { ok: false, error: "Invalid action confirmation token." };
  }
  const bodyB64 = raw.slice(0, dotIdx);
  const sigB64 = raw.slice(dotIdx + 1);

  let expectedSig: string;
  try {
    expectedSig = crypto.createHmac("sha256", getSigningSecret()).update(bodyB64).digest("base64url");
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Signing unavailable." };
  }

  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { ok: false, error: "Action confirmation signature mismatch (tampered or invalid token)." };
  }

  let parsed: SignedCopilotProposalData;
  try {
    parsed = JSON.parse(Buffer.from(bodyB64, "base64url").toString("utf8")) as SignedCopilotProposalData;
  } catch {
    return { ok: false, error: "Malformed confirmation payload." };
  }

  if (parsed.organizationId !== params.expectedOrganizationId || parsed.userId !== params.expectedUserId) {
    return { ok: false, error: "Confirmation token belongs to a different workspace or user." };
  }
  if (!Number.isFinite(parsed.expiresAt) || Date.now() > parsed.expiresAt) {
    return { ok: false, error: "Confirmation card expired after 15 minutes. Ask Copilot again to refresh preview." };
  }

  const now = Date.now();
  for (const [k, exp] of consumedKeys.entries()) {
    if (exp < now) consumedKeys.delete(k);
  }
  const replayKey = `${parsed.organizationId}:${parsed.idempotencyKey}`;
  if (consumedKeys.has(replayKey)) {
    return { ok: false, error: "This confirmation card was already executed." };
  }

  return { ok: true, data: parsed };
}

const MAX_CONSUMED_KEYS = 5000;

function recordConsumedKey(replayKey: string, expiresAt: number): void {
  if (consumedKeys.size >= MAX_CONSUMED_KEYS) {
    const now = Date.now();
    for (const [k, exp] of consumedKeys.entries()) {
      if (exp < now) consumedKeys.delete(k);
    }
    if (consumedKeys.size >= MAX_CONSUMED_KEYS) {
      const oldestKey = consumedKeys.keys().next().value;
      if (oldestKey) consumedKeys.delete(oldestKey);
    }
  }
  consumedKeys.set(replayKey, expiresAt);
}

export async function claimCopilotProposalAtomically(
  data: SignedCopilotProposalData,
  options?: { failClosed?: boolean }
): Promise<boolean> {
  const failClosed = options?.failClosed ?? true;
  const replayKey = `${data.organizationId}:${data.idempotencyKey}`;
  if (consumedKeys.has(replayKey)) return false;
  try {
    const { createAdminClient } = await import("@/lib/supabase/admin");
    const admin = createAdminClient();
    const { data: claimed, error } = await admin.rpc("claim_copilot_proposal_once", {
      p_idempotency_key: replayKey,
      p_organization_id: data.organizationId,
      p_user_id: data.userId,
      p_action: data.actionType,
      p_expires_at: new Date(data.expiresAt).toISOString(),
    });
    if (!error && claimed === true) {
      recordConsumedKey(replayKey, data.expiresAt || Date.now() + PROPOSAL_TTL_MS);
      return true;
    }
    if (!error && claimed === false) return false;
    if (error) {
      console.error("[CopilotProposal] Durable claim RPC error:", error.message);
      if (failClosed) return false;
    } else if (failClosed) {
      console.error("[CopilotProposal] Durable claim RPC returned non-boolean value:", typeof claimed);
      return false;
    }
  } catch (err) {
    console.error("[CopilotProposal] Durable claim exception:", err instanceof Error ? err.message : String(err));
    if (failClosed) return false;
  }
  recordConsumedKey(replayKey, data.expiresAt || Date.now() + PROPOSAL_TTL_MS);
  return true;
}

export function markCopilotProposalConsumed(organizationId: string, idempotencyKey: string) {
  recordConsumedKey(`${organizationId}:${idempotencyKey}`, Date.now() + PROPOSAL_TTL_MS);
}
