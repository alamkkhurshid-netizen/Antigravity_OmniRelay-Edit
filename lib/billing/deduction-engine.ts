import { createAdminClient } from "../supabase/admin";

export type MessageCategory = "utility" | "marketing" | "authentication" | "service" | "voice";
export type MessageChannel = "whatsapp" | "voice" | "sms";

export interface CanSendResult {
  allowed: boolean;
  organizationId: string;
  category: MessageCategory;
  currentBalancePaise: number;
  currentBalanceInr: number;
  estimatedCostPaise: number;
  estimatedCostInr: number;
  bufferUsed: boolean;
  reason: string;
}

export interface DeductionResult {
  success: boolean;
  alreadyDeducted: boolean;
  organizationId: string;
  metaMessageId: string;
  ledgerId?: string;
  deductedPaise: number;
  deductedInr: number;
  newBalancePaise: number;
  newBalanceInr: number;
  warningTriggered: boolean;
  criticalTriggered: boolean;
  unitsBilled?: number;
  unitRatePaise?: number;
}

export interface GstBreakdown {
  baseAmountInr: number;
  gstAmountInr: number;
  totalPayableInr: number;
  baseAmountPaise: number;
  gstAmountPaise: number;
  totalPayablePaise: number;
}

/**
 * Calculates official 18% GST for top-up invoices in India.
 */
export function calculateTopUpWithGst(amountInr: number): GstBreakdown {
  const baseAmountInr = Math.max(0, amountInr);
  const gstAmountInr = Math.round(baseAmountInr * 0.18 * 100) / 100;
  const totalPayableInr = Math.round((baseAmountInr + gstAmountInr) * 100) / 100;

  return {
    baseAmountInr,
    gstAmountInr,
    totalPayableInr,
    baseAmountPaise: Math.round(baseAmountInr * 100),
    gstAmountPaise: Math.round(gstAmountInr * 100),
    totalPayablePaise: Math.round(totalPayableInr * 100),
  };
}

/**
 * Fetches the active base rate from the meta_rate_card configuration table.
 */
export async function getMessageRate(
  category: MessageCategory,
  channel: MessageChannel = "whatsapp",
  countryCode: string = "IN"
): Promise<{ baseRatePaise: number; baseRateInr: number; currency: string }> {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .schema("billing")
    .from("meta_rate_card")
    .select("base_rate_paise, currency")
    .eq("channel", channel)
    .eq("country_code", countryCode)
    .eq("category", category)
    .eq("active", true)
    .maybeSingle();

  if (error || !data) {
    // Official Oct 1, 2026 fallback rates
    const fallbacks: Record<MessageCategory, number> = {
      utility: 12,
      authentication: 12,
      marketing: 78,
      service: 29,
      voice: 399, // ₹3.99 per connected minute (Standard verified margin)
    };
    const baseRatePaise = fallbacks[category] ?? 12;
    return {
      baseRatePaise,
      baseRateInr: baseRatePaise / 100,
      currency: "INR",
    };
  }

  return {
    baseRatePaise: data.base_rate_paise,
    baseRateInr: data.base_rate_paise / 100,
    currency: data.currency,
  };
}

/**
 * Retrieves the platform markup percentage for a tenant.
 * WhatsApp categories always carry 0% Synthycon markup ("Zero overcharge — clinics pay Meta directly").
 */
export async function getMarkupRate(
  organizationId: string,
  category: MessageCategory = "utility"
): Promise<{ tierName: string; markupPercentage: number }> {
  if (category !== "voice") {
    return {
      tierName: "Direct Meta (0% Markup)",
      markupPercentage: 0,
    };
  }

  const supabase = createAdminClient();

  const { data, error } = await supabase
    .schema("billing")
    .from("tenant_pricing_tiers")
    .select("tier_name, markup_percentage")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error || !data) {
    return {
      tierName: "Standard",
      markupPercentage: 0,
    };
  }

  return {
    tierName: data.tier_name || "Standard",
    markupPercentage: Number(data.markup_percentage) || 0,
  };
}

