import { createAdminClient } from "@/lib/supabase/admin";
import { dispatchThresholdAlertIfNeeded, dispatchVoiceQuotaAlertIfNeeded } from "./alerts";
import { normalizePlanId, SAAS_PLANS } from "./subscription";

export interface VoiceAllowanceInput {
  aiVoiceEnabled: boolean;
  quotaMinutes: number;
  minutesUsed: number;
  walletBalancePaise: number;
  overageRatePaise: number;
}

export interface VoiceAllowanceStatus {
  allowed: boolean;
  reason: "INCLUDED_QUOTA" | "WALLET_OVERAGE" | "PLAN_VOICE_DISABLED" | "QUOTA_AND_WALLET_EXHAUSTED";
  quotaMinutes: number;
  minutesUsed: number;
  remainingIncludedMinutes: number;
  walletBalancePaise: number;
  walletBalanceInr: number;
  overageRatePaise: number;
  overageRateInr: number;
}

export interface ConsumeVoiceResult {
  success: boolean;
  alreadyDeducted: boolean;
  billedMinutes: number;
  includedUsed: number;
  overageMinutes: number;
  overagePaise: number;
  overageInr: number;
  remainingIncludedMinutes: number;
  newBalancePaise: number;
  newBalanceInr: number;
  warningTriggered: boolean;
  criticalTriggered: boolean;
  quota80Crossed: boolean;
  quota100Crossed: boolean;
}

export function computePulseMinutes(durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return 0;
  return Math.max(1, Math.ceil(durationSeconds / 60));
}

export function evaluateVoiceAllowance(input: VoiceAllowanceInput): VoiceAllowanceStatus {
  const remainingIncludedMinutes = Math.max(0, input.quotaMinutes - input.minutesUsed);
  const overageRatePaise = Math.max(0, input.overageRatePaise);
  const walletBalancePaise = input.walletBalancePaise;

  let allowed = false;
  let reason: VoiceAllowanceStatus["reason"] = "QUOTA_AND_WALLET_EXHAUSTED";

  if (!input.aiVoiceEnabled) {
    allowed = false;
    reason = "PLAN_VOICE_DISABLED";
  } else if (remainingIncludedMinutes > 0) {
    allowed = true;
    reason = "INCLUDED_QUOTA";
  } else if (overageRatePaise > 0 && walletBalancePaise >= overageRatePaise) {
    allowed = true;
    reason = "WALLET_OVERAGE";
  }

  return {
    allowed,
    reason,
    quotaMinutes: input.quotaMinutes,
    minutesUsed: input.minutesUsed,
    remainingIncludedMinutes,
    walletBalancePaise,
    walletBalanceInr: walletBalancePaise / 100,
    overageRatePaise,
    overageRateInr: overageRatePaise / 100,
  };
}

/**
 * Dynamically resolves a clinic's voice calling allowance from saas_plans + entitlements + tenant_wallets.
 * Zero hardcoded plan limits.
 */
