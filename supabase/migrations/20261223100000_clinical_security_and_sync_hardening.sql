-- Clinical Security, Multi-Tenant Isolation, & Patient-Care Sync Hardening

-- 1. Fix private.is_organization_member so deactivated or AI agents cannot access tenant records
create or replace function private.is_organization_member(
  target_organization_id uuid,
  minimum_role text default 'member'
) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select auth.uid()) is not null
    and exists (
      select 1
      from public.agents a
      where a.organization_id = target_organization_id
        and a.user_id = (select auth.uid())
        and a.ai = false
        and coalesce(a.extra->>'status', 'active') = 'active'
        and case coalesce(a.extra->>'role', 'member')
          when 'owner' then 30
          when 'admin' then 20
          else 10
        end >= case minimum_role
          when 'owner' then 30
          when 'admin' then 20
          else 10
        end
    );
$$;

-- 2. Close universal multi-tenant escape: restrict network_doctors and doctor_clinic_links RLS
drop policy if exists network_doctors_select_authenticated on public.network_doctors;
drop policy if exists network_doctors_select_own on public.network_doctors;
create policy network_doctors_select_own
  on public.network_doctors
  for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists doctor_clinic_links_write_participant on public.doctor_clinic_links;
drop policy if exists doctor_clinic_links_select_participant on public.doctor_clinic_links;
drop policy if exists doctor_clinic_links_doctor_insert_pending on public.doctor_clinic_links;
drop policy if exists doctor_clinic_links_doctor_update_pending on public.doctor_clinic_links;
drop policy if exists doctor_clinic_links_clinic_manage on public.doctor_clinic_links;

create policy doctor_clinic_links_select_participant
  on public.doctor_clinic_links
  for select
  to authenticated
  using (
    private.is_organization_member(organization_id, 'member')
    or exists (
      select 1 from public.network_doctors nd
      where nd.id = doctor_clinic_links.doctor_id
        and nd.user_id = auth.uid()
    )
  );

create policy doctor_clinic_links_doctor_insert_pending
  on public.doctor_clinic_links
  for insert
  to authenticated
  with check (
    role = 'visiting'
    and status = 'pending'
    and exists (
      select 1 from public.network_doctors nd
      where nd.id = doctor_clinic_links.doctor_id
        and nd.user_id = auth.uid()
    )
  );

create policy doctor_clinic_links_doctor_update_pending
  on public.doctor_clinic_links
  for update
  to authenticated
  using (
    status = 'pending'
    and exists (
      select 1 from public.network_doctors nd
      where nd.id = doctor_clinic_links.doctor_id
        and nd.user_id = auth.uid()
    )
  )
  with check (
    role = 'visiting'
    and status in ('active', 'revoked')
    and exists (
      select 1 from public.network_doctors nd
      where nd.id = doctor_clinic_links.doctor_id
        and nd.user_id = auth.uid()
    )
  );

create policy doctor_clinic_links_clinic_manage
  on public.doctor_clinic_links
  for all
  to authenticated
  using (private.is_organization_member(organization_id, 'owner'))
  with check (private.is_organization_member(organization_id, 'owner'));

-- 3. Lock all overloads of get_doctor_busy_slots to service_role only
do $$
declare
  fn_sig text;
begin
  for fn_sig in
    select p.oid::regprocedure::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'get_doctor_busy_slots'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', fn_sig);
    execute format('grant execute on function %s to service_role', fn_sig);
  end loop;
end $$;

-- 4. Expand clinical-documents private bucket to allow HEIC/HEIF photos cleanly (no public bucket fallback)
update storage.buckets
set allowed_mime_types = array['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']
where id = 'clinical-documents';

-- 5. Daily idempotency ledger for Patient Care App medicine doses, vitals, check-ins & tips
create table if not exists public.patient_daily_actions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.patient_accounts(id) on delete cascade,
  log_date date not null,
  action_type text not null,
  target_id text not null,
  label text,
  created_at timestamptz not null default now(),
  unique (account_id, log_date, action_type, target_id)
);

alter table public.patient_daily_actions
  drop constraint if exists patient_daily_actions_action_type_check;

alter table public.patient_daily_actions
  add constraint patient_daily_actions_action_type_check
  check (action_type in (
    'med_dose', 'med_taken', 'family_checkin',
    'vitals_log', 'daily_checkin', 'daily_tip', 'clinic_referral'
  ));

alter table public.patient_daily_actions enable row level security;

-- 6. Allow patient-triggered clinical tasks & urgent chat/report notification types
alter table public.patient_care_tasks
  alter column created_by drop not null;

alter table public.app_notifications
  drop constraint if exists app_notifications_notification_type_check;

alter table public.app_notifications
  add constraint app_notifications_notification_type_check
  check (notification_type in (
    'task_assigned', 'task_updated', 'team_invitation', 'system',
    'serious_action', 'urgent_clinical_chat', 'record_uploaded'
  ));
