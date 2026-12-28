import type { SupabaseClient } from "@supabase/supabase-js";
import * as log from "../_shared/logger.ts";

const API_VERSION = "v24.0";

export interface StandardTemplateSpec {
  event_type: string;
  provider_template_name: string;
  language_code: string;
  category: "UTILITY" | "MARKETING";
  variable_map: Record<string, string>;
  body_text: string;
  sample_values: string[];
  buttons?: Array<{ type: "QUICK_REPLY"; text: string }>;
}

export const STANDARD_WHATSAPP_TEMPLATES: StandardTemplateSpec[] = [
  {
    event_type: "confirmation",
    provider_template_name: "omnirelay_booking_confirmation",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "clinic_name",
      "4": "service_name",
      "5": "appointment_date",
      "6": "appointment_time",
      "7": "chamber_name",
      "8": "consultation_fee",
      "9": "booking_reference",
    },
    body_text:
      "Hello {{1}}, your appointment with Dr {{2}} is confirmed.\nClinic: {{3}}\nService: {{4}}\nDate: {{5}}\nTime: {{6}}\nChamber: {{7}}\nConsultation Fee: {{8}} (Payable at clinic)\nBooking reference: {{9}}\nThanks for Your booking with us",
    sample_values: [
      "Rahul Sharma",
      "Ananya Sen",
      "Synthycon Clinic",
      "General Consultation",
      "18 August 2026",
      "5:30 PM",
      "Chamber 1",
      "900",
      "OR-28491",
    ],
  },
  {
    event_type: "reminder_24h",
    provider_template_name: "omnirelay_appointment_reminder",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "chamber_name",
      "6": "booking_reference",
    },
    body_text:
      "Hello {{1}}, this is a reminder for your appointment with Dr {{2}}.\nDate: {{3}}\nTime: {{4}}\nChamber: {{5}}\nBooking reference: {{6}}\nPlease arrive 15 minutes early.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "18 August 2026", "5:30 PM", "Chamber 1", "OR-28491"],
  },
  {
    event_type: "reminder_2h",
    provider_template_name: "omnirelay_appointment_reminder",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "chamber_name",
      "6": "booking_reference",
    },
    body_text:
      "Hello {{1}}, this is a reminder for your appointment with Dr {{2}}.\nDate: {{3}}\nTime: {{4}}\nChamber: {{5}}\nBooking reference: {{6}}\nPlease arrive 15 minutes early.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "18 August 2026", "5:30 PM", "Chamber 1", "OR-28491"],
  },
  {
    event_type: "cancellation",
    provider_template_name: "omnirelay_booking_cancelled",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "booking_reference",
    },
    body_text:
      "Hello {{1}}, your appointment with Dr {{2}} scheduled for {{3}} at {{4}} has been cancelled.\nBooking reference: {{5}}\nYou can start a new booking whenever required.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "18 August 2026", "5:30 PM", "OR-28491"],
  },
  {
    event_type: "reschedule",
    provider_template_name: "omnirelay_booking_rescheduled",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "chamber_name",
      "6": "booking_reference",
    },
    body_text:
      "Hello {{1}}, your appointment with Dr {{2}} has been rescheduled.\nNew date: {{3}}\nNew time: {{4}}\nChamber: {{5}}\nBooking reference: {{6}}\nPlease reach before 15min before.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "19 August 2026", "6:00 PM", "Chamber 1", "OR-28491"],
  },
  {
    event_type: "follow_up",
    provider_template_name: "omnirelay_follow_up",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "visit_date",
      "4": "follow_up_due",
    },
    body_text:
      "Hello {{1}}, Dr {{2}} has scheduled a follow-up for your recent visit on {{3}}.\nFollow-up due: {{4}}\nPlease reply to contact the clinic or arrange an appointment.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "18 August 2026", "25 August 2026"],
  },
  {
    event_type: "doctor_queue",
    provider_template_name: "omnirelay_doctor_queue",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "doctor_name",
      "2": "clinic_name",
      "3": "shift_and_chamber",
      "4": "booking_count",
    },
    body_text:
      "Hello Dr. {{1}},\n\nYour upcoming schedule at {{2}}:\n\nShift: {{3}}\nTotal appointments: {{4}}\n\nPlease contact the clinic if any schedule adjustment is required.",
    sample_values: ["Aarav Sengupta", "Synthycon Clinic", "5th Aug 2 PM", "6"],
  },
  {
    event_type: "care_reminder",
    provider_template_name: "omnirelay_medication_reminder",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "schedule",
    },
    body_text:
      "Hello {{1}}, this is your scheduled medication reminder from {{2}}.\nSchedule: {{3}}\nFollow the instructions provided in your doctor-issued prescription. Do not change or stop medication without consulting your doctor.",
    sample_values: ["Rahul Sharma", "Synthycon Clinic", "Evening dose after food"],
  },
  {
    event_type: "emergency_notice",
    provider_template_name: "omnirelay_emergency_notice",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "closure_details",
      "4": "closure_date",
    },
    body_text:
      "Hello {{1}}, this is an important service update from {{2}} regarding your scheduled care: {{3}} will remain closed on {{4}}. Our team will contact you to reschedule. Please reply if you need assistance.",
    sample_values: ["Rahul Sharma", "Synthycon Clinic", "Chamber 1", "31 July"],
  },
  {
    event_type: "booking_resume",
    provider_template_name: "omnirelay_booking_resume",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
    },
    body_text:
      "Hello {{1}}, your appointment booking with {{2}} was not completed. Your previous selection has not been confirmed. Reply below if you would like to continue or contact the clinic.",
    sample_values: ["Rahul Sharma", "Synthycon Clinic"],
  },
  {
    event_type: "payment_confirmation",
    provider_template_name: "omnirelay_payment_confirmation",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "amount",
      "3": "doctor_name",
      "4": "payment_status",
      "5": "appointment_date_time",
      "6": "booking_reference",
      "7": "payment_reference",
    },
    body_text:
      "Hello {{1}}, we received your payment of ₹{{2}} for your appointment with Dr {{3}}.\nPayment status: {{4}}\nAppointment: {{5}}\nBooking reference: {{6}}\nPayment reference: {{7}}\nThanks",
    sample_values: ["Rahul", "300", "Ananya Sen", "Deposit received", "18 August 2026 at 5:30 PM", "OR-28491", "pay_QX2841"],
  },
  {
    event_type: "payment_action",
    provider_template_name: "omnirelay_payment_action",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "payment_type",
      "4": "amount",
      "5": "due_date_time",
      "6": "booking_reference",
    },
    body_text:
      "Hello {{1}}, your selected appointment slot with Dr {{2}} is awaiting {{3}} payment.\nAmount: ₹{{4}}\nComplete payment securely before {{5}} to confirm the booking.\nBooking reference: {{6}}\n\nThanks for the Payment",
    sample_values: ["Rahul", "Ananya Sen", "Deposit", "300", "8 Aug, 4:30 PM", "OR-28491"],
  },
  {
    event_type: "payment_options_voice",
    provider_template_name: "omnirelay_payment_options",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "clinic_name",
      "4": "appointment_date_time",
      "5": "fee_summary",
      "6": "hold_expiry_note",
    },
    body_text:
      "Hello {{1}}, Maya has reserved your slot with Dr {{2}} at {{3}} for {{4}}.\nFee: {{5}}\n{{6}}\nChoose your payment preference below to receive your booking confirmation & Care Pass link.",
    sample_values: [
      "Rahul Sharma",
      "Ananya Sen",
      "Synthycon Clinic",
      "18 August 2026 at 5:30 PM",
      "₹500",
      "Held for 15 minutes (auto-confirms as Pay at Clinic if enabled).",
    ],
    buttons: [
      { type: "QUICK_REPLY", text: "Pay Online" },
      { type: "QUICK_REPLY", text: "Pay at Clinic" },
    ],
  },
  {
    event_type: "day1_experience_check",
    provider_template_name: "omnirelay_day1_experience_check",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "clinic_name",
    },
    body_text:
      "Hello {{1}}, we hope you are recovering well after consulting Dr {{2}} at {{3}} yesterday. How was your overall visit experience? Tap an option below to let us know.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "Synthycon Clinic"],
    buttons: [
      { type: "QUICK_REPLY", text: "Great" },
      { type: "QUICK_REPLY", text: "Okay" },
      { type: "QUICK_REPLY", text: "Needs Improvement" },
    ],
  },
  {
    event_type: "marketing_campaign",
    provider_template_name: "omnirelay_patient_news",
    language_code: "en",
    category: "MARKETING",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "campaign_message",
    },
    body_text:
      "Hello {{1}}, here is an important patient wellness and clinic update from {{2}}:\n{{3}}\n\nReply to this message to book a slot or reply STOP anytime to unsubscribe from future wellness updates.",
    sample_values: ["Rahul Sharma", "Synthycon Clinic", "Free Eye & Vision Screening Camp this Sunday from 10 AM to 2 PM."],
  },
  {
    event_type: "care_campaign",
    provider_template_name: "omnirelay_care_update",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "care_update_details",
    },
    body_text:
      "Hello {{1}}, this is a health update from {{2}}:\n{{3}}\n\nPlease reply if you need assistance.",
    sample_values: ["Rahul Sharma", "Synthycon Clinic", "Regular follow-up checkup reminder."],
  },
  {
    event_type: "booking_otp",
    provider_template_name: "omnirelay_booking_otp",
    language_code: "en",
    category: "AUTHENTICATION",
    variable_map: {
      "1": "otp_code",
    },
    body_text: "{{1}} is your verification code.",
    sample_values: ["482910"],
  },
  {
    event_type: "care_pass_invite",
    provider_template_name: "synthycon_care_pass_invite",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "care_pass_url",
    },
    body_text:
      "Hi {{1}}, thank you for booking with {{2}}. Your permanent Synthycon Care Pass is ready — view booking details, chamber info & unlock Digital Rx after your visit: {{3}} — Open anytime, no password needed.",
    sample_values: ["Somnath Das", "Synthycon Clinic", "https://synthycon.com/patient?token=sample"],
  },
  {
    event_type: "confirmation_v2",
    provider_template_name: "omnirelay_booking_confirmation_v2",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "clinic_name",
      "4": "service_name",
      "5": "appointment_date",
      "6": "appointment_time",
      "7": "chamber_name",
      "8": "payment_status_line",
      "9": "booking_reference",
      "10": "care_pass_url",
    },
    body_text:
      "Hello {{1}}, your appointment with Dr {{2}} is confirmed.\nClinic: {{3}}\nService: {{4}}\nDate: {{5}}\nTime: {{6}}\nChamber: {{7}}\nPayment: {{8}}\nBooking reference: {{9}}\nCare Pass & Booking Details: {{10}} — Powered by Synthycon.",
    sample_values: [
      "Rahul Sharma",
      "Ananya Sen",
      "Synthycon Clinic",
      "General Consultation",
      "18 August 2026",
      "5:30 PM",
      "Chamber 1",
      "₹900 — Confirmed via Pay at Clinic (Payable at clinic desk)",
      "OR-28491",
      "https://synthycon.com/patient?token=sample",
    ],
  },
  {
    event_type: "express_followup_reminder",
    provider_template_name: "omnirelay_express_followup_reminder",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "followup_reason",
      "4": "doctor_name",
      "5": "due_date",
    },
    body_text:
      "Hello {{1}}, this is a reminder from {{2}} for your {{3}} with Dr {{4}} due on {{5}}.\nTap below to complete your express appointment in 10 seconds, or reply to confirm.",
    sample_values: ["Mr Rahul Sharma", "Synthycon Clinic", "DTP Booster (2nd dose) / 1-month follow-up", "Ishita Sen", "Monday, 07 December"],
  },
  {
    event_type: "doctor_doc_id_welcome",
    provider_template_name: "doctor_doc_id_welcome",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "doctor_name",
      "2": "clinic_name",
      "3": "cln_code",
      "4": "doc_code",
      "5": "claim_url",
    },
    body_text:
      "Hello Dr. {{1}}, {{2}} ({{3}}) has added your OPD schedule on Synthycon. Your portable Doctor ID is {{4}}. Claim & sync all your clinics here: {{5}}. Thank you.",
    sample_values: ["Aarav Sengupta", "Synthycon Clinic", "CLN-8821", "DOC-1082", "https://care.synthycon.com/onboarding"],
  },
  {
    event_type: "doctor_daily_roster_summary",
    provider_template_name: "doctor_daily_roster_summary",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "doctor_name",
      "2": "date",
      "3": "clinic_name",
      "4": "total_bookings",
      "5": "confirmed_count",
      "6": "doc_code",
      "7": "action_url",
    },
    body_text:
      "Hello Dr. {{1}}, your OPD summary for {{2}} at {{3}}: {{4}} patient(s) scheduled ({{5}} confirmed). Your Synthycon Doctor ID: {{6}}. View your schedule at {{7}} or contact the clinic desk for updates.",
    sample_values: ["Aarav Sengupta", "08 Dec 2026", "Synthycon Clinic", "10", "9", "DOC-1042", "https://care.synthycon.com/login"],
  },
  {
    event_type: "doctor_patient_message_alert",
    provider_template_name: "doctor_patient_message_alert",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "message_body",
    },
    body_text:
      'Urgent Care App message from {{1}} at {{2}}: "{{3}}". Swipe-Reply to this message to answer directly into their Care App (your personal number remains private).',
    sample_values: ["Rahul Sharma", "Synthycon Clinic", "Mild fever since morning, should I continue evening dose?"],
  },
  {
    event_type: "opd_delay_notice",
    provider_template_name: "omnirelay_opd_delay_notice",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "clinic_name",
      "4": "delay_duration",
      "5": "reason",
      "6": "revised_time",
    },
    body_text:
      "Hello {{1}}, your appointment today with Dr. {{2}} at {{3}} has been delayed by {{4}} due to {{5}}. Your revised expected consultation time is {{6}}. Please reply if you need to reschedule.",
    sample_values: ["Rahul Sharma", "Aarav Sengupta", "Synthycon Clinic", "45 minutes", "an urgent procedure", "6:15 PM"],
  },
  {
    event_type: "queue_turn_alert",
    provider_template_name: "omnirelay_queue_turn_alert",
    language_code: "en",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "doctor_name",
      "4": "now_serving_token",
      "5": "patient_token",
      "6": "estimated_wait",
    },
    body_text:
      "Hello {{1}}, live queue update from {{2}} for Dr. {{3}}: currently serving Token #{{4}}. Your Token #{{5}} is expected in about {{6}}. Please be ready near the waiting area.",
    sample_values: ["Rahul Sharma", "Synthycon Clinic", "Aarav Sengupta", "8", "11", "15 minutes"],
  },
];

