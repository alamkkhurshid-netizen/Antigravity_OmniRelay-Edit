-- ============================================================================
-- Restore opd_delay_notice, queue_turn_alert & add confirmation_v2 to
-- channel_message_templates_event_type_check
-- ============================================================================

ALTER TABLE public.channel_message_templates
  DROP CONSTRAINT IF EXISTS channel_message_templates_event_type_check;

ALTER TABLE public.channel_message_templates
  ADD CONSTRAINT channel_message_templates_event_type_check
  CHECK (event_type IN (
    'confirmation', 'confirmation_v2', 'reminder_24h', 'reminder_2h', 'follow_up',
    'cancellation', 'reschedule', 'care_campaign', 'marketing_campaign',
    'emergency_notice', 'booking_otp', 'doctor_queue', 'care_reminder',
    'payment_action', 'payment_confirmation', 'care_pass_invite',
    'express_followup_reminder', 'doctor_doc_id_welcome',
    'doctor_daily_roster_summary', 'doctor_patient_message_alert',
    'booking_resume', 'payment_options_voice', 'day1_experience_check',
    'opd_delay_notice', 'queue_turn_alert'
  ));
