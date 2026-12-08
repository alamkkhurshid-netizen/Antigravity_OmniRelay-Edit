-- Phase 1: Auto-provisioned DOC-IDs (unclaimed/claimed), phone deduplication,
-- owner/primary doctor auto-minting in complete_workspace_onboarding, and OTP claim table.

-- 1. Add claim_status & email to network_doctors + phone_e164 unique deduplication index
alter table public.network_doctors
  add column if not exists claim_status text not null default 'claimed'
    check (claim_status in ('unclaimed', 'claimed')),
  add column if not exists email text;

update public.network_doctors
   set claim_status = case when user_id is null then 'unclaimed' else 'claimed' end;

create unique index if not exists idx_network_doctors_phone_unique
  on public.network_doctors (phone_e164)
  where phone_e164 is not null and btrim(phone_e164) <> '';

-- 2. Verification challenges for claiming an unclaimed DOC-ID
create table if not exists public.doctor_claim_challenges (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.network_doctors(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  otp_code text not null,
  expires_at timestamptz not null default (now() + interval '15 minutes'),
  verified_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.doctor_claim_challenges enable row level security;

-- 3. Update complete_workspace_onboarding to auto-mint DOC-ID for the primary/owner doctor
drop function if exists public.complete_workspace_onboarding(text, text, integer, text, text, text, text);

create or replace function public.complete_workspace_onboarding(
  p_business_name text,
  p_business_category text,
  p_location_count integer default 1,
  p_timezone text default 'Asia/Kolkata',
  p_clinic_mode text default null,
  p_primary_provider_name text default null,
  p_subscription_tier text default 'standard',
  p_is_practicing_doctor boolean default true,
  p_doctor_specialty text default 'General Medicine',
  p_doctor_phone text default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_organization_id uuid;
  normalized_location_count integer;
  normalized_provider_name text;
  normalized_clinic_mode text;
  normalized_phone text;
  current_user_id uuid;
  v_resource_id uuid;
  v_doctor_id uuid;
begin
  current_user_id := (select auth.uid());
  if current_user_id is null then
    raise exception 'Authentication required';
  end if;

  -- Enforce single-profile invariant: one email/user account = one business profile
  if exists (
    select 1 from public.agents
    where user_id = current_user_id and not ai
  ) then
    raise exception 'This account is already bound to an existing business profile. Each user account is strictly limited to one clinic profile.';
  end if;

  if length(trim(p_business_name)) < 2 then
    raise exception 'Business name must contain at least 2 characters';
  end if;

  if p_business_category not in ('Healthcare', 'Retail & e-commerce') then
    raise exception 'Only Healthcare and Retail businesses are permitted to provision this CRM system.';
  end if;

  if p_subscription_tier not in ('standard', 'premium') then
    raise exception 'Invalid subscription tier selected.';
  end if;

  normalized_location_count := greatest(1, least(coalesce(p_location_count, 1), 5));

  new_organization_id := gen_random_uuid();
  insert into public.organizations (id, name, subscription_tier, extra)
  values (
    new_organization_id,
    trim(p_business_name),
    p_subscription_tier,
    jsonb_build_object(
      'business_category', p_business_category,
      'location_count', normalized_location_count,
      'timezone', coalesce(nullif(trim(p_timezone), ''), 'Asia/Kolkata'),
      'onboarding_version', 7,
      'onboarding_status', 'completed'
    )
  );

  if p_business_category = 'Healthcare' then
    normalized_clinic_mode := coalesce(nullif(trim(p_clinic_mode), ''), 'solo_practitioner');
    if normalized_clinic_mode not in ('solo_practitioner','multi_doctor_clinic','diagnostic_centre') then
      raise exception 'Unsupported clinic operating model';
    end if;

    normalized_provider_name := nullif(trim(p_primary_provider_name), '');
    if length(coalesce(normalized_provider_name, '')) < 2 then
      raise exception 'Enter the first doctor''s full name';
    end if;

    update public.booking_resources
    set name = normalized_provider_name, updated_at = now()
    where organization_id = new_organization_id and name = 'Primary provider';

    update public.onboarding_profiles
    set clinic_mode = normalized_clinic_mode, updated_at = now()
    where organization_id = new_organization_id;

    select id into v_resource_id
    from public.booking_resources
    where organization_id = new_organization_id
    order by created_at asc
    limit 1;

    normalized_phone := nullif(regexp_replace(coalesce(p_doctor_phone, ''), '[^0-9+]', '', 'g'), '');

    -- Auto-mint DOC-ID for the primary doctor (claimed if practicing owner, unclaimed if added by clinic admin)
    if p_is_practicing_doctor then
      select id into v_doctor_id
      from public.network_doctors
      where user_id = current_user_id
      limit 1;

      if v_doctor_id is null and normalized_phone is not null then
        select id into v_doctor_id
        from public.network_doctors
        where phone_e164 = normalized_phone
        limit 1;
      end if;

      if v_doctor_id is null then
        insert into public.network_doctors (user_id, doc_code, full_name, specialty, phone_e164, claim_status)
        values (
          current_user_id,
          '',
          normalized_provider_name,
          coalesce(nullif(trim(p_doctor_specialty), ''), 'General Medicine'),
          normalized_phone,
          'claimed'
        )
        returning id into v_doctor_id;
      else
        update public.network_doctors
        set user_id = coalesce(user_id, current_user_id),
            claim_status = 'claimed',
            updated_at = now()
        where id = v_doctor_id;
      end if;

      insert into public.doctor_clinic_links (doctor_id, organization_id, resource_id, role, status, payment_mode)
      values (v_doctor_id, new_organization_id, v_resource_id, 'owner', 'active', 'online_and_offline')
      on conflict (doctor_id, organization_id) do update
        set resource_id = coalesce(public.doctor_clinic_links.resource_id, excluded.resource_id),
            role = 'owner',
            status = 'active',
            payment_mode = 'online_and_offline',
            updated_at = now();
    else
      if normalized_phone is not null then
        select id into v_doctor_id
        from public.network_doctors
        where phone_e164 = normalized_phone
        limit 1;
      end if;

      if v_doctor_id is null then
        insert into public.network_doctors (user_id, doc_code, full_name, specialty, phone_e164, claim_status)
        values (
          null,
          '',
          normalized_provider_name,
          coalesce(nullif(trim(p_doctor_specialty), ''), 'General Medicine'),
          normalized_phone,
          'unclaimed'
        )
        returning id into v_doctor_id;
      end if;

      insert into public.doctor_clinic_links (doctor_id, organization_id, resource_id, role, status, payment_mode)
      values (v_doctor_id, new_organization_id, v_resource_id, 'visiting', 'active', 'pay_at_clinic')
      on conflict (doctor_id, organization_id) do update
        set resource_id = coalesce(public.doctor_clinic_links.resource_id, excluded.resource_id),
            updated_at = now();
    end if;
  end if;

  return new_organization_id;
end;
$$;
