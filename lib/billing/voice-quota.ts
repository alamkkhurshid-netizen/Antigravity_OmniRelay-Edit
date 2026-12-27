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
  affordableWalletMinutes: number;
  maxAllowedCallSeconds: number;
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

  const affordableWalletMinutes =
    allowed && overageRatePaise > 0
      ? Math.floor(Math.max(0, walletBalancePaise) / overageRatePaise)
      : 0;
  const totalAvailableMinutes = allowed ? remainingIncludedMinutes + affordableWalletMinutes : 0;

  return {
    allowed,
    reason,
    quotaMinutes: input.quotaMinutes,
    minutesUsed: input.minutesUsed,
    remainingIncludedMinutes,
    affordableWalletMinutes,
    maxAllowedCallSeconds: totalAvailableMinutes * 60,
    walletBalancePaise,
    walletBalanceInr: walletBalancePaise / 100,
    overageRatePaise,
    overageRateInr: overageRatePaise / 100,
  };
}

export function getPaygSlabRatePaise(minutesUsedSoFar: number): number {
  const nextMin = Math.max(1, Math.floor(minutesUsedSoFar) + 1);
  if (nextMin <= 250) return 650;
  if (nextMin <= 500) return 599;
  return 549;
}

/**
 * Dynamically resolves a clinic's voice calling allowance from saas_plans + entitlements + tenant_wallets.
 * Zero hardcoded plan limits.
 */
export async function getVoiceQuotaStatus(organizationId: string): Promise<VoiceAllowanceStatus & { planId: string }> {
  const { createAdminClient } = await import("../supabase/admin");
  const { normalizePlanId, SAAS_PLANS } = await import("./subscription");
  const admin = createAdminClient();
  const [{ data: ent }, { data: wallet }] = await Promise.all([
    admin
      .from("entitlements")
      .select("plan_id, status, trial_ends_at, grace_ends_at, voice_minutes_used, voice_minutes_quota_override")
      .eq("organization_id", organizationId)
      .maybeSingle(),
    admin
      .schema("billing")
      .from("tenant_wallets")
      .select("balance_paise")
      .eq("organization_id", organizationId)
      .maybeSingle(),
  ]);

  const rawStatus = String(ent?.status || "trialing").toLowerCase();
  const trialExpired = rawStatus === "trialing" && Boolean(ent?.trial_ends_at) && new Date(String(ent?.trial_ends_at)).getTime() < Date.now();
  const graceExpired = rawStatus === "past_due" && Boolean(ent?.grace_ends_at) && new Date(String(ent?.grace_ends_at)).getTime() < Date.now();
  const subscriptionInactive =
    !ent || ["suspended", "cancelled", "expired"].includes(rawStatus) || trialExpired || graceExpired;

  const planId = ent?.plan_id || "free";
  const normalizedKey = normalizePlanId(planId);
  const normalizedPlan = SAAS_PLANS[normalizedKey];
  const { data: plan } = await admin
    .from("saas_plans")
    .select("id, voice_minutes_quota, overage_rate_paise, features")
    .eq("id", normalizedKey)
    .maybeSingle();

  const features = (plan?.features as Record<string, unknown> | null) || {};
  const quotaMinutes = ent?.voice_minutes_quota_override ?? plan?.voice_minutes_quota ?? normalizedPlan.voiceMinutesQuota ?? 0;
  const minutesUsed = ent?.voice_minutes_used ?? 0;
  const overageRatePaise =
    normalizedKey === "payg"
      ? getPaygSlabRatePaise(minutesUsed)
      : (plan?.overage_rate_paise ?? normalizedPlan.overageRatePaise ?? 0);
  const aiVoiceEnabled =
    !subscriptionInactive &&
    (Boolean(features.ai_voice_enabled) ||
      Boolean(features.voice_ai_agent) ||
      normalizedPlan.features.includes("voice_ai_agent") ||
      quotaMinutes > 0);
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
 * Evaluates current quota/wallet state after live VPS calls and dispatches any missing alerts (24h deduped).
 */
export async function checkAndDispatchVoiceAlertsFromState(organizationId: string): Promise<void> {
  const { createAdminClient } = await import("../supabase/admin");
  const { dispatchThresholdAlertIfNeeded, dispatchVoiceQuotaAlertIfNeeded } = await import("./alerts");
  const admin = createAdminClient();
  const [{ data: wallet }, status] = await Promise.all([
    admin
      .schema("billing")
      .from("tenant_wallets")
      .select("balance_paise, warning_threshold_paise, critical_threshold_paise")
      .eq("organization_id", organizationId)
      .maybeSingle(),
    getVoiceQuotaStatus(organizationId),
  ]);

  if (status.quotaMinutes > 0) {
    if (status.minutesUsed >= status.quotaMinutes) {
      await dispatchVoiceQuotaAlertIfNeeded(organizationId, "QUOTA_100", {
        quotaMinutes: status.quotaMinutes,
        minutesUsed: status.minutesUsed,
        balanceInr: status.walletBalanceInr,
      });
    } else if (status.minutesUsed >= Math.ceil(status.quotaMinutes * 0.8)) {
      await dispatchVoiceQuotaAlertIfNeeded(organizationId, "QUOTA_80", {
        quotaMinutes: status.quotaMinutes,
        minutesUsed: status.minutesUsed,
        balanceInr: status.walletBalanceInr,
      });
    }
  }

  if (wallet) {
    const warn = Number(wallet.warning_threshold_paise ?? 50000);
    const crit = Number(wallet.critical_threshold_paise ?? 20000);
    const bal = Number(wallet.balance_paise ?? 0);
    const overageActive = status.quotaMinutes === 0 || status.remainingIncludedMinutes === 0;
    if (overageActive && bal < crit) {
      await dispatchThresholdAlertIfNeeded(organizationId, bal, true, true);
    } else if (overageActive && bal < warn) {
      await dispatchThresholdAlertIfNeeded(organizationId, bal, true, false);
    }
  }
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

  const { createAdminClient } = await import("../supabase/admin");
  const { dispatchThresholdAlertIfNeeded, dispatchVoiceQuotaAlertIfNeeded } = await import("./alerts");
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

  const pendingAlerts: Promise<unknown>[] = [];
  if (warningTriggered || criticalTriggered) {
    pendingAlerts.push(
      dispatchThresholdAlertIfNeeded(organizationId, newBalancePaise, warningTriggered, criticalTriggered).catch(
        (err) => console.error("[VoiceQuota] Threshold alert error:", err)
      )
    );
  }

  if (quota100Crossed) {
    pendingAlerts.push(
      dispatchVoiceQuotaAlertIfNeeded(organizationId, "QUOTA_100", {
        quotaMinutes: Number(res?.quota_minutes ?? 0),
        minutesUsed: Number(res?.voice_minutes_used ?? 0),
        balanceInr: newBalancePaise / 100,
      }).catch((err) => console.error("[VoiceQuota] Quota 100 alert error:", err))
    );
  } else if (quota80Crossed) {
    pendingAlerts.push(
      dispatchVoiceQuotaAlertIfNeeded(organizationId, "QUOTA_80", {
        quotaMinutes: Number(res?.quota_minutes ?? 0),
        minutesUsed: Number(res?.voice_minutes_used ?? 0),
        balanceInr: newBalancePaise / 100,
      }).catch((err) => console.error("[VoiceQuota] Quota 80 alert error:", err))
    );
  }

  if (pendingAlerts.length > 0) {
    await Promise.allSettled(pendingAlerts);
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
