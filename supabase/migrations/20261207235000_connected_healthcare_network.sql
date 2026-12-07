-- Phase 1: Connected Healthcare Network (CLN-ID, DOC-ID, PAT-ID, doctor_clinic_links, Atomic Range Lock, Sanitized Busy Slots RPC)

create extension if not exists btree_gist with schema extensions;

-- 1. Portable CLN-ID on organizations
alter table public.organizations
  add column if not exists cln_code text unique;

update public.organizations
set cln_code = 'CLN-' || upper(substr(replace(id::text, '-', ''), 1, 6))
where cln_code is null;

create or replace function public.assign_org_cln_code()
returns trigger
language plpgsql
as $$
begin
  if new.cln_code is null or btrim(new.cln_code) = '' then
    new.cln_code := 'CLN-' || upper(substr(replace(coalesce(new.id, gen_random_uuid())::text, '-', ''), 1, 6));
  end if;
  return new;
end;
$$;

drop trigger if exists trg_assign_org_cln_code on public.organizations;
create trigger trg_assign_org_cln_code
  before insert on public.organizations
  for each row execute function public.assign_org_cln_code();

-- 2. Portable PAT-ID on patient_accounts
alter table public.patient_accounts
  add column if not exists pat_code text unique;

update public.patient_accounts
set pat_code = 'PAT-' || upper(substr(replace(id::text, '-', ''), 1, 6))
where pat_code is null;

create or replace function public.assign_patient_pat_code()
returns trigger
language plpgsql
as $$
begin
  if new.pat_code is null or btrim(new.pat_code) = '' then
    new.pat_code := 'PAT-' || upper(substr(replace(coalesce(new.id, gen_random_uuid())::text, '-', ''), 1, 6));
  end if;
  return new;
end;
$$;

drop trigger if exists trg_assign_patient_pat_code on public.patient_accounts;
create trigger trg_assign_patient_pat_code
  before insert on public.patient_accounts
  for each row execute function public.assign_patient_pat_code();

-- 3. Master Network Doctors (DOC-ID)
create table if not exists public.network_doctors (
  id uuid primary key default gen_random_uuid(),
  doc_code text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  full_name text not null,
  phone_e164 text,
  specialty text,
  personal_bot_active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.assign_doctor_doc_code()
returns trigger
language plpgsql
as $$
begin
  if new.doc_code is null or btrim(new.doc_code) = '' then
    new.doc_code := 'DOC-' || upper(substr(replace(coalesce(new.id, gen_random_uuid())::text, '-', ''), 1, 6));
  end if;
  return new;
end;
$$;

drop trigger if exists trg_assign_doctor_doc_code on public.network_doctors;
create trigger trg_assign_doctor_doc_code
  before insert on public.network_doctors
  for each row execute function public.assign_doctor_doc_code();

-- 4. Many-to-Many Doctor <-> Clinic Links
create table if not exists public.doctor_clinic_links (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.network_doctors(id) on delete cascade,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  resource_id uuid references public.booking_resources(id) on delete set null,
  role text not null default 'visiting' check (role in ('owner', 'visiting')),
  status text not null default 'pending' check (status in ('pending', 'active', 'revoked')),
  payment_mode text not null default 'pay_at_clinic' check (payment_mode in ('online_and_offline', 'pay_at_clinic')),
  travel_buffer_mins integer not null default 30 check (travel_buffer_mins between 0 and 180),
  schedule_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (doctor_id, organization_id)
);

create index if not exists idx_doctor_clinic_links_doctor on public.doctor_clinic_links (doctor_id, status);
create index if not exists idx_doctor_clinic_links_org on public.doctor_clinic_links (organization_id, status);

alter table public.network_doctors enable row level security;
alter table public.doctor_clinic_links enable row level security;

-- 5. Cross-Clinic Atomic Slot Lock + Holiday Reschedule Status on appointments
alter table public.appointments
  add column if not exists network_doctor_id uuid references public.network_doctors(id) on delete set null,
  add column if not exists reschedule_status text not null default 'none'
    check (reschedule_status in ('none', 'awaiting_patient_choice', 'refund_initiated', 'rescheduled'));

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'appointments_network_doctor_no_overlap'
  ) then
    alter table public.appointments
      add constraint appointments_network_doctor_no_overlap
      exclude using gist (
        network_doctor_id with =,
        tstzrange(starts_at, ends_at, '[)') with &&
      )
      where (network_doctor_id is not null and status in ('pending', 'confirmed'));
  end if;
end $$;

-- 6. Sanitized Cross-Clinic Busy Slots RPC (zero patient or clinic leakage)
create or replace function public.get_doctor_busy_slots(
  p_doctor_id uuid,
  p_from timestamptz,
  p_to timestamptz
)
returns table (
  starts_at timestamptz,
  ends_at timestamptz,
  slot_status text
)
language sql
security definer
set search_path = public
as $$
  select
    a.starts_at,
    a.ends_at,
    'BUSY_EXTERNAL'::text as slot_status
  from public.appointments a
  where a.network_doctor_id = p_doctor_id
    and a.status in ('pending', 'confirmed')
    and a.starts_at < p_to
    and a.ends_at > p_from
  order by a.starts_at asc;
$$;
