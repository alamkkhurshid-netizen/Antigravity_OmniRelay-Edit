export type SubscriptionPlanId =
  | "free"
  | "starter"
  | "payg"
  | "voice_starter"
  | "pro_growth"
  | "geo_standalone"
  | "hospital"
  | "specialty_flagship"
  | "network_chain";

export interface PlanDefinition {
  id: SubscriptionPlanId;
  name: string;
  monthlyPriceInr: number;
  monthlyPricePaise: number;
  voiceMinutesQuota: number;
  overageRatePaise: number | null;
  features: string[];
  maxProviders: number; // -1 = unlimited doctors
  maxLocations: number;
  includedGeoBranches: number;
  extraBranchRatePaise: number;
}

export const SAAS_PLANS: Record<SubscriptionPlanId, PlanDefinition> = {
  free: {
    id: "free",
    name: "Visiting Doctor / Free Hook",
    monthlyPriceInr: 0,
    monthlyPricePaise: 0,
    voiceMinutesQuota: 0,
    overageRatePaise: null,
    features: [
      "basic_booking",
      "network_ids",
      "holiday_cascade",
    ],
    maxProviders: 1,
    maxLocations: 1,
    includedGeoBranches: 1,
    extraBranchRatePaise: 349900,
  },
  starter: {
    id: "starter",
    name: "Clinic Core",
    monthlyPriceInr: 999,
    monthlyPricePaise: 99900,
    voiceMinutesQuota: 0,
    overageRatePaise: null,
    features: [
      "basic_booking",
      "network_ids",
      "holiday_cascade",
      "whatsapp_concierge",
      "whatsapp_reminders",
      "standard_templates",
      "patient_inbox",
      "patient_portal",
      "care_pass",
      "doctor_roster",
      "reminders_24h_2h",
      "google_calendar_sync",
      "multi_doctor_queue",
      "quick_actions",
      "rag_knowledge",
    ],
    maxProviders: -1,
    maxLocations: 1,
    includedGeoBranches: 1,
    extraBranchRatePaise: 299900,
  },
  payg: {
    id: "payg",
    name: "Voice Flex (PAYG)",
    monthlyPriceInr: 1499,
    monthlyPricePaise: 149900,
    voiceMinutesQuota: 0,
    overageRatePaise: 650,
    features: [
      "basic_booking",
      "network_ids",
      "holiday_cascade",
      "whatsapp_concierge",
      "whatsapp_reminders",
      "standard_templates",
      "patient_inbox",
      "patient_portal",
      "care_pass",
      "doctor_roster",
      "reminders_24h_2h",
      "google_calendar_sync",
      "multi_doctor_queue",
      "quick_actions",
      "rag_knowledge",
      "voice_ai_agent",
      "missed_call_recovery",
    ],
    maxProviders: -1,
    maxLocations: 1,
    includedGeoBranches: 1,
    extraBranchRatePaise: 299900,
  },
  voice_starter: {
    id: "voice_starter",
    name: "Voice Starter",
    monthlyPriceInr: 2999,
    monthlyPricePaise: 299900,
    voiceMinutesQuota: 150,
    overageRatePaise: 600,
    features: [
      "basic_booking",
      "network_ids",
      "holiday_cascade",
      "whatsapp_concierge",
      "whatsapp_reminders",
      "standard_templates",
      "patient_inbox",
      "patient_portal",
      "care_pass",
      "doctor_roster",
      "reminders_24h_2h",
      "google_calendar_sync",
      "multi_doctor_queue",
      "quick_actions",
      "rag_knowledge",
      "voice_ai_agent",
      "missed_call_recovery",
      "outbound_voice_recall",
      "clinic_copilot",
      "visit_notes_scribe_capped",
      "morning_brief",
    ],
    maxProviders: -1,
    maxLocations: 2,
    includedGeoBranches: 1,
    extraBranchRatePaise: 299900,
  },
  pro_growth: {
    id: "pro_growth",
    name: "Pro Growth Suite",
    monthlyPriceInr: 4999,
    monthlyPricePaise: 499900,
    voiceMinutesQuota: 300,
    overageRatePaise: 600,
    features: [
      "basic_booking",
      "network_ids",
      "holiday_cascade",
      "whatsapp_concierge",
      "whatsapp_reminders",
      "standard_templates",
      "patient_inbox",
      "patient_portal",
      "care_pass",
      "doctor_roster",
      "reminders_24h_2h",
      "google_calendar_sync",
      "multi_doctor_queue",
      "quick_actions",
      "rag_knowledge",
      "voice_ai_agent",
      "missed_call_recovery",
      "outbound_voice_recall",
      "clinic_copilot",
      "visit_notes_scribe",
      "morning_brief",
      "admin_watchdog_agent",
      "growth_officer_agent",
      "google_reviews_enabled",
      "email_campaigns_enabled",
      "campaigns_broadcast",
      "priority_support",
    ],
    maxProviders: -1,
    maxLocations: 5,
    includedGeoBranches: 1,
    extraBranchRatePaise: 299900,
  },
  geo_standalone: {
    id: "geo_standalone",
    name: "AI Search (GEO/AEO) & Maps Standalone",
    monthlyPriceInr: 4999,
    monthlyPricePaise: 499900,
    voiceMinutesQuota: 0,
    overageRatePaise: null,
    features: [
      "google_reviews_enabled",
      "geo_ai_growth",
      "standalone_geo",
    ],
    maxProviders: -1,
    maxLocations: 1,
    includedGeoBranches: 1,
    extraBranchRatePaise: 349900,
  },
  hospital: {
    id: "hospital",
    name: "Hospital & Multi-Branch",
    monthlyPriceInr: 14999,
    monthlyPricePaise: 1499900,
    voiceMinutesQuota: 1000,
    overageRatePaise: 550,
    features: [
      "basic_booking",
      "network_ids",
      "holiday_cascade",
      "whatsapp_concierge",
      "whatsapp_reminders",
      "standard_templates",
      "patient_inbox",
      "patient_portal",
      "care_pass",
      "doctor_roster",
      "reminders_24h_2h",
      "google_calendar_sync",
      "multi_doctor_queue",
      "quick_actions",
      "rag_knowledge",
      "voice_ai_agent",
      "missed_call_recovery",
      "outbound_voice_recall",
      "clinic_copilot",
      "visit_notes_scribe",
      "morning_brief",
      "admin_watchdog_agent",
      "growth_officer_agent",
      "google_reviews_enabled",
      "email_campaigns_enabled",
      "campaigns_broadcast",
      "custom_branding",
      "priority_support",
      "oem_control_plane",
    ],
    maxProviders: -1,
    maxLocations: 25,
    includedGeoBranches: 2,
    extraBranchRatePaise: 249900,
  },
  specialty_flagship: {
    id: "specialty_flagship",
    name: "Specialty Flagship (3 Branches)",
    monthlyPriceInr: 21999,
    monthlyPricePaise: 2199900,
    voiceMinutesQuota: 1500,
    overageRatePaise: 500,
    features: [
      "basic_booking",
      "network_ids",
      "holiday_cascade",
      "whatsapp_concierge",
      "whatsapp_reminders",
      "standard_templates",
      "patient_inbox",
      "patient_portal",
      "care_pass",
      "doctor_roster",
      "reminders_24h_2h",
      "google_calendar_sync",
      "multi_doctor_queue",
      "quick_actions",
      "rag_knowledge",
      "voice_ai_agent",
      "missed_call_recovery",
      "outbound_voice_recall",
      "clinic_copilot",
      "visit_notes_scribe",
      "morning_brief",
      "admin_watchdog_agent",
      "growth_officer_agent",
      "google_reviews_enabled",
      "geo_ai_growth",
      "email_campaigns_enabled",
      "campaigns_broadcast",
      "custom_branding",
      "priority_support",
      "oem_control_plane",
    ],
    maxProviders: -1,
    maxLocations: 3,
    includedGeoBranches: 3,
    extraBranchRatePaise: 249900,
  },
  network_chain: {
    id: "network_chain",
    name: "Diagnostic & Hospital Network",
    monthlyPriceInr: 44999,
    monthlyPricePaise: 4499900,
    voiceMinutesQuota: 3500,
    overageRatePaise: 475,
    features: [
      "basic_booking",
      "network_ids",
      "holiday_cascade",
      "whatsapp_concierge",
      "whatsapp_reminders",
      "standard_templates",
      "patient_inbox",
      "patient_portal",
      "care_pass",
      "doctor_roster",
      "reminders_24h_2h",
      "google_calendar_sync",
      "multi_doctor_queue",
      "rag_knowledge",
      "voice_ai_agent",
      "outbound_voice_recall",
      "google_reviews_enabled",
      "geo_ai_growth",
      "email_campaigns_enabled",
      "campaigns_broadcast",
      "custom_branding",
      "priority_support",
      "oem_control_plane",
    ],
    maxProviders: -1,
    maxLocations: 10,
    includedGeoBranches: 10,
    extraBranchRatePaise: 249900,
  },
};

