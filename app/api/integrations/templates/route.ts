import { NextResponse } from "next/server";
import { getWorkspace } from "@/lib/workspace";
import { createAdminClient } from "@/lib/supabase/admin";
import { syncClinicStandardTemplates } from "@/lib/whatsapp/meta-template-sync";
import { filterSpecsForPlan } from "@/lib/whatsapp/plan-templates";
import { provisionWhatsAppBookingFlowForOrg } from "@/lib/whatsapp/flows";

export const STANDARD_TEMPLATES = [
  {
    event_type: "confirmation",
    provider_template_name: "omnirelay_booking_confirmation",
    language_code: "en",
    group_key: "confirmation",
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
      "9": "booking_reference"
    },
    body_text: "Hello {{1}}, your appointment with Dr {{2}} is confirmed.\nClinic: {{3}}\nService: {{4}}\nDate: {{5}}\nTime: {{6}}\nChamber: {{7}}\nConsultation Fee: {{8}} (Payable at clinic)\nBooking reference: {{9}}\nThanks for Your booking with us",
    sample_values: ["Rahul Sharma", "Ananya Sen", "Neoclinic", "General Consultation", "18 August 2026", "5:30 PM", "Chamber 1", "900", "OR-28491"]
  },
  {
    event_type: "reminder_24h",
    provider_template_name: "omnirelay_appointment_reminder",
    language_code: "en",
    group_key: "appointment-reminder",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "chamber_name",
      "6": "booking_reference"
    },
    body_text: "Hello {{1}}, this is a reminder for your appointment with Dr {{2}}.\nDate: {{3}}\nTime: {{4}}\nChamber: {{5}}\nBooking reference: {{6}}\nPlease arrive 15 minutes early.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "18 August 2026", "5:30 PM", "Chamber 1", "OR-28491"]
  },
  {
    event_type: "reminder_2h",
    provider_template_name: "omnirelay_appointment_reminder",
    language_code: "en",
    group_key: "appointment-reminder",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "chamber_name",
      "6": "booking_reference"
    },
    body_text: "Hello {{1}}, this is a reminder for your appointment with Dr {{2}}.\nDate: {{3}}\nTime: {{4}}\nChamber: {{5}}\nBooking reference: {{6}}\nPlease arrive 15 minutes early.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "18 August 2026", "5:30 PM", "Chamber 1", "OR-28491"]
  },
  {
    event_type: "cancellation",
    provider_template_name: "omnirelay_booking_cancelled",
    language_code: "en",
    group_key: "cancellation",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "booking_reference"
    },
    body_text: "Hello {{1}}, your appointment with Dr {{2}} scheduled for {{3}} at {{4}} has been cancelled.\nBooking reference: {{5}}\nYou can start a new booking whenever required.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "18 August 2026", "5:30 PM", "OR-28491"]
  },
  {
    event_type: "reschedule",
    provider_template_name: "omnirelay_booking_rescheduled",
    language_code: "en",
    group_key: "reschedule",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "appointment_date",
      "4": "appointment_time",
      "5": "chamber_name",
      "6": "booking_reference"
    },
    body_text: "Hello {{1}}, your appointment with Dr {{2}} has been rescheduled.\nNew date: {{3}}\nNew time: {{4}}\nChamber: {{5}}\nBooking reference: {{6}}\nPlease reach before 15min before.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "19 August 2026", "6:00 PM", "Chamber 1", "OR-28491"]
  },
  {
    event_type: "follow_up",
    provider_template_name: "omnirelay_follow_up",
    language_code: "en",
    group_key: "follow-up",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "visit_date",
      "4": "follow_up_due"
    },
    body_text: "Hello {{1}}, Dr {{2}} has scheduled a follow-up for your recent visit on {{3}}.\nFollow-up due: {{4}}\nPlease reply to contact the clinic or arrange an appointment.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "18 August 2026", "25 August 2026"]
  },
  {
    event_type: "doctor_queue",
    provider_template_name: "omnirelay_doctor_queue",
    language_code: "en",
    group_key: "doctor-queue",
    category: "UTILITY",
    variable_map: {
      "1": "doctor_name",
      "2": "clinic_name",
      "3": "shift_and_chamber",
      "4": "booking_count"
    },
    body_text: "Hello Dr. {{1}},\n\nYour upcoming schedule at {{2}}:\n\nShift: {{3}}\nTotal appointments: {{4}}\n\nPlease contact the clinic if any schedule adjustment is required.",
    sample_values: ["Khurshid Alam", "Neoclinic", "5th Aug 2 PM", "6"]
  },
  {
    event_type: "care_reminder",
    provider_template_name: "omnirelay_medication_reminder",
    language_code: "en",
    group_key: "care-reminder",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "schedule"
    },
    body_text: "Hello {{1}}, this is your scheduled medication reminder from {{2}}.\nSchedule: {{3}}\nFollow the instructions provided in your doctor-issued prescription. Do not change or stop medication without consulting your doctor.",
    sample_values: ["Rahul Sharma", "Neoclinic", "Evening dose after food"]
  },
  {
    event_type: "emergency_notice",
    provider_template_name: "omnirelay_emergency_notice",
    language_code: "en",
    group_key: "emergency-notice",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "closure_details",
      "4": "closure_date"
    },
    body_text: "Hello {{1}}, this is an important service update from {{2}} regarding your scheduled care: {{3}} will remain closed on {{4}}. Our team will contact you to reschedule. Please reply if you need assistance.",
    sample_values: ["Rahul Sharma", "Neoclinic", "Chamber 1", "31 July"]
  },
  {
    event_type: "booking_resume",
    provider_template_name: "omnirelay_booking_resume",
    language_code: "en",
    group_key: "booking-resume",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name"
    },
    body_text: "Hello {{1}}, your appointment booking with {{2}} was not completed. Your previous selection has not been confirmed. Reply below if you would like to continue or contact the clinic.",
    sample_values: ["Rahul Sharma", "Neoclinic"]
  },
  {
    event_type: "payment_confirmation",
    provider_template_name: "omnirelay_payment_confirmation",
    language_code: "en",
    group_key: "payment",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "amount",
      "3": "doctor_name",
      "4": "payment_status",
      "5": "appointment_date_time",
      "6": "booking_reference",
      "7": "payment_reference"
    },
    body_text: "Hello {{1}}, we received your payment of ₹{{2}} for your appointment with Dr {{3}}.\nPayment status: {{4}}\nAppointment: {{5}}\nBooking reference: {{6}}\nPayment reference: {{7}}\nThanks",
    sample_values: ["Rahul", "300", "Ananya Sen", "Deposit received", "18 August 2026 at 5:30 PM", "OR-28491", "pay_QX2841"]
  },
  {
    event_type: "payment_action",
    provider_template_name: "omnirelay_payment_action",
    language_code: "en",
    group_key: "payment",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "payment_type",
      "4": "amount",
      "5": "due_date_time",
      "6": "booking_reference"
    },
    body_text: "Hello {{1}}, your selected appointment slot with Dr {{2}} is awaiting {{3}} payment.\nAmount: ₹{{4}}\nComplete payment securely before {{5}} to confirm the booking.\nBooking reference: {{6}}\n\nThanks for the Payment",
    sample_values: ["Rahul", "Ananya Sen", "Deposit", "300", "8 Aug, 4:30 PM", "OR-28491"]
  },
  {
    event_type: "payment_options_voice",
    provider_template_name: "omnirelay_payment_options",
    language_code: "en",
    group_key: "payment",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "clinic_name",
      "4": "appointment_date_time",
      "5": "fee_summary",
      "6": "hold_expiry_note"
    },
    body_text: "Hello {{1}}, Maya has reserved your slot with Dr {{2}} at {{3}} for {{4}}.\nFee: {{5}}\n{{6}}\nChoose your payment preference below to receive your booking confirmation & Care Pass link.",
    sample_values: [
      "Rahul Sharma",
      "Ananya Sen",
      "Synthycon Clinic",
      "18 August 2026 at 5:30 PM",
      "₹500",
      "Held for 15 minutes (auto-confirms as Pay at Clinic if enabled)."
    ],
    buttons: [
      { type: "QUICK_REPLY", text: "Pay Online" },
      { type: "QUICK_REPLY", text: "Pay at Clinic" }
    ]
  },
  {
    event_type: "day1_experience_check",
    provider_template_name: "omnirelay_day1_experience_check",
    language_code: "en",
    group_key: "follow-up",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "clinic_name"
    },
    body_text: "Hello {{1}}, we hope you are recovering well after consulting Dr {{2}} at {{3}} yesterday. How was your overall visit experience? Tap an option below to let us know.",
    sample_values: ["Rahul Sharma", "Ananya Sen", "Synthycon Clinic"],
    buttons: [
      { type: "QUICK_REPLY", text: "Great" },
      { type: "QUICK_REPLY", text: "Okay" },
      { type: "QUICK_REPLY", text: "Needs Improvement" }
    ]
  },
  {
    event_type: "marketing_campaign",
    provider_template_name: "omnirelay_patient_news",
    language_code: "en",
    group_key: "marketing-campaign",
    category: "MARKETING",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "campaign_message"
    },
    body_text: "Hello {{1}}, here is an important patient wellness and clinic update from {{2}}:\n{{3}}\n\nReply to this message to book a slot or reply STOP anytime to unsubscribe from future wellness updates.",
    sample_values: ["Rahul Sharma", "Neoclinic", "Free Eye & Vision Screening Camp this Sunday from 10 AM to 2 PM. Consult our expert ophthalmologists."]
  },
  {
    event_type: "care_campaign",
    provider_template_name: "omnirelay_care_update",
    language_code: "en",
    group_key: "care-campaign",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "care_update_details"
    },
    body_text: "Hello {{1}}, this is a health update from {{2}}:\n{{3}}\n\nPlease reply if you need assistance.",
    sample_values: ["Rahul Sharma", "Neoclinic", "Regular blood sugar monitoring is recommended for diabetic care. Contact us to schedule your routine review."]
  },
  {
    event_type: "review_request",
    provider_template_name: "omnirelay_review_request",
    language_code: "en",
    group_key: "reviews-feedback",
    category: "MARKETING",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "review_link"
    },
    body_text: "Hi {{1}}, thank you for visiting {{2}}! Your 30-second feedback helps local patients and customers find us. Share your experience here: {{3}} Thank You",
    sample_values: ["Priya", "Neoclinic", "https://synthycon.com/r/DEMO123"]
  },
  {
    event_type: "booking_otp",
    provider_template_name: "omnirelay_booking_otp",
    language_code: "en",
    group_key: "verification",
    category: "AUTHENTICATION",
    variable_map: {
      "1": "otp_code"
    },
    body_text: "{{1}} is your verification code.",
    sample_values: ["482910"]
  },
  {
    event_type: "care_pass_invite",
    provider_template_name: "synthycon_care_pass_invite",
    language_code: "en",
    group_key: "care-pass",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "care_pass_url"
    },
    body_text: "Hi {{1}}, thank you for booking with {{2}}. Your permanent Synthycon Care Pass is ready — view booking details, chamber info & unlock Digital Rx after your visit: {{3}} — Open anytime, no password needed.",
    sample_values: ["Somnath Das", "Neoclinic", "https://synthycon.com/patient?token=sample"]
  },
  {
    event_type: "confirmation_v2",
    provider_template_name: "omnirelay_booking_confirmation_v2",
    language_code: "en",
    group_key: "confirmation",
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
      "10": "care_pass_url"
    },
    body_text: "Hello {{1}}, your appointment with Dr {{2}} is confirmed.\nClinic: {{3}}\nService: {{4}}\nDate: {{5}}\nTime: {{6}}\nChamber: {{7}}\nPayment: {{8}}\nBooking reference: {{9}}\nCare Pass & Booking Details: {{10}} — Powered by Synthycon.",
    sample_values: [
      "Rahul Sharma",
      "Ananya Sen",
      "Neoclinic",
      "General Consultation",
      "18 August 2026",
      "5:30 PM",
      "Chamber 1",
      "₹900 — Confirmed via Pay at Clinic (Payable at clinic desk)",
      "OR-28491",
      "https://synthycon.com/patient?token=sample"
    ]
  },
  {
    event_type: "express_followup_reminder",
    provider_template_name: "omnirelay_express_followup_reminder",
    language_code: "en",
    group_key: "follow-up",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "followup_reason",
      "4": "doctor_name",
      "5": "due_date"
    },
    body_text: "Hello {{1}}, this is a reminder from {{2}} for your {{3}} with Dr {{4}} due on {{5}}.\nTap below to complete your express appointment in 10 seconds, or reply to confirm.",
    sample_values: ["Mr Rahul Sharma", "Neoclinic", "DTP Booster (2nd dose) / 1-month follow-up", "Ishita Sen", "Monday, 07 December"]
  },
  {
    event_type: "doctor_doc_id_welcome",
    provider_template_name: "doctor_doc_id_welcome",
    language_code: "en",
    group_key: "network-doctor",
    category: "UTILITY",
    variable_map: {
      "1": "doctor_name",
      "2": "clinic_name",
      "3": "cln_code",
      "4": "doc_code",
      "5": "claim_url"
    },
    body_text: "Hello Dr. {{1}}, {{2}} ({{3}}) has added your OPD schedule on Synthycon. Your portable Doctor ID is {{4}}. Claim & sync all your clinics here: {{5}}. Thank you.",
    sample_values: ["Khurshid Alam", "Neoclinic", "CLN-8821", "DOC-1082", "https://care.synthycon.com/onboarding"]
  },
  {
    event_type: "doctor_daily_roster_summary",
    provider_template_name: "doctor_daily_roster_summary",
    language_code: "en",
    group_key: "network-doctor",
    category: "UTILITY",
    variable_map: {
      "1": "doctor_name",
      "2": "date",
      "3": "clinic_name",
      "4": "total_bookings",
      "5": "confirmed_count",
      "6": "doc_code",
      "7": "action_url"
    },
    body_text: "Hello Dr. {{1}}, your OPD summary for {{2}} at {{3}}: {{4}} patient(s) scheduled ({{5}} confirmed). Your Synthycon Doctor ID: {{6}}. View your schedule at {{7}} or contact the clinic desk for updates.",
    sample_values: ["Khurshid Alam", "08 Dec 2026", "Neoclinic", "10", "9", "DOC-1042", "https://care.synthycon.com/login"]
  },
  {
    event_type: "doctor_patient_message_alert",
    provider_template_name: "doctor_patient_message_alert",
    language_code: "en",
    group_key: "network-doctor",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "message_body"
    },
    body_text: "Urgent Care App message from {{1}} at {{2}}: \"{{3}}\". Swipe-Reply to this message to answer directly into their Care App (your personal number remains private).",
    sample_values: ["Rahul Sharma", "Aurelia Medicity", "Mild fever since morning, should I continue evening dose?"]
  },
  {
    event_type: "opd_delay_notice",
    provider_template_name: "omnirelay_opd_delay_notice",
    language_code: "en",
    group_key: "quick-actions",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "doctor_name",
      "3": "clinic_name",
      "4": "delay_duration",
      "5": "reason",
      "6": "revised_time"
    },
    body_text: "Hello {{1}}, your appointment today with Dr. {{2}} at {{3}} has been delayed by {{4}} due to {{5}}. Your revised expected consultation time is {{6}}. Please reply if you need to reschedule.",
    sample_values: ["Rahul Sharma", "Aarav Sengupta", "Neoclinic", "45 minutes", "an urgent procedure", "6:15 PM"]
  },
  {
    event_type: "queue_turn_alert",
    provider_template_name: "omnirelay_queue_turn_alert",
    language_code: "en",
    group_key: "quick-actions",
    category: "UTILITY",
    variable_map: {
      "1": "patient_name",
      "2": "clinic_name",
      "3": "doctor_name",
      "4": "now_serving_token",
      "5": "patient_token",
      "6": "estimated_wait"
    },
    body_text: "Hello {{1}}, live queue update from {{2}} for Dr. {{3}}: currently serving Token #{{4}}. Your Token #{{5}} is expected in about {{6}}. Please be ready near the waiting area.",
    sample_values: ["Rahul Sharma", "Neoclinic", "Aarav Sengupta", "8", "11", "15 minutes"]
  }
];