export async function getVoiceQuotaStatus(organizationId: string): Promise<VoiceAllowanceStatus & { planId: string }> {
  const admin = createAdminClient();
  const [{ data: ent }, { data: wallet }] = await Promise.all([
    admin
      .from("entitlements")
      .select("plan_id, status, voice_minutes_used, voice_minutes_quota_override")
      .eq("organization_id", organizationId)
      .maybeSingle(),
    admin
      .schema("billing")
      .from("tenant_wallets")
      .select("balance_paise")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);

  const planId = ent?.plan_id || "free";
  const normalizedPlan = SAAS_PLANS[normalizePlanId(planId)];
  const { data: plan } = await admin
    .from("saas_plans")
    .select("id, voice_minutes_quota, overage_rate_paise, features")
    .eq("id", planId)
    .maybeSingle();

  const features = (plan?.features as Record<string, unknown> | null) || {};
  const quotaMinutes = ent?.voice_minutes_quota_override ?? plan?.voice_minutes_quota ?? normalizedPlan.voiceMinutesQuota ?? 0;
  const minutesUsed = ent?.voice_minutes_used ?? 0;
  const overageRatePaise = plan?.overage_rate_paise ?? normalizedPlan.overageRatePaise ?? 500;
  const aiVoiceEnabled =
    Boolean(features.ai_voice_enabled) ||
    normalizedPlan.features.includes("voice_ai_agent") ||
    quotaMinutes > 0;
  const walletBalancePaise = wallet?.balance_paise ?? 0;

  return {
    planId,
    ...evaluateVoiceAllowance({
      aiVoiceEnabled,
      quotaMinutes,
      minutesUsed,
      walletBalancePaise,
      overageRatePaise,
    }),
  };
}

/**
 * Atomically consumes plan-included voice minutes first, then deducts overage minutes from the prepaid wallet.
 */
export async function consumeVoiceMinutes(
  organizationId: string,
  callId: string,
  durationSeconds: number
): Promise<ConsumeVoiceResult> {
  const billedMinutes = computePulseMinutes(durationSeconds);
  if (billedMinutes <= 0) {
    return {
      success: true,
      alreadyDeducted: false,
      billedMinutes: 0,
      includedUsed: 0,
      overageMinutes: 0,
      overagePaise: 0,
      overageInr: 0,
      remainingIncludedMinutes: 0,
      newBalancePaise: 0,
      newBalanceInr: 0,
      warningTriggered: false,
      criticalTriggered: false,
      quota80Crossed: false,
      quota100Crossed: false,
    };
  }

  const admin = createAdminClient();
  const { data, error } = await admin.schema("billing").rpc("consume_voice_minutes", {
    p_organization_id: organizationId,
    p_call_id: callId,
    p_minutes: billedMinutes,
  });

  if (error) {
    throw new Error(`consume_voice_minutes RPC failed: ${error.message}`);
  }

  const res = (typeof data === "string" ? JSON.parse(data) : data) as Record<string, any>;
  const newBalancePaise = Number(res?.balance_paise ?? 0);
  const warningTriggered = Boolean(res?.warning_triggered);
  const criticalTriggered = Boolean(res?.critical_triggered);
  const quota80Crossed = Boolean(res?.quota_80_crossed);
  const quota100Crossed = Boolean(res?.quota_100_crossed);

  if (warningTriggered || criticalTriggered) {
    void dispatchThresholdAlertIfNeeded(organizationId, newBalancePaise, warningTriggered, criticalTriggered).catch(
      (err) => console.error("[VoiceQuota] Threshold alert error:", err)
    );
  }

  if (quota100Crossed) {
    void dispatchVoiceQuotaAlertIfNeeded(organizationId, "QUOTA_100", {
      quotaMinutes: Number(res?.quota_minutes ?? 0),
      minutesUsed: Number(res?.voice_minutes_used ?? 0),
      balanceInr: newBalancePaise / 100,
    }).catch((err) => console.error("[VoiceQuota] Quota 100 alert error:", err));
  } else if (quota80Crossed) {
    void dispatchVoiceQuotaAlertIfNeeded(organizationId, "QUOTA_80", {
      quotaMinutes: Number(res?.quota_minutes ?? 0),
      minutesUsed: Number(res?.voice_minutes_used ?? 0),
      balanceInr: newBalancePaise / 100,
    }).catch((err) => console.error("[VoiceQuota] Quota 80 alert error:", err));
  }

  return {
    success: Boolean(res?.success),
    alreadyDeducted: Boolean(res?.already_deducted),
    billedMinutes,
    includedUsed: Number(res?.included_used ?? 0),
    overageMinutes: Number(res?.overage_minutes ?? 0),
    overagePaise: Number(res?.deducted_paise ?? 0),
    overageInr: Number(res?.deducted_paise ?? 0) / 100,
    remainingIncludedMinutes: Number(res?.remaining_included_minutes ?? 0),
    newBalancePaise,
    newBalanceInr: newBalancePaise / 100,
    warningTriggered,
    criticalTriggered,
    quota80Crossed,
    quota100Crossed,
  };
}
