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
      "live_queue",
      "multi_doctor_queue",
      "quick_actions",
      "digital_rx",
      "vaccines",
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
      "live_queue",
      "multi_doctor_queue",
      "quick_actions",
      "digital_rx",
      "vaccines",
      "rag_knowledge",
      "voice_ai_agent",
      "ai_voice_enabled",
      "missed_call_recovery",
      "outbound_voice_recall",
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
      "live_queue",
      "multi_doctor_queue",
      "quick_actions",
      "digital_rx",
      "vaccines",
      "rag_knowledge",
      "voice_ai_agent",
      "ai_voice_enabled",
      "missed_call_recovery",
      "outbound_voice_recall",
      "clinic_copilot",
      "visit_notes_scribe_capped",
      "report_ocr_capped",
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
      "live_queue",
      "multi_doctor_queue",
      "quick_actions",
      "digital_rx",
      "vaccines",
      "rag_knowledge",
      "voice_ai_agent",
      "ai_voice_enabled",
      "missed_call_recovery",
      "outbound_voice_recall",
      "clinic_copilot",
      "visit_notes_scribe",
      "visit_notes_scribe_capped",
      "report_ocr",
      "report_ocr_capped",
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
      "live_queue",
      "multi_doctor_queue",
      "quick_actions",
      "digital_rx",
      "vaccines",
      "rag_knowledge",
      "voice_ai_agent",
      "ai_voice_enabled",
      "missed_call_recovery",
      "outbound_voice_recall",
      "clinic_copilot",
      "visit_notes_scribe",
      "visit_notes_scribe_capped",
      "report_ocr",
      "report_ocr_capped",
      "morning_brief",
      "admin_watchdog_agent",
      "growth_officer_agent",
      "google_reviews_enabled",
      "email_campaigns_enabled",
      "campaigns_broadcast",
      "custom_branding",
      "priority_support",
      "support_agent",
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
      "live_queue",
      "multi_doctor_queue",
      "quick_actions",
      "digital_rx",
      "vaccines",
      "rag_knowledge",
      "voice_ai_agent",
      "ai_voice_enabled",
      "missed_call_recovery",
      "outbound_voice_recall",
      "clinic_copilot",
      "visit_notes_scribe",
      "visit_notes_scribe_capped",
      "report_ocr",
      "report_ocr_capped",
      "morning_brief",
      "admin_watchdog_agent",
      "growth_officer_agent",
      "google_reviews_enabled",
      "geo_ai_growth",
      "email_campaigns_enabled",
      "campaigns_broadcast",
      "custom_branding",
      "priority_support",
      "support_agent",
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
      "live_queue",
      "multi_doctor_queue",
      "quick_actions",
      "digital_rx",
      "vaccines",
      "rag_knowledge",
      "voice_ai_agent",
      "ai_voice_enabled",
      "missed_call_recovery",
      "outbound_voice_recall",
      "clinic_copilot",
      "visit_notes_scribe",
      "visit_notes_scribe_capped",
      "report_ocr",
      "report_ocr_capped",
      "morning_brief",
      "admin_watchdog_agent",
      "growth_officer_agent",
      "google_reviews_enabled",
      "geo_ai_growth",
      "email_campaigns_enabled",
      "campaigns_broadcast",
      "custom_branding",
      "priority_support",
      "support_agent",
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

  const includedBranches = def.includedGeoBranches;
  const branchCount = includeGeoAddon
    ? Math.max(1, Math.min(50, Math.floor(Number(params.branchCount ?? def.maxLocations))))
    : def.maxLocations;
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

export interface OrganizationEntitlementSummary {
  status: "active" | "trialing" | "past_due" | "suspended" | "cancelled" | "expired";
  planId: SubscriptionPlanId;
  planDef: PlanDefinition;
  maxWorkspaces: number;
  maxSeats: number;
  conversationsQuota: number;
  isTrialing: boolean;
  graceEndsAt: string | null;
  features: Record<string, boolean>;
}