/**
 * Block-Before-Send check.
 * Must be called immediately BEFORE Meta Graph API dispatch or Voice Call connect.
 * Enforces policy:
 * - Marketing: Hard block at ₹0.
 * - Utility/Auth: Allows -₹50 buffer so patient care reminders are never dropped.
 */
export async function canSendMessage(
  organizationId: string,
  category: MessageCategory,
  channel: MessageChannel = "whatsapp",
  countryCode: string = "IN"
): Promise<CanSendResult> {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .schema("billing")
    .rpc("can_send_message", {
      p_organization_id: organizationId,
      p_category: category,
      p_channel: channel,
      p_country_code: countryCode,
    });

  if (error) {
    console.error("[DeductionEngine] can_send_message RPC failed:", error);
    throw new Error(`can_send_message check failed: ${error.message}`);
  }

  const res = typeof data === "string" ? JSON.parse(data) : data;

  return {
    allowed: !!res?.allowed,
    organizationId,
    category,
    currentBalancePaise: res?.current_balance_paise ?? 0,
    currentBalanceInr: (res?.current_balance_paise ?? 0) / 100,
    estimatedCostPaise: res?.estimated_cost_paise ?? 0,
    estimatedCostInr: (res?.estimated_cost_paise ?? 0) / 100,
    bufferUsed: !!res?.buffer_used,
    reason: res?.reason ?? "UNKNOWN",
  };
}

/**
 * Atomic row-level locked deduction and message ledger insertion.
 * Triggered on Meta Delivery Webhook or Voice Call log persistence.
 * Safe against concurrent reminder batch dispatches.
 */
export async function recordAndDeduct(
  organizationId: string,
  metaMessageId: string,
  category: MessageCategory,
  channel: MessageChannel = "whatsapp",
  countryCode: string = "IN",
  quantity: number = 1
): Promise<DeductionResult> {
  if (!organizationId) throw new Error("organizationId required");
  if (!metaMessageId) throw new Error("metaMessageId required for idempotency");

  const supabase = createAdminClient();

  const { data, error } = await supabase
    .schema("billing")
    .rpc("record_and_deduct", {
      p_organization_id: organizationId,
      p_meta_message_id: metaMessageId,
      p_category: category,
      p_channel: channel,
      p_country_code: countryCode,
      p_quantity: Math.max(1, Math.round(quantity)),
    });

  if (error) {
    console.error("[DeductionEngine] record_and_deduct RPC failed:", error);
    throw new Error(`Atomic deduction failed: ${error.message}`);
  }

  const res = typeof data === "string" ? JSON.parse(data) : data;

  const newBalPaise = res?.new_balance_paise ?? res?.balance_paise ?? 0;
  const warningTriggered = !!res?.warning_triggered;
  const criticalTriggered = !!res?.critical_triggered;

  if (warningTriggered || criticalTriggered) {
    try {
      const { dispatchThresholdAlertIfNeeded } = await import("./alerts");
      await dispatchThresholdAlertIfNeeded(
        organizationId,
        newBalPaise,
        warningTriggered,
        criticalTriggered
      );
    } catch (alertErr) {
      console.error("[DeductionEngine] Failed to dispatch threshold alert:", alertErr);
    }
  }

  return {
    success: !!res?.success,
    alreadyDeducted: !!res?.already_deducted,
    organizationId,
    metaMessageId,
    ledgerId: res?.ledger_id,
    deductedPaise: res?.deducted_paise ?? 0,
    deductedInr: (res?.deducted_paise ?? 0) / 100,
    newBalancePaise: newBalPaise,
    newBalanceInr: newBalPaise / 100,
    warningTriggered,
    criticalTriggered,
    unitsBilled: res?.units_billed ?? quantity,
    unitRatePaise: res?.unit_rate_paise,
  };
}
