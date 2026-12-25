-- Ensure channel_message_templates allows booking_resume in addition to doctor relay events
alter table public.channel_message_templates
  drop constraint if exists channel_message_templates_event_type_check;

alter table public.channel_message_templates
  add constraint channel_message_templates_event_type_check
  check (event_type in (
    'confirmation', 'reminder_24h', 'reminder_2h', 'follow_up', 'cancellation', 'reschedule',
    'care_campaign', 'marketing_campaign', 'emergency_notice', 'booking_otp', 'doctor_queue',
    'care_reminder', 'payment_action', 'payment_confirmation',
    'care_pass_invite', 'express_followup_reminder', 'doctor_doc_id_welcome',
    'doctor_daily_roster_summary', 'doctor_patient_message_alert', 'booking_resume'
  ));
