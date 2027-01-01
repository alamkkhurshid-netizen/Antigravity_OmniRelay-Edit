import { normalizePlanId, SAAS_PLANS } from "@/lib/billing/subscription";

/**
 * Maps every standard WhatsApp event_type to the SaaS feature requirement(s)
 * needed for it to be provisioned, displayed, and submitted to Meta.
 */
const TEMPLATE_FEATURE_REQUIREMENTS: Record<
  string,
  { anyOf: string[]; requiresWhatsapp?: boolean }
> = {
  // Core WhatsApp Booking & Utility Notifications
  confirmation: { anyOf: ["whatsapp_concierge", "whatsapp_reminders", "standard_templates"], requiresWhatsapp: true },
  confirmation_v2: { anyOf: ["whatsapp_concierge", "whatsapp_reminders", "standard_templates"], requiresWhatsapp: true },
  reminder_24h: { anyOf: ["whatsapp_reminders", "reminders_24h_2h", "standard_templates"], requiresWhatsapp: true },
  reminder_2h: { anyOf: ["whatsapp_reminders", "reminders_24h_2h", "standard_templates"], requiresWhatsapp: true },
  cancellation: { anyOf: ["whatsapp_concierge", "whatsapp_reminders", "standard_templates"], requiresWhatsapp: true },
  reschedule: { anyOf: ["whatsapp_concierge", "whatsapp_reminders", "standard_templates"], requiresWhatsapp: true },
  follow_up: { anyOf: ["whatsapp_reminders", "standard_templates"], requiresWhatsapp: true },
  emergency_notice: { anyOf: ["whatsapp_reminders", "standard_templates"], requiresWhatsapp: true },
  booking_otp: { anyOf: ["whatsapp_concierge", "standard_templates"], requiresWhatsapp: true },
  booking_resume: { anyOf: ["whatsapp_concierge", "whatsapp_reminders", "standard_templates"], requiresWhatsapp: true },
  payment_confirmation: { anyOf: ["whatsapp_concierge", "standard_templates"], requiresWhatsapp: true },
  payment_action: { anyOf: ["whatsapp_concierge", "standard_templates"], requiresWhatsapp: true },

  // Care Pass & Patient App
  care_pass_invite: { anyOf: ["care_pass", "patient_portal"], requiresWhatsapp: true },
  doctor_patient_message_alert: { anyOf: ["patient_inbox", "patient_portal"], requiresWhatsapp: true },

  // OPD Roster & Queue
  doctor_queue: { anyOf: ["doctor_roster", "multi_doctor_queue"], requiresWhatsapp: true },
  doctor_doc_id_welcome: { anyOf: ["doctor_roster", "network_ids"], requiresWhatsapp: true },
  doctor_daily_roster_summary: { anyOf: ["doctor_roster", "multi_doctor_queue"], requiresWhatsapp: true },
  opd_delay_notice: { anyOf: ["quick_actions", "live_queue"], requiresWhatsapp: true },
  queue_turn_alert: { anyOf: ["quick_actions", "live_queue"], requiresWhatsapp: true },

  // Care Adherence & Post-Visit
  care_reminder: { anyOf: ["whatsapp_reminders", "care_pass"], requiresWhatsapp: true },
  care_campaign: { anyOf: ["whatsapp_reminders", "patient_inbox"], requiresWhatsapp: true },
  express_followup_reminder: { anyOf: ["whatsapp_reminders", "care_pass"], requiresWhatsapp: true },
  day1_experience_check: { anyOf: ["whatsapp_reminders", "google_reviews_enabled"], requiresWhatsapp: true },
  review_request: { anyOf: ["google_reviews_enabled", "geo_ai_growth"], requiresWhatsapp: true },

  // Voice AI Hold / Payment Option Template
  payment_options_voice: { anyOf: ["voice_ai_agent", "ai_voice_enabled"], requiresWhatsapp: true },

  // Growth / Promotional Campaigns (Pro Growth Suite & above)
  marketing_campaign: { anyOf: ["campaigns_broadcast"], requiresWhatsapp: true },
};

export function resolvePlanFeatureSet(
  planId?: string | null,
  entitlementFeatures?: Record<string, unknown> | null,
): Set<string> {
  const normalized = normalizePlanId(planId);
  const features = new Set<string>(SAAS_PLANS[normalized]?.features ?? []);

  if (entitlementFeatures && typeof entitlementFeatures === "object") {
    for (const [k, v] of Object.entries(entitlementFeatures)) {
      if (v === true) {
        features.add(k);
      } else if (v === false) {
        features.delete(k);
      }
    }
  }
  return features;
}

export function isTemplateIncludedForFeatures(
  eventType: string,
  features: Set<string>,
  hasWhatsappChannel = false,
): boolean {
  const rule = TEMPLATE_FEATURE_REQUIREMENTS[eventType];
  if (!rule) return features.has("whatsapp_concierge") || hasWhatsappChannel;

  const hasWhatsappSuite =
    hasWhatsappChannel ||
    features.has("whatsapp_concierge") ||
    features.has("whatsapp_reminders") ||
    features.has("standard_templates");

  if (rule.requiresWhatsapp && !hasWhatsappSuite) {
    return false;
  }

  // If WA channel is connected manually even on a custom entitlement, still honor strict plan gates for voice & marketing
  if (hasWhatsappChannel && rule.anyOf.every((f) => features.has(f) === false)) {
    if (eventType === "marketing_campaign" || eventType === "payment_options_voice") {
      return false;
    }
    return true;
  }

  return rule.anyOf.some((f) => features.has(f));
}

export function filterSpecsForPlan<T extends { event_type: string }>(
  specs: ReadonlyArray<T>,
  params: {
    planId?: string | null;
    entitlementFeatures?: Record<string, unknown> | null;
    hasWhatsappChannel?: boolean;
  },
): T[] {
  const features = resolvePlanFeatureSet(params.planId, params.entitlementFeatures);
  return specs.filter((spec) =>
    isTemplateIncludedForFeatures(spec.event_type, features, Boolean(params.hasWhatsappChannel)),
  );
}
