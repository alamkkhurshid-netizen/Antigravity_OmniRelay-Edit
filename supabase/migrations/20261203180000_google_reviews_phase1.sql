-- Phase 1: Google Maps & Local SEO — Automated Post-Visit Review & QR Engine
-- Zero-VPS-load, multi-vertical, Google "no review gating" compliant.

alter table public.business_locations
  add column if not exists google_place_id text,
  add column if not exists google_review_url text,
  add column if not exists review_automation_enabled boolean not null default false,
  add column if not exists review_delay_minutes integer not null default 120,
  add column if not exists review_cooldown_days integer not null default 90;

alter table public.business_locations
  drop constraint if exists business_locations_google_review_url_https,
  add constraint business_locations_google_review_url_https
    check (google_review_url is null or google_review_url ~* '^https://[^[:space:]]+$');

alter table public.business_locations
  drop constraint if exists business_locations_review_delay_check,
  add constraint business_locations_review_delay_check
    check (review_delay_minutes between 15 and 10080);

alter table public.business_locations
  drop constraint if exists business_locations_review_cooldown_check,
  add constraint business_locations_review_cooldown_check
    check (review_cooldown_days between 1 and 365);

create table if not exists public.review_requests (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null references public.business_locations(id) on delete cascade,
  appointment_id uuid references public.appointments(id) on delete set null,
  customer_name text not null default '',
  customer_phone text,
  customer_email text,
  channel text not null default 'whatsapp' check (channel in ('whatsapp', 'email', 'whatsapp_and_email', 'qr')),
  status text not null default 'queued' check (status in ('queued', 'sent', 'clicked', 'feedback_submitted', 'skipped', 'failed')),
  short_code text not null unique,
  scheduled_for timestamptz not null default now(),
  sent_at timestamptz,
  clicked_at timestamptz,
  failure_reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists review_requests_dispatch_idx
  on public.review_requests (status, scheduled_for);

create index if not exists review_requests_org_created_idx
  on public.review_requests (organization_id, created_at desc);

create index if not exists review_requests_cooldown_phone_idx
  on public.review_requests (organization_id, customer_phone, sent_at desc)
  where customer_phone is not null;

create unique index if not exists review_requests_appointment_uniq
  on public.review_requests (appointment_id)
  where appointment_id is not null;

alter table public.review_requests enable row level security;
grant select, insert, update on public.review_requests to authenticated;
grant all on public.review_requests to service_role;

drop policy if exists "members manage own org review requests" on public.review_requests;
create policy "members manage own org review requests"
on public.review_requests for all to authenticated
using (private.is_organization_member(organization_id, 'member'))
with check (private.is_organization_member(organization_id, 'member'));

create table if not exists public.private_feedback (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null references public.business_locations(id) on delete cascade,
  review_request_id uuid references public.review_requests(id) on delete set null,
  rating integer not null check (rating between 1 and 5),
  comment text not null,
  customer_name text,
  customer_contact text,
  resolved boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists private_feedback_org_created_idx
  on public.private_feedback (organization_id, created_at desc);

alter table public.private_feedback enable row level security;
grant select, update on public.private_feedback to authenticated;
grant all on public.private_feedback to service_role;

drop policy if exists "members manage own org private feedback" on public.private_feedback;
create policy "members manage own org private feedback"
on public.private_feedback for all to authenticated
using (private.is_organization_member(organization_id, 'member'))
with check (private.is_organization_member(organization_id, 'member'));
