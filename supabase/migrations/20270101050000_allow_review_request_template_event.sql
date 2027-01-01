-- Allow dedicated 'review_request' event_type globally for ALL clinics in channel_message_templates
-- Ensures every newly onboarded clinic automatically submits & syncs omnirelay_review_request via Meta Graph API
ALTER TABLE public.channel_message_templates
  DROP CONSTRAINT IF EXISTS channel_message_templates_event_type_check;

ALTER TABLE public.channel_message_templates
  ADD CONSTRAINT channel_message_templates_event_type_check
  CHECK (event_type = ANY (ARRAY[
    'confirmation'::text,
    'confirmation_v2'::text,
    'reminder_24h'::text,
    'reminder_2h'::text,
    'follow_up'::text,
    'cancellation'::text,
    'reschedule'::text,
    'care_campaign'::text,
    'marketing_campaign'::text,
    'emergency_notice'::text,
    'booking_otp'::text,
    'doctor_queue'::text,
    'care_reminder'::text,
    'payment_action'::text,
    'payment_confirmation'::text,
    'care_pass_invite'::text,
    'express_followup_reminder'::text,
    'doctor_doc_id_welcome'::text,
    'doctor_daily_roster_summary'::text,
    'doctor_patient_message_alert'::text,
    'booking_resume'::text,
    'payment_options_voice'::text,
    'day1_experience_check'::text,
    'opd_delay_notice'::text,
    'queue_turn_alert'::text,
    'review_request'::text
  ]));
