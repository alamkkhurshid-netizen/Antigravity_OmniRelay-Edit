-- Activate Meta-approved doctor_doc_id_welcome WhatsApp template (Meta ID: 1652241679458877)
-- Maps 'doctor_doc_id_welcome' across all organizations with status = 'approved' and language_code = 'en'.

with desired(event_type, provider_template_name) as (
  values
    ('doctor_doc_id_welcome', 'doctor_doc_id_welcome')
),
updated as (
  update public.channel_message_templates c
     set provider_template_name = d.provider_template_name,
         language_code = 'en',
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