export function normalizePlanId(rawPlanId?: string | null): SubscriptionPlanId {
  const key = String(rawPlanId ?? "").trim().toLowerCase();
  if (key === "network_chain") return "network_chain";
  if (key === "specialty_flagship") return "specialty_flagship";
  if (key === "geo_standalone") return "geo_standalone";
  if (key === "hospital" || key === "plan_pro" || key === "pro") return "hospital";
  if (key === "pro_growth" || key === "plan_growth" || key === "growth") return "pro_growth";
  if (key === "voice_starter") return "voice_starter";
  if (key === "payg") return "payg";
  if (key === "starter" || key === "clinic_crm" || key === "plan_launchpad" || key === "launchpad" || key === "launch") {
    return "starter";
  }
  return "free";
}

export interface BillingCheckoutQuote {
  planId: SubscriptionPlanId;
  planBasePaise: number;
  includeGeoAddon: boolean;
  geoIncludedNatively: boolean;
  geoAddonPaise: number;
  branchCount: number;
  includedBranches: number;
  extraBranchCount: number;
  extraBranchRatePaise: number;
  extraBranchPaise: number;
  totalBasePaise: number;
  bundleSavingsPaise: number;
}

/**
 * Single source of truth for bundle GEO/AEO + Extra Branch pricing calculations across UI & Checkout API.
 */
