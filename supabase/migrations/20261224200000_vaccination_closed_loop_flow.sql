-- Closed-Loop Vaccination & Immunization Flow (Additive, Zero-Breakage Migration)
-- Connects Family Members <-> Immunization Records <-> Appointments <-> Automated Reminders
-- Parent-first lock order prevents FK lock-upgrade deadlocks against live traffic.

-- 1. Family member DOB & lightweight Maternal OB-GYN tracking
alter table public.patient_family_members
  add column if not exists date_of_birth date,
  add column if not exists is_pregnant boolean not null default false,
  add column if not exists pregnancy_lmp date;

-- 2. Appointment link to due vaccine milestones & family member (altered before immunization_records FK)
alter table public.appointments
  add column if not exists family_member_id uuid references public.patient_family_members(id) on delete set null,
  add column if not exists immunization_record_ids uuid[],
  add column if not exists visit_category text not null default 'consultation';

-- 3. Follow-up reminder tracking for automated vaccination WhatsApp cadence
alter table public.patient_followups
  add column if not exists family_member_id uuid references public.patient_family_members(id) on delete set null,
  add column if not exists last_notified_at timestamptz;

-- 4. Immunization record doctor attribution, booked appointment link, pre-screen answers, & maternal schedule source
alter table public.immunization_records
  add column if not exists recommended_by_doctor_id uuid,
  add column if not exists recommended_by_doctor_name text,
  add column if not exists booking_appointment_id uuid references public.appointments(id) on delete set null,
  add column if not exists pre_screen_notes jsonb;

alter table public.immunization_records
  drop constraint if exists immunization_records_schedule_source_check;

alter table public.immunization_records
  add constraint immunization_records_schedule_source_check
  check (schedule_source in ('iap_2026', 'uip_india', 'maternal_obgyn', 'adult_travel', 'solo_quick', 'camp'));

create index if not exists idx_immunization_records_family_member
  on public.immunization_records (family_member_id, due_date asc)
  where family_member_id is not null;

create index if not exists idx_immunization_records_booking_appt
  on public.immunization_records (booking_appointment_id)
  where booking_appointment_id is not null;

-- 5. Atomic cold-chain batch lot dose deduction RPC (eliminates race conditions + checks expiry)
create or replace function public.consume_vaccine_lot_dose(
  p_organization_id uuid,
  p_lot_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_lot record;
  v_today date;
begin
  if auth.role() <> 'service_role' and not private.is_organization_member(p_organization_id, 'member') then
    return jsonb_build_object('ok', false, 'error', 'Unauthorized clinic access');
  end if;

  v_today := (now() at time zone 'Asia/Kolkata')::date;

  select id, vaccine_name, brand_name, batch_lot_number, expiry_date, doses_remaining
  into v_lot
  from public.vaccine_inventory_lots
  where id = p_lot_id
    and organization_id = p_organization_id
    and active = true
  for update;

  if v_lot.id is null then
    return jsonb_build_object('ok', false, 'error', 'Selected vaccine batch lot not found.');
  end if;

  if v_lot.expiry_date is not null and v_lot.expiry_date < v_today then
    return jsonb_build_object(
      'ok', false,
      'error', format('Safety Block: Batch Lot %s expired on %s. Please select a valid non-expired batch.', v_lot.batch_lot_number, v_lot.expiry_date)
    );
  end if;

  if coalesce(v_lot.doses_remaining, 0) <= 0 then
    return jsonb_build_object(
      'ok', false,
      'error', format('Batch Lot %s has 0 remaining doses.', v_lot.batch_lot_number)
    );
  end if;

  update public.vaccine_inventory_lots
  set doses_remaining = doses_remaining - 1,
      updated_at = now()
  where id = v_lot.id
    and organization_id = p_organization_id;

  return jsonb_build_object(
    'ok', true,
    'lot_id', v_lot.id,
    'brand_name', v_lot.brand_name,
    'batch_lot_number', v_lot.batch_lot_number,
    'expiry_date', v_lot.expiry_date,
    'doses_remaining', v_lot.doses_remaining - 1
  );
end;
$$;

revoke all on function public.consume_vaccine_lot_dose(uuid, uuid) from public, anon;
grant execute on function public.consume_vaccine_lot_dose(uuid, uuid) to authenticated, service_role;
