-- 1. Track doctor app activity for smart conditional onboarding/re-engagement nudges
alter table public.network_doctors
  add column if not exists last_active_at timestamptz;

update public.network_doctors
   set last_active_at = coalesce(last_active_at, updated_at, now())
 where claim_status = 'claimed' and user_id is not null;

-- 2. Expand channel_message_templates_event_type_check to allow Care Pass, Express Follow-Up & Doctor Network events
alter table public.channel_message_templates
  drop constraint if exists channel_message_templates_event_type_check;

alter table public.channel_message_templates
  add constraint channel_message_templates_event_type_check
  check (event_type in (
    'confirmation', 'reminder_24h', 'reminder_2h', 'follow_up', 'cancellation', 'reschedule',
    'care_campaign', 'marketing_campaign', 'emergency_notice', 'booking_otp', 'doctor_queue',
    'care_reminder', 'payment_action', 'payment_confirmation',
    'care_pass_invite', 'express_followup_reminder', 'doctor_doc_id_welcome', 'doctor_daily_roster_summary'
  ));

-- 3. Mark the 3 newly Meta-approved WhatsApp templates as approved (constraint-safe upsert)
with desired(event_type, provider_template_name) as (
  values
    ('confirmation', 'omnirelay_booking_confirmation'),
    ('care_pass_invite', 'synthycon_care_pass_invite'),
    ('express_followup_reminder', 'omnirelay_express_followup_reminder')
),
updated as (
  update public.channel_message_templates c
     set provider_template_name = d.provider_template_name,
         status = 'approved',
         updated_at = now()
    from desired d
   where c.channel = 'whatsapp'
     and c.event_type = d.event_type
  returning c.organization_id, c.event_type
)
insert into public.channel_message_templates (
  organization_id,
  channel,
  event_type,
  provider_template_name,
  language_code,
  status,
  updated_at
)
select
  o.id,
  'whatsapp',
  d.event_type,
  d.provider_template_name,
  'en',
  'approved',
  now()
from public.organizations o
cross join desired d
where not exists (
  select 1
  from public.channel_message_templates c
  where c.organization_id = o.id
    and c.channel = 'whatsapp'
    and c.event_type = d.event_type
);
