-- Unified Vaccination & Immunization Management System (Solo · Clinic · Hospital)
-- Foundation schema for Pediatric IAP/UIP schedules, Solo quick-logs,
-- Cold-Chain Batch/Lot tracking, Hospital Mass Drives, and QR Certificates.

create table if not exists public.vaccine_inventory_lots (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  vaccine_name text not null,
  brand_name text not null default '',
  batch_lot_number text not null,
  manufacturer text,
  doses_total integer not null check (doses_total > 0),
  doses_remaining integer not null check (doses_remaining >= 0),
  expiry_date date not null,
  storage_temp_c numeric(4,1),
  active boolean not null default true,
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_vaccine_lots_org_active
  on public.vaccine_inventory_lots (organization_id, active, expiry_date asc);

create table if not exists public.vaccine_drives (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  drive_code text not null,
  title text not null,
  drive_type text not null default 'clinic_camp' check (drive_type in ('clinic_camp', 'corporate', 'school', 'hospital_outreach')),
  vaccine_name text not null,
  location_name text,
  drive_date date not null,
  default_lot_id uuid references public.vaccine_inventory_lots(id) on delete set null,
  capacity integer,
  status text not null default 'scheduled' check (status in ('scheduled', 'live', 'completed', 'cancelled')),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  unique (organization_id, drive_code)
);

create table if not exists public.immunization_records (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  patient_id uuid not null references public.patient_profiles(id) on delete cascade,
  family_member_id uuid references public.patient_family_members(id) on delete set null,
  encounter_id uuid references public.patient_encounters(id) on delete set null,
  drive_id uuid references public.vaccine_drives(id) on delete set null,
  lot_id uuid references public.vaccine_inventory_lots(id) on delete set null,
  schedule_source text not null default 'solo_quick' check (schedule_source in ('iap_2026', 'uip_india', 'adult_travel', 'solo_quick', 'camp')),
  vaccine_name text not null,
  dose_label text not null default 'Dose 1',
  milestone_key text,
  due_date date,
  administered_at timestamptz,
  status text not null default 'due' check (status in ('due', 'scheduled', 'completed', 'overdue', 'skipped')),
  brand_name text,
  batch_lot_number text,
  expiry_date date,
  injection_site text,
  route text not null default 'IM' check (route in ('IM', 'SC', 'ID', 'Oral', 'Nasal')),
  administered_by_user_id uuid references auth.users(id),
  administered_by_name text,
  aefi_note text,
  certificate_code text unique,
  certificate_sig text,
  followup_id uuid references public.patient_followups(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_immunization_records_org_patient
  on public.immunization_records (organization_id, patient_id, status, due_date asc);

create index if not exists idx_immunization_records_cert
  on public.immunization_records (certificate_code)
  where certificate_code is not null;

alter table public.vaccine_inventory_lots enable row level security;
alter table public.vaccine_drives enable row level security;
alter table public.immunization_records enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename = 'vaccine_inventory_lots' and policyname = 'clinic_members_manage_vaccine_lots') then
    create policy clinic_members_manage_vaccine_lots
      on public.vaccine_inventory_lots
      for all to authenticated
      using (private.is_organization_member(organization_id, 'member'))
      with check (private.is_organization_member(organization_id, 'member'));
  end if;

  if not exists (select 1 from pg_policies where tablename = 'vaccine_drives' and policyname = 'clinic_members_manage_vaccine_drives') then
    create policy clinic_members_manage_vaccine_drives
      on public.vaccine_drives
      for all to authenticated
      using (private.is_organization_member(organization_id, 'member'))
      with check (private.is_organization_member(organization_id, 'member'));
  end if;

  if not exists (select 1 from pg_policies where tablename = 'immunization_records' and policyname = 'clinic_members_manage_immunization_records') then
    create policy clinic_members_manage_immunization_records
      on public.immunization_records
      for all to authenticated
      using (private.is_organization_member(organization_id, 'member'))
      with check (private.is_organization_member(organization_id, 'member'));
  end if;
end $$;