export async function getOrganizationEntitlements(
  organizationId: string
): Promise<OrganizationEntitlementSummary | null> {
  const { createAdminClient } = await import("../supabase/admin");
  const admin = createAdminClient();
  const { data: ent } = await admin
    .from("entitlements")
    .select("plan_id, status, trial_ends_at, grace_ends_at, max_workspaces, max_seats, conversations_quota, features")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!ent) return null;

  const planKey = normalizePlanId(ent.plan_id);
  const planDef = SAAS_PLANS[planKey];
  const { data: dbPlan } = await admin
    .from("saas_plans")
    .select("features, max_locations, max_seats, conversations_quota")
    .eq("id", planKey)
    .maybeSingle();

  const merged: Record<string, boolean> = {};
  for (const key of planDef.features) merged[key] = true;

  const dbFeatures = dbPlan?.features && !Array.isArray(dbPlan.features) ? (dbPlan.features as Record<string, unknown>) : null;
  if (dbFeatures) {
    for (const [k, v] of Object.entries(dbFeatures)) {
      if (typeof v === "boolean") merged[k] = v;
    }
  }

  const entFeatures = ent.features && !Array.isArray(ent.features) ? (ent.features as Record<string, unknown>) : null;
  if (entFeatures) {
    for (const [k, v] of Object.entries(entFeatures)) {
      if (typeof v === "boolean") merged[k] = v;
    }
  }

  const status = (ent.status as OrganizationEntitlementSummary["status"]) || "trialing";
  return {
    status,
    planId: planKey,
    planDef,
    maxWorkspaces: ent.max_workspaces ?? dbPlan?.max_locations ?? planDef.maxLocations,
    maxSeats: ent.max_seats ?? dbPlan?.max_seats ?? (planKey === "free" ? 2 : 9999),
    conversationsQuota: ent.conversations_quota ?? dbPlan?.conversations_quota ?? 500,
    isTrialing: status === "trialing" && (!ent.trial_ends_at || new Date(ent.trial_ends_at).getTime() >= Date.now()),
    graceEndsAt: ent.grace_ends_at ?? null,
    features: merged,
  };
}

/**
 * Enforces feature gating based on the tenant's current subscription plan and entitlement status.
 * Suspended, expired, or overdue workspaces are strictly restricted.
 */