export function calculateGeoBundleQuote(params: {
  planId: string;
  planBasePaise?: number;
  includeGeoAddon?: boolean;
  branchCount?: number;
}): BillingCheckoutQuote {
  const planId = normalizePlanId(params.planId);
  const def = SAAS_PLANS[planId];
  const planBasePaise = typeof params.planBasePaise === "number" ? params.planBasePaise : def.monthlyPricePaise;
  const geoIncludedNatively = def.features.includes("geo_ai_growth");
  const includeGeoAddon = geoIncludedNatively || Boolean(params.includeGeoAddon);

  let geoAddonPaise = 0;
  let bundleSavingsPaise = 0;
  if (!geoIncludedNatively && includeGeoAddon) {
    if (planId === "pro_growth") {
      geoAddonPaise = 349900; // ₹3,499/mo bundled (Save ₹1,500 vs ₹4,999 standalone)
      bundleSavingsPaise = 150000;
    } else if (planId === "free") {
      geoAddonPaise = 499900; // Standalone price if paired with free hook
      bundleSavingsPaise = 0;
    } else {
      geoAddonPaise = 399900; // ₹3,999/mo bundled (Save ₹1,000 vs ₹4,999 standalone)
      bundleSavingsPaise = 100000;
    }
  }

  const branchCount = Math.max(1, Math.min(50, Math.floor(Number(params.branchCount ?? 1))));
  const includedBranches = def.includedGeoBranches;
  const extraBranchCount = includeGeoAddon ? Math.max(0, branchCount - includedBranches) : 0;
  const extraBranchPaise = extraBranchCount * def.extraBranchRatePaise;
  const totalBasePaise = planBasePaise + geoAddonPaise + extraBranchPaise;

  return {
    planId,
    planBasePaise,
    includeGeoAddon,
    geoIncludedNatively,
    geoAddonPaise,
    branchCount,
    includedBranches,
    extraBranchCount,
    extraBranchRatePaise: def.extraBranchRatePaise,
    extraBranchPaise,
    totalBasePaise,
    bundleSavingsPaise,
  };
}

export interface EntitlementCheckResult {
  allowed: boolean;
  status: "active" | "trialing" | "past_due" | "suspended" | "cancelled" | "expired";
  planId: string;
  reason?: string;
}

/**
 * Enforces feature gating based on the tenant's current subscription plan and entitlement status.
 * Suspended workspaces are strictly restricted to read-only views.
 */