export async function GET() {
  try {
    const { supabase, organization } = await getWorkspace();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || !organization) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [{ data: templates }, { data: settings }, { data: ent }, { data: waConn }] = await Promise.all([
      supabase.from("channel_message_templates").select("*").eq("organization_id", organization.id).eq("channel", "whatsapp"),
      supabase.from("whatsapp_booking_settings").select("*").eq("organization_id", organization.id).maybeSingle(),
      supabase.from("entitlements").select("plan_id, features, channels").eq("organization_id", organization.id).maybeSingle(),
      supabase.from("channel_connections").select("status").eq("organization_id", organization.id).eq("channel", "whatsapp").maybeSingle(),
    ]);

    const scopedSpecs = filterSpecsForPlan(STANDARD_TEMPLATES, {
      planId: ent?.plan_id,
      entitlementFeatures: (ent?.features as Record<string, unknown> | null) ?? null,
      hasWhatsappChannel: Boolean(waConn) || (Array.isArray(ent?.channels) && ent.channels.includes("whatsapp")),
    });

    return NextResponse.json({
      templates: templates ?? [],
      bookingSettings: settings ?? null,
      specs: scopedSpecs,
      planId: ent?.plan_id ?? "starter",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const { requireClinicMember } = await import("@/lib/workspace");
    const gate = await requireClinicMember("admin");
    if (!gate.ok) return NextResponse.json({ error: gate.error }, { status: gate.status });
    const { supabase, organization } = gate;

    const body = await request.json().catch(() => ({}));
    const action = String(body.action ?? "activate_all");
    const groupKey = body.group_key ? String(body.group_key) : null;
    const nowIso = new Date().toISOString();

    let targetSpecs = STANDARD_TEMPLATES;
    if (action === "activate_group" && groupKey) {
      targetSpecs = STANDARD_TEMPLATES.filter((s) => s.group_key === groupKey);
    }

    if (action === "activate_all" || action === "activate_group" || action === "sync_status") {
      const admin = createAdminClient();
      const syncResult = await syncClinicStandardTemplates(admin, organization.id, targetSpecs);

      // Also ensure whatsapp_booking_settings exists and is enabled
      const { data: existingSettings } = await supabase
        .from("whatsapp_booking_settings")
        .select("id, enabled")
        .eq("organization_id", organization.id)
        .maybeSingle();

      if (!existingSettings) {
        await supabase.from("whatsapp_booking_settings").insert({
          organization_id: organization.id,
          enabled: true,
          confirmation_mode: "instant",
          allow_secure_history: true,
          welcome_message: "Welcome. I can help you book an appointment, view an existing booking, or speak with our team.",
          session_timeout_minutes: 30,
          waitlist_offer_minutes: 30,
          patient_portal_base_url: "https://care.synthycon.com",
        });
      } else if (!existingSettings.enabled) {
        await supabase
          .from("whatsapp_booking_settings")
          .update({ enabled: true, updated_at: nowIso })
          .eq("organization_id", organization.id);
      }

      // Ensure active booking page exists for slot generation
      const { data: existingPage } = await supabase
        .from("booking_pages")
        .select("slug")
        .eq("organization_id", organization.id)
        .maybeSingle();

      if (!existingPage) {
        const rawSlug = (organization.name || "clinic")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "clinic";
        const slug = `${rawSlug}-${organization.id.slice(0, 6)}`;
        await supabase.from("booking_pages").insert({
          organization_id: organization.id,
          slug,
          headline: organization.name || "Clinic Appointments",
          description: "Official Online & WhatsApp Booking Page",
          accent_color: "#087fb9",
          active: true,
        });
      }

      const flowResult = await provisionWhatsAppBookingFlowForOrg(supabase, organization.id).catch((e) => ({
        provisioned: false,
        status: "fallback_interactive",
        reason: e instanceof Error ? e.message : String(e),
      }));

      const { data: refreshed } = await supabase
        .from("channel_message_templates")
        .select("*")
        .eq("organization_id", organization.id)
        .eq("channel", "whatsapp");

      return NextResponse.json({
        success: true,
        action,
        count: refreshed?.length ?? targetSpecs.length,
        sync: syncResult,
        flow: flowResult,
        message: syncResult.metaConnected
          ? `Synced with Meta: ${syncResult.approvedCount} approved, ${syncResult.pendingCount} pending review${syncResult.rejectedCount > 0 ? `, ${syncResult.rejectedCount} rejected` : ""}.`
          : `Prepared ${refreshed?.length ?? targetSpecs.length} draft templates for your plan. Connect WhatsApp to auto-submit to Meta.`,
      });
    }

    if (action === "enable_concierge") {
      const { error: setErr } = await supabase
        .from("whatsapp_booking_settings")
        .upsert(
          {
            organization_id: organization.id,
            enabled: true,
            confirmation_mode: "instant",
            allow_secure_history: true,
            session_timeout_minutes: 30,
            waitlist_offer_minutes: 30,
            patient_portal_base_url: "https://care.synthycon.com",
            updated_at: nowIso,
          },
          { onConflict: "organization_id" }
        );

      if (setErr) {
        return NextResponse.json({ error: setErr.message }, { status: 400 });
      }

      return NextResponse.json({
        success: true,
        message: "WhatsApp Booking Concierge enabled.",
      });
    }

    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Internal error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