export async function checkFeatureEntitlement(
  organizationId: string,
  requiredFeature: string
): Promise<EntitlementCheckResult> {
  const { createAdminClient } = await import("../supabase/admin");
  const admin = createAdminClient();

  const { data: ent, error } = await admin
    .from("entitlements")
    .select("plan_id, status, trial_ends_at, current_period_end, grace_ends_at, features")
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

  if (status === "suspended" || status === "cancelled" || status === "expired") {
    return {
      allowed: false,
      status,
      planId: ent.plan_id || "none",
      reason: "Workspace subscription is inactive or expired. Please renew your plan to continue.",
    };
  }

  if (status === "past_due" && ent.grace_ends_at && new Date(ent.grace_ends_at).getTime() < Date.now()) {
    return {
      allowed: false,
      status: "expired",
      planId: ent.plan_id || "none",
      reason: "Grace period ended for overdue invoice. Please renew in Billing to restore access.",
    };
  }

  if (status === "trialing") {
    if (ent.trial_ends_at && new Date(ent.trial_ends_at).getTime() < Date.now()) {
      return {
        allowed: false,
        status: "expired",
        planId: ent.plan_id || "trial",
        reason: "Your 7-day free trial expired. Please activate a subscription plan in Billing to continue.",
      };
    }
    // Enforce the actual mapped trial plan's feature set (prevents Pro/Enterprise feature leaks on Clinic Core trials)
  }

  const planKey = normalizePlanId(ent.plan_id);
  const planDef = SAAS_PLANS[planKey];

  const entFeatures = ent.features && !Array.isArray(ent.features)
    ? (ent.features as Record<string, unknown>)
    : null;
  if (entFeatures && typeof entFeatures[requiredFeature] === "boolean") {
    const allowed = Boolean(entFeatures[requiredFeature]);
    return allowed
      ? { allowed: true, status, planId: planDef.id }
      : {
          allowed: false,
          status,
          planId: planDef.id,
          reason: `Feature '${requiredFeature}' requires an upgrade from ${planDef.name}.`,
        };
  }

  let dbFeatureOverride: boolean | undefined;
  const { data: dbPlan } = await admin
    .from("saas_plans")
    .select("features")
    .eq("id", planKey)
    .maybeSingle();
  const dbFeatures = dbPlan?.features && !Array.isArray(dbPlan.features)
    ? (dbPlan.features as Record<string, unknown>)
    : null;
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

/**
 * Checks whether an organization has full vs capped access to a deliverable
 * (e.g. Visit Notes Scribe 150/mo, Report OCR 100/mo on Voice Starter) and atomically increments its monthly counter.
 */
export async function consumeMonthlyFeatureQuota(params: {
  organizationId: string;
  fullFeatureKey: string;
  cappedFeatureKey: string;
  cappedMonthlyLimit: number;
  usageBucketKey: string;
}): Promise<{ allowed: boolean; status: string; planId: string; current?: number; limit?: number | null; reason?: string }> {
  const fullCheck = await checkFeatureEntitlement(params.organizationId, params.fullFeatureKey);
  const cappedCheck = fullCheck.allowed ? fullCheck : await checkFeatureEntitlement(params.organizationId, params.cappedFeatureKey);

  if (!fullCheck.allowed && !cappedCheck.allowed) {
    return {
      allowed: false,
      status: fullCheck.status,
      planId: fullCheck.planId,
      reason: fullCheck.reason || `Upgrade to Voice Starter or Pro Growth Suite to unlock ${params.usageBucketKey}.`,
    };
  }

  // Enforce safe anti-abuse cap (20/trial) when workspace is on 7-day free trial
  const effectiveLimit =
    fullCheck.status === "trialing"
      ? 20
      : fullCheck.allowed
        ? null
        : params.cappedMonthlyLimit;

  if (effectiveLimit === null) {
    return { allowed: true, status: fullCheck.status, planId: fullCheck.planId, limit: null };
  }

  const { createAdminClient } = await import("../supabase/admin");
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("consume_monthly_feature_quota", {
    p_organization_id: params.organizationId,
    p_feature_key: params.usageBucketKey,
    p_limit: effectiveLimit,
  });

  if (error) {
    return {
      allowed: false,
      status: cappedCheck.status,
      planId: cappedCheck.planId,
      reason: "Unable to verify monthly feature quota right now.",
    };
  }

  const res = (typeof data === "string" ? JSON.parse(data) : data) as { allowed?: boolean; current?: number; limit?: number };
  if (!res?.allowed) {
    return {
      allowed: false,
      status: cappedCheck.status,
      planId: cappedCheck.planId,
      current: res?.current ?? effectiveLimit,
      limit: effectiveLimit,
      reason:
        cappedCheck.status === "trialing"
          ? `7-day trial preview limit reached (${res?.current ?? effectiveLimit}/${effectiveLimit}). Activate your plan in Billing for full usage.`
          : `Monthly limit reached (${res?.current ?? effectiveLimit}/${effectiveLimit}) on Voice Starter. Upgrade to Pro Growth Suite for unlimited priority usage.`,
    };
  }

  return {
    allowed: true,
    status: cappedCheck.status,
    planId: cappedCheck.planId,
    current: res?.current,
    limit: effectiveLimit,
  };
}

export function buildTrialBanner(params: {
  status?: string | null;
  trialEndsAt?: string | null;
  currentPeriodEnd?: string | null;
  graceEndsAt?: string | null;
  cancelAtPeriodEnd?: boolean;
  planId: string;
  planLabel: string;
}): { level: "trial" | "expired" | "past_due" | "cancelling"; title: string; detail: string; href: string } | null {
  if (params.status === "past_due") {
    const graceMs = params.graceEndsAt ? new Date(params.graceEndsAt).getTime() : 0;
    const daysLeft = graceMs > Date.now() ? Math.max(1, Math.ceil((graceMs - Date.now()) / 86_400_000)) : 0;
    return {
      level: "past_due",
      title: `Renewal Payment Failed (${params.planLabel})`,
      detail:
        daysLeft > 0
          ? `Grace window active for ${daysLeft} more day${daysLeft === 1 ? "" : "s"}. Complete payment or update your AutoPay mandate in Billing to prevent service pause.`
          : "Grace window is ending. Complete payment immediately in Billing to keep Voice AI, WhatsApp & bookings running.",
      href: `/app/billing?plan=${encodeURIComponent(params.planId)}`,
    };
  }
  if (params.cancelAtPeriodEnd && (params.status === "trialing" || params.status === "active")) {
    const endIso = params.status === "trialing" ? params.trialEndsAt : params.currentPeriodEnd;
    const endLabel = endIso
      ? new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" }).format(new Date(endIso))
      : "cycle end";
    return {
      level: "cancelling",
      title: `Auto-Debit Cancelled · Access Open Until ${endLabel} (${params.planLabel})`,
      detail: "₹0 future auto-debits will be charged. You can re-activate or switch plans anytime in Billing.",
      href: `/app/billing?plan=${encodeURIComponent(params.planId)}`,
    };
  }
  if (params.status === "trialing" && params.trialEndsAt) {
    const msLeft = new Date(params.trialEndsAt).getTime() - Date.now();
    const daysLeft = Math.max(0, Math.ceil(msLeft / 86_400_000));
    if (msLeft <= 0) {
      return {
        level: "expired",
        title: `7-Day Free Trial Ended (${params.planLabel})`,
        detail: "Choose a plan in Billing to keep patient bookings, WhatsApp reminders & Voice AI running.",
        href: `/app/billing?plan=${encodeURIComponent(params.planId)}`,
      };
    }
    return {
      level: "trial",
      title: `7-Day Free Trial Active · ${daysLeft} day${daysLeft === 1 ? "" : "s"} left (${params.planLabel})`,
      detail: "Trial safeguards active: up to 100 WhatsApp chats, 15 Voice AI test mins, 20 Scribe/OCR runs & 2 branches.",
      href: `/app/billing?plan=${encodeURIComponent(params.planId)}`,
    };
  }
  if (params.status === "expired" || params.status === "suspended" || params.status === "cancelled") {
    return {
      level: "expired",
      title: `Subscription ${params.status === "suspended" ? "Suspended" : params.status === "cancelled" ? "Cancelled" : "Expired"} (${params.planLabel})`,
      detail: "Renew or select a monthly plan in Billing to restore full automations.",
      href: `/app/billing?plan=${encodeURIComponent(params.planId)}`,
    };
  }
  return null;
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
    .select("plan_id, status, trial_ends_at, grace_ends_at, max_workspaces, max_seats, conversations_quota")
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
  if (ent.status === "trialing" && ent.trial_ends_at && new Date(ent.trial_ends_at).getTime() < Date.now()) {
    return {
      allowed: false,
      current: 0,
      limit: 0,
      planId: planKey,
      reason: "Your 7-day free trial expired. Activate a subscription plan in Billing to continue.",
    };
  }
  if (ent.status === "past_due" && ent.grace_ends_at && new Date(ent.grace_ends_at).getTime() < Date.now()) {
    return {
      allowed: false,
      current: 0,
      limit: 0,
      planId: planKey,
      reason: "Grace period ended for overdue invoice. Please renew in Billing to restore access.",
    };
  }

  if (quotaType === "seats") {
    const limit = ent.max_seats ?? (planKey === "free" ? 2 : 9999);
    const { data: staffRows } = await admin
      .from("agents")
      .select("id, extra")
      .eq("organization_id", organizationId)
      .eq("ai", false);
    const current = (staffRows ?? []).filter((row) => {
      const status = String((row.extra as Record<string, unknown> | null)?.status ?? "active").toLowerCase();
      return status !== "disabled" && status !== "inactive" && status !== "revoked";
    }).length;
    if (current >= limit) {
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
    const baseLimit = ent.max_workspaces ?? planDef.maxLocations;
    const limit = ent.status === "trialing" ? Math.max(Math.min(2, planDef.maxLocations), baseLimit) : baseLimit;
    const { count } = await admin
      .from("business_locations")
      .select("*", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .eq("active", true);
    const current = count ?? 0;
    if (current >= limit) {
      return {
        allowed: false,
        current,
        limit,
        planId: planDef.id,
        reason:
          ent.status === "trialing"
            ? `7-day trial allows up to ${limit} clinic branches (${current}/${limit}). Activate your plan in Billing to add more.`
            : `Branch limit reached (${current}/${limit} locations on ${planDef.name}). Upgrade or add branches in Billing.`,
      };
    }
    return { allowed: true, current, limit, planId: planDef.id };
  }

  // Monthly WhatsApp conversation usage check (100/mo trial safety cap during trialing)
  const baseLimit = ent.conversations_quota ?? 500;
  const limit = ent.status === "trialing" ? Math.min(100, Math.max(50, baseLimit)) : baseLimit;
  if (limit <= 0 && planKey === "geo_standalone") {
    return {
      allowed: false,
      current: 0,
      limit: 0,
      planId: planDef.id,
      reason: `WhatsApp campaigns are not included in ${planDef.name}. Add Clinic Core or Pro Growth to enable WhatsApp.`,
    };
  }
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(Date.now() + istOffsetMs);
  const istYear = istNow.getUTCFullYear();
  const istMonth = String(istNow.getUTCMonth() + 1).padStart(2, "0");
  const monthStart = new Date(`${istYear}-${istMonth}-01T00:00:00+05:30`);
  const { count } = await admin
    .from("operational_usage_events")
    .select("*", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .gte("occurred_at", monthStart.toISOString());
  const current = count ?? 0;
  if (limit > 0 && current >= limit) {
    return {
      allowed: false,
      current,
      limit,
      planId: planDef.id,
      reason:
        ent.status === "trialing"
          ? `7-day trial WhatsApp limit reached (${current}/${limit}). Activate your plan in Billing to continue.`
          : `Monthly WhatsApp conversation quota reached (${current}/${limit} on ${planDef.name}). Upgrade your plan in Billing.`,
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
  metadata: { newPlanId?: SubscriptionPlanId; failureReason?: string; preserveUntilPeriodEnd?: boolean } = {}
) {
  const { createAdminClient } = await import("../supabase/admin");
  const admin = createAdminClient();

  const { data: ent } = await admin
    .from("entitlements")
    .select("status, plan_id, extra, trial_ends_at, current_period_end, mandate_subscription_id, mandate_status")
    .eq("organization_id", organizationId)
    .single();

  const extra = (ent?.extra || {}) as Record<string, unknown>;
  const dunningInfo = (extra.dunning || { retryCount: 0, gracePeriodEndsAt: null }) as {
    retryCount: number;
    gracePeriodEndsAt: string | null;
  };

  const now = new Date();

  if (event === "payment_succeeded") {
    // Reset dunning state & start fresh monthly voice quota cycle
    const nextPeriodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
    await admin
      .from("entitlements")
      .update({
        status: "active",
        trial_ends_at: null,
        current_period_end: nextPeriodEnd,
        grace_ends_at: new Date(now.getTime() + 33 * 24 * 60 * 60 * 1000).toISOString(),
        voice_minutes_used: 0,
        voice_cycle_started_at: now.toISOString(),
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
        grace_ends_at: gracePeriodEnd,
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
    const activeEndIso = ent?.status === "trialing" ? ent?.trial_ends_at : ent?.current_period_end;
    const stillWithinPaidOrTrialWindow =
      Boolean(metadata.preserveUntilPeriodEnd) &&
      (ent?.status === "trialing" || ent?.status === "active") &&
      Boolean(activeEndIso) &&
      new Date(String(activeEndIso)).getTime() > now.getTime();

    if (stillWithinPaidOrTrialWindow) {
      await admin
        .from("entitlements")
        .update({
          mandate_status: ent?.mandate_subscription_id ? "cancelled" : ent?.mandate_status,
          cancel_at_period_end: true,
          extra: {
            ...extra,
            cancelled_at: (extra as Record<string, unknown>).cancelled_at || now.toISOString(),
          },
        })
        .eq("organization_id", organizationId);

      return {
        success: true,
        status: ent?.status,
        cancel_at_period_end: true,
        access_until: activeEndIso,
      };
    }

    await admin
      .from("entitlements")
      .update({
        status: "cancelled",
        mandate_status: ent?.mandate_subscription_id ? "cancelled" : ent?.mandate_status,
        cancel_at_period_end: true,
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
