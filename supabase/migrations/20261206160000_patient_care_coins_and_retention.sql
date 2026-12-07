-- Health Coins, Daily Streak Multiplier, and Daily Doctor Tip Tracking

create table if not exists public.patient_care_coins (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique references public.patient_accounts(id) on delete cascade,
  balance integer not null default 0,
  lifetime_earned integer not null default 0,
  current_streak integer not null default 0,
  last_checkin_date date,
  daily_tip_claimed_date date,
  updated_at timestamptz not null default now()
);

create table if not exists public.patient_coin_ledger (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.patient_accounts(id) on delete cascade,
  delta integer not null,
  reason text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_patient_coin_ledger_account
  on public.patient_coin_ledger (account_id, created_at desc);

alter table public.patient_care_coins enable row level security;
alter table public.patient_coin_ledger enable row level security;