export async function checkFeatureEntitlement(
  organizationId: string,
  requiredFeature: string
): Promise<EntitlementCheckResult> {
  const { createAdminClient } = await import("../supabase/admin");
  const admin = createAdminClient();

  const { data: ent, error } = await admin
    .from("entitlements")
    .select("plan_id, status, trial_ends_at, current_period_end, features")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error || !ent) {
    return {
      allowed: false,
      status: "suspended",
      planId: "none",
      reason: "No active entitlement record found for this organization.",
    };
  }

  const status = (ent.status as EntitlementCheckResult["status"]) || "trialing";

  // Hard stop on suspended, cancelled, or expired tenants
  if (status === "suspended" || status === "cancelled" || status === "expired") {
    return {
      allowed: false,
      status,
      planId: ent.plan_id || "none",
      reason: "Workspace subscription is inactive or expired. Please renew your plan to continue.",
    };
  }

  // Active trial check
  if (status === "trialing") {
    if (ent.trial_ends_at && new Date(ent.trial_ends_at).getTime() < Date.now()) {
      return {
        allowed: false,
        status: "suspended",
        planId: ent.plan_id || "trial",
        reason: "Trial period expired. Please select a subscription plan to continue.",
      };
    }
    // During valid trial, allow all core features
    return {
      allowed: true,
      status: "trialing",
      planId: ent.plan_id || "trial",
    };
  }

  // Map database plan_id to normalized Synthycon plan definition
  const planKey = normalizePlanId(ent.plan_id);
  const planDef = SAAS_PLANS[planKey];

  const entFeatures = (ent.features as Record<string, unknown> | null) || null;
  if (entFeatures && typeof entFeatures[requiredFeature] === "boolean") {
    if (Boolean(entFeatures[requiredFeature])) {
      return { allowed: true, status, planId: planDef.id };
    }
  }

  let dbFeatureOverride: boolean | undefined;
  const { data: dbPlan } = await admin
    .from("saas_plans")
    .select("features")
    .eq("id", planKey)
    .maybeSingle();
  const dbFeatures = (dbPlan?.features as Record<string, unknown> | null) || null;
  if (dbFeatures && typeof dbFeatures[requiredFeature] === "boolean") {
    dbFeatureOverride = Boolean(dbFeatures[requiredFeature]);
  }

  const hasFeature =
    dbFeatureOverride !== undefined
      ? dbFeatureOverride
      : planDef.features.includes(requiredFeature);
  if (!hasFeature) {
    return {
      allowed: false,
      status,
      planId: planDef.id,
      reason: `Feature '${requiredFeature}' requires an upgrade or GEO/AEO add-on from ${planDef.name}.`,
    };
  }

  return {
    allowed: true,
    status,
    planId: planDef.id,
  };
}

export interface OrganizationQuotaCheckResult {
  allowed: boolean;
  current: number;
  limit: number | null;
  planId: string;
  reason?: string;
}

/**
 * Enforces numeric subscription quotas (`seats`, `locations`, `whatsapp_conversations`) from entitlements + saas_plans.
 */
export async function checkOrganizationQuota(
  organizationId: string,
  quotaType: "seats" | "locations" | "whatsapp_conversations"
): Promise<OrganizationQuotaCheckResult> {
  const { createAdminClient } = await import("../supabase/admin");
  const admin = createAdminClient();

  const { data: ent } = await admin
    .from("entitlements")
    .select("plan_id, status, max_workspaces, max_seats, conversations_quota")
    .eq("organization_id", organizationId)
    .maybeSingle();

  const planKey = normalizePlanId(ent?.plan_id);
  const planDef = SAAS_PLANS[planKey];
  if (!ent || ent.status === "suspended" || ent.status === "cancelled" || ent.status === "expired") {
    return {
      allowed: false,
      current: 0,
      limit: 0,
      planId: planKey,
      reason: "Workspace subscription is suspended or unprovisioned. Check Billing to reactivate.",
    };
  }

  if (quotaType === "seats") {
    const limit = ent.max_seats ?? (planKey === "network_chain" ? 100 : planKey === "specialty_flagship" ? 35 : planKey === "hospital" ? 50 : planKey === "pro_growth" ? 15 : planKey === "free" ? 2 : 5);
    const { count } = await admin
      .from("agents")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("ai", false);
    const current = count ?? 0;
    if (ent.status !== "trialing" && current >= limit) {
      return {
        allowed: false,
        current,
        limit,
        planId: planDef.id,
        reason: `Team staff limit reached (${current}/${limit} seats on ${planDef.name}). Upgrade in Billing to invite more staff.`,
      };
    }
    return { allowed: true, current, limit, planId: planDef.id };
  }

  if (quotaType === "locations") {
    const limit = ent.max_workspaces ?? planDef.maxLocations;
    const { count } = await admin
      .from("business_locations")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", organizationId);
    const current = count ?? 0;
    if (ent.status !== "trialing" && current >= limit) {
      return {
        allowed: false,
        current,
        limit,
        planId: planDef.id,
        reason: `Branch limit reached (${current}/${limit} locations on ${planDef.name}). Upgrade or add branches in Billing.`,
      };
    }
    return { allowed: true, current, limit, planId: planDef.id };
  }

  // Monthly WhatsApp conversation usage check
  const limit = ent.conversations_quota ?? 500;
  if (limit <= 0 && planKey === "geo_standalone") {
    return {
      allowed: false,
      current: 0,
      limit: 0,
      planId: planDef.id,
      reason: `WhatsApp campaigns are not included in ${planDef.name}. Add Clinic CRM or Pro Growth to enable WhatsApp.`,
    };
  }
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const { count } = await admin
    .from("operational_usage_events")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .gte("occurred_at", monthStart.toISOString());
  const current = count ?? 0;
  if (ent.status !== "trialing" && limit > 0 && current >= limit) {
    return {
      allowed: false,
      current,
      limit,
      planId: planDef.id,
      reason: `Monthly WhatsApp conversation quota reached (${current}/${limit} on ${planDef.name}). Upgrade your plan in Billing.`,
    };
  }
  return { allowed: true, current, limit, planId: planDef.id };
}

