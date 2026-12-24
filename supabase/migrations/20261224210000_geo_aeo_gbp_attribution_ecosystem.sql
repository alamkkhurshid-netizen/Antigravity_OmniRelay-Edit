-- Synthycon Organic & AI Search Growth Engine (GEO/AEO + GBP + Revenue Attribution)
-- 100% additive migration with strict tenant RLS isolation.

-- 1. Organization-level white-label domain & GEO budget controls
alter table public.organizations
  add column if not exists custom_domain text,
  add column if not exists geo_audit_enabled boolean not null default false,
  add column if not exists geo_weekly_call_budget integer not null default 30;

-- 2. AI Visibility Audits (Supports both OEM Prospect Reports & Weekly Clinic Radar Snapshots)
create table if not exists public.ai_visibility_audits (
  id uuid primary key default gen_random_uuid(),
  share_code text not null unique,
  organization_id uuid references public.organizations(id) on delete cascade,
  is_prospect boolean not null default false,
  clinic_name text not null,
  city text not null,
  locality text,
  specialty text not null,
  website_url text,
  language_focus text not null default 'en',
  competitors jsonb not null default '[]'::jsonb,
  prompts_run jsonb not null default '[]'::jsonb,
  overall_mention_rate numeric(5,2) not null default 0,
  gemini_score numeric(5,2),
  openai_score numeric(5,2),
  perplexity_score numeric(5,2),
  maps_score numeric(5,2),
  readiness_score integer not null default 0,
  technical_checks jsonb not null default '{}'::jsonb,
  citations jsonb not null default '[]'::jsonb,
  fact_drift_alerts jsonb not null default '[]'::jsonb,
  engine_status jsonb not null default '{}'::jsonb,
  summary_text text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_visibility_audits_org_date
  on public.ai_visibility_audits (organization_id, created_at desc)
  where organization_id is not null;

create index if not exists idx_ai_visibility_audits_prospect_date
  on public.ai_visibility_audits (is_prospect, created_at desc);

alter table public.ai_visibility_audits enable row level security;

drop policy if exists "ai_visibility_audits_tenant_read" on public.ai_visibility_audits;
create policy "ai_visibility_audits_tenant_read"
  on public.ai_visibility_audits
  for select to authenticated
  using (
    (organization_id is not null and private.is_organization_member(organization_id, 'member'))
    or private.is_oem_operator()
  );

drop policy if exists "ai_visibility_audits_admin_write" on public.ai_visibility_audits;
create policy "ai_visibility_audits_admin_write"
  on public.ai_visibility_audits
  for all to authenticated
  using (
    (organization_id is not null and private.is_organization_member(organization_id, 'admin'))
    or private.is_oem_operator()
  )
  with check (
    (organization_id is not null and private.is_organization_member(organization_id, 'admin'))
    or private.is_oem_operator()
  );

-- 3. Google Business Profile (GBP) OAuth Connections, Reviews, & Local Posts
create table if not exists public.gbp_connections (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null references public.business_locations(id) on delete cascade,
  google_account_id text,
  gbp_location_name text,
  pubsub_topic_name text,
  api_status text not null default 'pending_approval' check (api_status in ('pending_approval', 'connected', 'error', 'disconnected')),
  qpm_limit integer not null default 0,
  refresh_token_encrypted text,
  last_synced_at timestamptz,
  last_error text,
  connected_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, location_id)
);

alter table public.gbp_connections enable row level security;

drop policy if exists "gbp_connections_member_read" on public.gbp_connections;
create policy "gbp_connections_member_read"
  on public.gbp_connections
  for select to authenticated
  using (private.is_organization_member(organization_id, 'member'));

drop policy if exists "gbp_connections_admin_manage" on public.gbp_connections;
create policy "gbp_connections_admin_manage"
  on public.gbp_connections
  for all to authenticated
  using (private.is_organization_member(organization_id, 'admin'))
  with check (private.is_organization_member(organization_id, 'admin'));

create table if not exists public.gbp_reviews (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null references public.business_locations(id) on delete cascade,
  external_review_id text not null,
  reviewer_name text not null default 'Patient',
  rating integer not null check (rating >= 1 and rating <= 5),
  review_text text,
  review_created_at timestamptz not null default now(),
  ai_reply_draft text,
  reply_language text not null default 'en',
  reply_text text,
  reply_state text not null default 'NONE' check (reply_state in ('NONE', 'DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'UNKNOWN')),
  policy_violation_reason text,
  phi_guard_passed boolean not null default false,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, external_review_id)
);

create index if not exists idx_gbp_reviews_org_loc
  on public.gbp_reviews (organization_id, location_id, review_created_at desc);

alter table public.gbp_reviews enable row level security;

drop policy if exists "gbp_reviews_member_read" on public.gbp_reviews;
create policy "gbp_reviews_member_read"
  on public.gbp_reviews
  for select to authenticated
  using (private.is_organization_member(organization_id, 'member'));

drop policy if exists "gbp_reviews_admin_manage" on public.gbp_reviews;
create policy "gbp_reviews_admin_manage"
  on public.gbp_reviews
  for all to authenticated
  using (private.is_organization_member(organization_id, 'admin'))
  with check (private.is_organization_member(organization_id, 'admin'));

create table if not exists public.gbp_local_posts (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null references public.business_locations(id) on delete cascade,
  topic_type text not null default 'STANDARD' check (topic_type in ('STANDARD', 'EVENT', 'OFFER')),
  summary text not null,
  call_to_action_type text not null default 'BOOK' check (call_to_action_type in ('BOOK', 'CALL', 'LEARN_MORE')),
  call_to_action_url text,
  recurrence_info jsonb,
  scheduled_for timestamptz,
  status text not null default 'draft' check (status in ('draft', 'scheduled', 'published', 'failed')),
  external_post_name text,
  last_error text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.gbp_local_posts enable row level security;

drop policy if exists "gbp_local_posts_member_read" on public.gbp_local_posts;
create policy "gbp_local_posts_member_read"
  on public.gbp_local_posts
  for select to authenticated
  using (private.is_organization_member(organization_id, 'member'));

drop policy if exists "gbp_local_posts_admin_manage" on public.gbp_local_posts;
create policy "gbp_local_posts_admin_manage"
  on public.gbp_local_posts
  for all to authenticated
  using (private.is_organization_member(organization_id, 'admin'))
  with check (private.is_organization_member(organization_id, 'admin'));

-- 4. Closed-Loop Revenue Attribution on Appointments (UTM + AI Referrer Tracking)
alter table public.appointments
  add column if not exists attribution_metadata jsonb;

create index if not exists idx_appointments_org_attribution
  on public.appointments (organization_id, created_at desc)
  where attribution_metadata is not null;
