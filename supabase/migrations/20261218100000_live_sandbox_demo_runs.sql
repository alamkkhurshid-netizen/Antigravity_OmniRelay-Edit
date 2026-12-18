-- Protected public sandbox demo execution ledger (anti-bot, 1-call-per-phone lock, daily budget circuit breaker)
create table if not exists public.sandbox_demo_runs (
  id uuid primary key default gen_random_uuid(),
  phone_hash text not null,
  ip_hash text not null,
  mode text not null check (mode in ('standard', 'custom_clinic', 'custom_business')),
  vertical text not null default 'healthcare',
  business_name text not null,
  doctor_name text,
  workflow_goal text,
  otp_hash text,
  otp_attempts integer not null default 0 check (otp_attempts >= 0 and otp_attempts <= 10),
  otp_expires_at timestamptz,
  verified_at timestamptz,
  call_dispatched boolean not null default false,
  call_session_id text,
  call_outcome text,
  whatsapp_sent boolean not null default false,
  created_day text not null,
  created_at timestamptz not null default now()
);

create index if not exists sandbox_demo_runs_phone_hash_idx
  on public.sandbox_demo_runs (phone_hash, created_at desc);

create index if not exists sandbox_demo_runs_ip_day_idx
  on public.sandbox_demo_runs (ip_hash, created_day, call_dispatched);

create index if not exists sandbox_demo_runs_day_dispatched_idx
  on public.sandbox_demo_runs (created_day, call_dispatched);

alter table public.sandbox_demo_runs enable row level security;

revoke all on public.sandbox_demo_runs from public, anon, authenticated;
grant all on public.sandbox_demo_runs to service_role;