export type DunningTransition = "payment_failed" | "payment_succeeded" | "cancelled" | "upgraded";

/**
 * Manages the subscription lifecycle state machine and dunning flow.
 * Dunning policy:
 * - Failure 1 & 2: Set status to 'past_due', grant 7-day grace period, send notification.
 * - Failure 3: Set status to 'suspended', pause active messaging workers.
 */
export async function handleSubscriptionTransition(
  organizationId: string,
  event: DunningTransition,
  metadata: { newPlanId?: SubscriptionPlanId; failureReason?: string } = {}
) {
  const { createAdminClient } = await import("../supabase/admin");
  const admin = createAdminClient();

  const { data: ent } = await admin
    .from("entitlements")
    .select("status, plan_id, extra")
    .eq("organization_id", organizationId)
    .single();

  const extra = (ent?.extra || {}) as Record<string, unknown>;
  const dunningInfo = (extra.dunning || { retryCount: 0, gracePeriodEndsAt: null }) as {
    retryCount: number;
    gracePeriodEndsAt: string | null;
  };

  const now = new Date();

  if (event === "payment_succeeded") {
    // Reset dunning state, renew period for 30 days
    const nextPeriodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await admin
      .from("entitlements")
      .update({
        status: "active",
        current_period_end: nextPeriodEnd,
        extra: {
          ...extra,
          dunning: { retryCount: 0, gracePeriodEndsAt: null, lastSuccessAt: now.toISOString() },
        },
      })
      .eq("organization_id", organizationId);

    return { success: true, status: "active", nextPeriodEnd };
  }

  if (event === "upgraded" && metadata.newPlanId) {
    await admin
      .from("entitlements")
      .update({
        plan_id: metadata.newPlanId,
        status: "active",
      })
      .eq("organization_id", organizationId);

    return { success: true, status: "active", planId: metadata.newPlanId };
  }

  if (event === "payment_failed") {
    const newRetryCount = (dunningInfo.retryCount || 0) + 1;
    const isSuspension = newRetryCount >= 3;

    let gracePeriodEnd = dunningInfo.gracePeriodEndsAt;
    if (!gracePeriodEnd) {
      // 7 days grace period from first failure
      gracePeriodEnd = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
    }

    const newStatus = isSuspension ? "suspended" : "past_due";

    await admin
      .from("entitlements")
      .update({
        status: newStatus,
        extra: {
          ...extra,
          dunning: {
            retryCount: newRetryCount,
            gracePeriodEndsAt: gracePeriodEnd,
            lastFailedAt: now.toISOString(),
            failureReason: metadata.failureReason || "Payment capture declined",
          },
        },
      })
      .eq("organization_id", organizationId);

    // Record operational event for monitoring
    await admin.from("operational_events").insert({
      organization_id: organizationId,
      event_source: "subscription_dunning_engine",
      severity: isSuspension ? "critical" : "warning",
      error_code: isSuspension ? "SUBSCRIPTION_SUSPENDED" : "SUBSCRIPTION_PAST_DUE",
      safe_message: isSuspension
        ? `Workspace suspended after 3 failed subscription payment retries.`
        : `Payment failed (attempt ${newRetryCount}/3). Grace period active until ${gracePeriodEnd}.`,
      metadata: {
        retry_count: newRetryCount,
        grace_period_ends_at: gracePeriodEnd,
        reason: metadata.failureReason,
      },
    });

    return {
      success: true,
      status: newStatus,
      retryCount: newRetryCount,
      gracePeriodEndsAt: gracePeriodEnd,
    };
  }

  if (event === "cancelled") {
    await admin
      .from("entitlements")
      .update({
        status: "cancelled",
        extra: {
          ...extra,
          cancelled_at: now.toISOString(),
        },
      })
      .eq("organization_id", organizationId);

    return { success: true, status: "cancelled" };
  }

  return { success: false, error: `Unhandled event: ${event}` };
}
