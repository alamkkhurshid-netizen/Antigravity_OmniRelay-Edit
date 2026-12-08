-- 1. Track doctor app activity for smart conditional onboarding/re-engagement nudges
alter table public.network_doctors
  add column if not exists last_active_at timestamptz;

update public.network_doctors
   set last_active_at = coalesce(last_active_at, updated_at, now())
 where claim_status = 'claimed' and user_id is not null;

-- 2. Mark the 3 newly Meta-approved WhatsApp templates as approved in channel_message_templates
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
  t.event_type,
  t.provider_template_name,
  'en',
  'approved',
  now()
from public.organizations o
cross join (
  values
    ('confirmation', 'omnirelay_booking_confirmation'),
    ('care_pass_invite', 'synthycon_care_pass_invite'),
    ('express_followup_reminder', 'omnirelay_express_followup_reminder')
) as t(event_type, provider_template_name)
on conflict (organization_id, channel, event_type) do update
  set provider_template_name = excluded.provider_template_name,
      status = 'approved',
      updated_at = now();
