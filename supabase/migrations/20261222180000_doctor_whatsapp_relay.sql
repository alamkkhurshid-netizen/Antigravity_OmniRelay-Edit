-- Two-way Doctor WhatsApp Relay map + template event type expansion
create table if not exists public.doctor_whatsapp_relay_map (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  doctor_id uuid not null references public.network_doctors(id) on delete cascade,
  doctor_phone text not null,
  patient_conversation_id uuid not null references public.conversations(id) on delete cascade,
  patient_name text,
  outbound_wamid text,
  created_at timestamptz not null default now()
);

create index if not exists idx_doctor_wa_relay_wamid
  on public.doctor_whatsapp_relay_map (outbound_wamid)
  where outbound_wamid is not null;

create index if not exists idx_doctor_wa_relay_doc_phone
  on public.doctor_whatsapp_relay_map (organization_id, doctor_phone, created_at desc);

alter table public.doctor_whatsapp_relay_map enable row level security;

alter table public.channel_message_templates
  drop constraint if exists channel_message_templates_event_type_check;

alter table public.channel_message_templates
  add constraint channel_message_templates_event_type_check
  check (event_type in (
    'confirmation', 'reminder_24h', 'reminder_2h', 'follow_up', 'cancellation', 'reschedule',
    'care_campaign', 'marketing_campaign', 'emergency_notice', 'booking_otp', 'doctor_queue',
    'care_reminder', 'payment_action', 'payment_confirmation',
    'care_pass_invite', 'express_followup_reminder', 'doctor_doc_id_welcome',
    'doctor_daily_roster_summary', 'doctor_patient_message_alert'
  ));