function mapMetaStatus(metaStatus?: string | null): "draft" | "submitted" | "approved" | "rejected" | "paused" {
  const s = String(metaStatus || "").trim().toUpperCase();
  if (s === "APPROVED") return "approved";
  if (s === "REJECTED" || s === "DISABLED" || s === "LIMIT_EXCEEDED") return "rejected";
  if (s === "PAUSED") return "paused";
  if (!s) return "submitted";
  return "submitted";
}

export async function seedDefaultBookingConcierge(
  client: SupabaseClient,
  organizationId: string,
): Promise<void> {
  const { data: org } = await client
    .from("organizations")
    .select("name")
    .eq("id", organizationId)
    .maybeSingle();

  await client.from("whatsapp_booking_settings").upsert(
    {
      organization_id: organizationId,
      enabled: true,
      confirmation_mode: "instant",
      allow_secure_history: true,
      welcome_message:
        "Welcome. I can help you book an appointment, view an existing booking, or speak with our team.",
      session_timeout_minutes: 30,
      waitlist_offer_minutes: 30,
      patient_portal_base_url: "https://care.synthycon.com",
      updated_at: new Date().toISOString(),
    },
    { onConflict: "organization_id" },
  );

  const { data: existingPage } = await client
    .from("booking_pages")
    .select("slug")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (!existingPage) {
    const rawSlug =
      String(org?.name || "clinic")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "clinic";
    await client.from("booking_pages").insert({
      organization_id: organizationId,
      slug: `${rawSlug}-${organizationId.slice(0, 6)}`,
      headline: org?.name || "Clinic Appointments",
      description: "Official Online & WhatsApp Booking Page",
      accent_color: "#2E37A4",
      active: true,
    });
  }
}

