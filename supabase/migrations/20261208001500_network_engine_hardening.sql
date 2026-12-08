-- Phase 2 Hardening: Auto-populate network_doctor_id, Travel Buffer in get_doctor_busy_slots,
-- RLS policies for network_doctors & doctor_clinic_links, and 3-Layer Broadcast Consent columns.

-- 1. Auto-populate appointments.network_doctor_id from active doctor_clinic_links.resource_id
create or replace function public.sync_appointment_network_doctor()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_doctor_id uuid;
begin
  if new.network_doctor_id is null and new.resource_id is not null then
    select dcl.doctor_id
      into v_doctor_id
      from public.doctor_clinic_links dcl
     where dcl.organization_id = new.organization_id
       and dcl.resource_id = new.resource_id
       and dcl.status = 'active'
     limit 1;

    if v_doctor_id is not null then
      new.network_doctor_id := v_doctor_id;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_appointments_sync_network_doctor on public.appointments;
create trigger trg_appointments_sync_network_doctor
  before insert or update of resource_id, organization_id on public.appointments
  for each row execute function public.sync_appointment_network_doctor();

-- Backfill existing appointments whose resource_id is already mapped in doctor_clinic_links
update public.appointments a
   set network_doctor_id = dcl.doctor_id
  from public.doctor_clinic_links dcl
 where a.network_doctor_id is null
   and a.resource_id is not null
   and dcl.organization_id = a.organization_id
   and dcl.resource_id = a.resource_id
   and dcl.status = 'active';

-- 2. Enforce travel_buffer_mins for cross-clinic slots in get_doctor_busy_slots
drop function if exists public.get_doctor_busy_slots(uuid, timestamptz, timestamptz);
create or replace function public.get_doctor_busy_slots(
  p_doctor_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_exclude_org_id uuid default null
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
    case
      when p_exclude_org_id is not null and a.organization_id <> p_exclude_org_id
        then a.starts_at - make_interval(mins => coalesce(dcl.travel_buffer_mins, 30))
      else a.starts_at
    end as starts_at,
    case
      when p_exclude_org_id is not null and a.organization_id <> p_exclude_org_id
        then a.ends_at + make_interval(mins => coalesce(dcl.travel_buffer_mins, 30))
      else a.ends_at
    end as ends_at,
    'BUSY_EXTERNAL'::text as slot_status
  from public.appointments a
  left join public.doctor_clinic_links dcl
    on dcl.doctor_id = a.network_doctor_id
   and dcl.organization_id = a.organization_id
   and dcl.status = 'active'
  where a.network_doctor_id = p_doctor_id
    and a.status in ('pending', 'confirmed')
    and (a.starts_at - interval '180 minutes') < p_to
    and (a.ends_at + interval '180 minutes') > p_from
  order by starts_at asc;
$$;

-- 3. RLS Policies for network_doctors and doctor_clinic_links
drop policy if exists "network_doctors_select_authenticated" on public.network_doctors;
create policy "network_doctors_select_authenticated"
  on public.network_doctors
  for select
  to authenticated
  using (true);

drop policy if exists "network_doctors_insert_own" on public.network_doctors;
create policy "network_doctors_insert_own"
  on public.network_doctors
  for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "network_doctors_update_own" on public.network_doctors;
create policy "network_doctors_update_own"
  on public.network_doctors
  for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "doctor_clinic_links_select_participant" on public.doctor_clinic_links;
create policy "doctor_clinic_links_select_participant"
  on public.doctor_clinic_links
  for select
  to authenticated
  using (
    exists (
      select 1 from public.network_doctors nd
      where nd.id = doctor_clinic_links.doctor_id and nd.user_id = auth.uid()
    )
    or exists (
      select 1 from public.agents ag
      where ag.organization_id = doctor_clinic_links.organization_id and ag.user_id = auth.uid()
    )
  );

drop policy if exists "doctor_clinic_links_write_participant" on public.doctor_clinic_links;
create policy "doctor_clinic_links_write_participant"
  on public.doctor_clinic_links
  for all
  to authenticated
  using (
    exists (
      select 1 from public.network_doctors nd
      where nd.id = doctor_clinic_links.doctor_id and nd.user_id = auth.uid()
    )
    or exists (
      select 1 from public.agents ag
      where ag.organization_id = doctor_clinic_links.organization_id and ag.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.network_doctors nd
      where nd.id = doctor_clinic_links.doctor_id and nd.user_id = auth.uid()
    )
    or exists (
      select 1 from public.agents ag
      where ag.organization_id = doctor_clinic_links.organization_id and ag.user_id = auth.uid()
    )
  );

-- 4. 3-Layer Broadcast Ownership & Patient Care Pass Consent Flags
alter table public.patient_accounts
  add column if not exists clinic_broadcast_opt_in boolean not null default true,
  add column if not exists doctor_broadcast_opt_in boolean not null default true;

alter table public.campaigns
  add column if not exists network_doctor_id uuid references public.network_doctors(id) on delete set null;
