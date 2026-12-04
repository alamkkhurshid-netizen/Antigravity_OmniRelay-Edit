-- CTO Pricing Architecture: 5 tiers (High-to-Low display_order) + Voice Quotas + 18% GST Order Fields

alter table public.saas_plans
  add column if not exists voice_minutes_quota integer not null default 0,
  add column if not exists overage_rate_paise integer,
  add column if not exists monthly_booking_limit integer;

alter table public.saas_billing_orders
  add column if not exists base_amount_paise integer,
  add column if not exists gst_amount_paise integer,
  add column if not exists customer_gstin text;

-- Deactivate any legacy plans from UI/checkout while preserving FK integrity
update public.saas_plans
set active = false
where id not in ('hospital', 'pro_growth', 'voice_starter', 'starter', 'free');

insert into public.saas_plans (
  id, name, monthly_price_paise, currency, max_locations, max_seats,
  conversations_quota, voice_minutes_quota, overage_rate_paise, monthly_booking_limit,
  features, display_order, active
) values
(
  'hospital',
  'Hospital / Chain',
  800000,
  'INR',
  25,
  50,
  10000,
  1500,
  400,
  null,
  '{"whatsapp_reminders":true,"ai_voice_enabled":true,"google_reviews_enabled":true,"email_campaigns_enabled":true,"badge":null,"role":"Multi-Branch Scale"}'::jsonb,
  1,
  true
),
(
  'pro_growth',
  'Pro Growth Suite',
  349900,
  'INR',
  5,
  15,
  3000,
  500,
  500,
  null,
  '{"whatsapp_reminders":true,"ai_voice_enabled":true,"google_reviews_enabled":true,"email_campaigns_enabled":true,"badge":"Best Value","strike_price_paise":499900,"role":"Complete Clinic Growth OS"}'::jsonb,
  2,
  true
),
(
  'voice_starter',
  'Voice Starter',
  249900,
  'INR',
  2,
  5,
  1000,
  250,
  600,
  null,
  '{"whatsapp_reminders":true,"ai_voice_enabled":true,"google_reviews_enabled":false,"email_campaigns_enabled":false,"badge":null,"role":"Agentic Voice Support"}'::jsonb,
  3,
  true
),
(
  'starter',
  'Clinic CRM',
  39900,
  'INR',
  1,
  5,
  500,
  0,
  null,
  null,
  '{"whatsapp_reminders":true,"ai_voice_enabled":false,"google_reviews_enabled":false,"email_campaigns_enabled":false,"badge":null,"role":"Agentic WhatsApp CRM"}'::jsonb,
  4,
  true
),
(
  'free',
  'Free Hook',
  0,
  'INR',
  1,
  2,
  50,
  0,
  null,
  50,
  '{"whatsapp_reminders":false,"ai_voice_enabled":false,"google_reviews_enabled":false,"email_campaigns_enabled":false,"hidden_hook":true,"role":"Basic WhatsApp Booking"}'::jsonb,
  5,
  true
)
on conflict (id) do update set
  name = excluded.name,
  monthly_price_paise = excluded.monthly_price_paise,
  max_locations = excluded.max_locations,
  max_seats = excluded.max_seats,
  conversations_quota = excluded.conversations_quota,
  voice_minutes_quota = excluded.voice_minutes_quota,
  overage_rate_paise = excluded.overage_rate_paise,
  monthly_booking_limit = excluded.monthly_booking_limit,
  features = excluded.features,
  display_order = excluded.display_order,
  active = excluded.active;