export async function syncStandardTemplatesForWaba(
  client: SupabaseClient,
  params: {
    organization_id: string;
    organization_address: string;
    waba_id?: string | null;
    access_token?: string | null;
  },
): Promise<{ submitted: number; existing: number; failed: number }> {
  let wabaId = String(params.waba_id || "").trim();
  let accessToken = String(params.access_token || "").trim();

  if (!wabaId) {
    const { data: addr } = await client
      .from("organizations_addresses")
      .select("extra")
      .eq("organization_id", params.organization_id)
      .eq("address", params.organization_address)
      .maybeSingle();
    const extra = (addr?.extra ?? {}) as Record<string, unknown>;
    wabaId = typeof extra.waba_id === "string" ? extra.waba_id.trim() : "";
    if (!accessToken && typeof extra.access_token === "string") {
      accessToken = extra.access_token.trim();
    }
  }

  if (!accessToken) {
    try {
      const { data: vaultToken } = await client.rpc("get_whatsapp_access_token", {
        p_organization_id: params.organization_id,
        p_phone_number_id: params.organization_address,
      });
      if (typeof vaultToken === "string" && vaultToken.trim()) {
        accessToken = vaultToken.trim();
      }
    } catch {
      // fallback below
    }
  }

  if (!accessToken) {
    accessToken =
      Deno.env.get("WHATSAPP_SYSTEM_TOKEN") ||
      Deno.env.get("META_SYSTEM_USER_ACCESS_TOKEN") ||
      "";
  }

  const { data: ent } = await client
    .from("entitlements")
    .select("plan_id, features, channels")
    .eq("organization_id", params.organization_id)
    .maybeSingle();

  const planId = String(ent?.plan_id || "starter").trim().toLowerCase();
  const entFeatures = (ent?.features as Record<string, unknown> | null) ?? {};
  const hasFeature = (key: string, plansWithDefault: string[]) => {
    if (typeof entFeatures[key] === "boolean") return entFeatures[key] === true;
    return plansWithDefault.includes(planId);
  };
  const voicePlans = ["payg", "voice_starter", "pro_growth", "hospital", "specialty_flagship", "network_chain"];
  const growthPlans = ["pro_growth", "hospital", "specialty_flagship", "network_chain"];
  const waPlans = ["starter", ...voicePlans];
  const hasWhatsappSuite =
    waPlans.includes(planId) ||
    (Array.isArray(ent?.channels) && ent.channels.includes("whatsapp")) ||
    entFeatures.whatsapp_concierge === true;

  const scopedTemplates = !hasWhatsappSuite
    ? []
    : STANDARD_WHATSAPP_TEMPLATES.filter((spec) => {
        if (spec.event_type === "marketing_campaign") {
          return hasFeature("campaigns_broadcast", growthPlans);
        }
        if (spec.event_type === "payment_options_voice") {
          return hasFeature("voice_ai_agent", voicePlans) || hasFeature("ai_voice_enabled", voicePlans);
        }
        return true;
      });

  if (scopedTemplates.length === 0) {
    return { submitted: 0, existing: 0, failed: 0 };
  }

  const metaStatusByKey = new Map<string, "draft" | "submitted" | "approved" | "rejected" | "paused">();
  let submitted = 0;
  let existing = 0;
  let failed = 0;

  if (wabaId && accessToken) {
    try {
      const listRes = await fetch(
        `https://graph.facebook.com/${API_VERSION}/${encodeURIComponent(wabaId)}/message_templates?fields=name,language,status&limit=250`,
        { headers: { Authorization: `Bearer ${accessToken}` } },
      );
      if (listRes.ok) {
        const json = (await listRes.json().catch(() => ({}))) as {
          data?: Array<{ name?: string; language?: string; status?: string }>;
        };
        for (const item of json.data ?? []) {
          if (item.name && item.language) {
            metaStatusByKey.set(`${item.name}::${item.language}`, mapMetaStatus(item.status));
            existing++;
          }
        }
      }
    } catch (err) {
      log.warn("Template list during auto-sync failed", { error: String(err) });
    }

    const submittedKeys = new Set<string>();
    for (const spec of scopedTemplates) {
      const key = `${spec.provider_template_name}::${spec.language_code}`;
      if (metaStatusByKey.has(key) || submittedKeys.has(key)) continue;
      submittedKeys.add(key);

      try {
        const postRes = await fetch(
          `https://graph.facebook.com/${API_VERSION}/${encodeURIComponent(wabaId)}/message_templates`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify(
              spec.category === "AUTHENTICATION"
                ? {
                    name: spec.provider_template_name,
                    language: spec.language_code,
                    category: "AUTHENTICATION",
                    components: [
                      { type: "BODY", add_security_recommendation: true },
                      { type: "FOOTER", code_expiration_minutes: 10 },
                      {
                        type: "BUTTONS",
                        buttons: [{ type: "OTP", otp_type: "COPY_CODE", text: "Copy code" }],
                      },
                    ],
                  }
                : {
                    name: spec.provider_template_name,
                    language: spec.language_code,
                    category: spec.category,
                    components: [
                      {
                        type: "BODY",
                        text: spec.body_text,
                        example: { body_text: [spec.sample_values] },
                      },
                      ...(spec.buttons?.length
                        ? [
                            {
                              type: "BUTTONS",
                              buttons: spec.buttons.map((b) => ({ type: b.type, text: b.text })),
                            },
                          ]
                        : []),
                    ],
                  },
            ),
          },
        );
        const postData = (await postRes.json().catch(() => ({}))) as {
          status?: string;
          error?: { message?: string; code?: number };
        };
        if (postRes.ok) {
          submitted++;
          metaStatusByKey.set(key, mapMetaStatus(postData.status || "PENDING"));
        } else if (postData.error?.code === 2388024 || /already exists/i.test(postData.error?.message || "")) {
          metaStatusByKey.set(key, "submitted");
        } else {
          failed++;
        }
      } catch {
        failed++;
      }
    }
  }

  const rows = scopedTemplates.map((spec) => ({
      organization_id: params.organization_id,
      channel: "whatsapp",
      event_type: spec.event_type,
      provider_template_name: spec.provider_template_name,
      language_code: spec.language_code,
      status: metaStatusByKey.get(`${spec.provider_template_name}::${spec.language_code}`) ?? "draft",
      variable_map: spec.variable_map,
    }));

  const { error } = await client
    .from("channel_message_templates")
    .upsert(rows, { onConflict: "organization_id,channel,event_type,language_code" });

  if (error && error.message?.includes("channel_message_templates_event_type_check")) {
    const safeEventTypes = new Set([
      "confirmation",
      "confirmation_v2",
      "reminder_24h",
      "reminder_2h",
      "follow_up",
      "cancellation",
      "reschedule",
      "care_campaign",
      "marketing_campaign",
      "emergency_notice",
      "booking_otp",
      "booking_resume",
      "doctor_queue",
      "care_reminder",
      "payment_action",
      "payment_options_voice",
      "day1_experience_check",
      "payment_confirmation",
      "care_pass_invite",
      "express_followup_reminder",
      "doctor_doc_id_welcome",
      "doctor_daily_roster_summary",
      "doctor_patient_message_alert",
      "opd_delay_notice",
      "queue_turn_alert",
    ]);
    await client
      .from("channel_message_templates")
      .upsert(
        rows.filter((r) => safeEventTypes.has(r.event_type)),
        { onConflict: "organization_id,channel,event_type,language_code" },
      );
  }

  return { submitted, existing, failed };
}
