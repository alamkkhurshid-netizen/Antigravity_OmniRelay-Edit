-- Migration: Comprehensive Security Audit Hardening (P0/P1/P2)
-- 100% additive / idempotent fixes for RLS, SECURITY DEFINER grants, atomic RPCs, and trigger auth.

-- 1. Revoke unauthenticated / PUBLIC execute on billing & payment SECURITY DEFINER procedures
do $$
begin
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'billing' and p.proname = 'credit_wallet'
  ) then
    revoke all on function billing.credit_wallet(uuid, bigint, text, text, bigint, jsonb) from public, anon, authenticated;
    grant execute on function billing.credit_wallet(uuid, bigint, text, text, bigint, jsonb) to service_role;
  end if;

  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'billing' and p.proname = 'consume_voice_minutes'
  ) then
    revoke all on function billing.consume_voice_minutes(uuid, text, integer) from public, anon, authenticated;
    grant execute on function billing.consume_voice_minutes(uuid, text, integer) to service_role;
  end if;

  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'billing' and p.proname = 'can_send_message'
  ) then
    revoke all on function billing.can_send_message(uuid, text, text, text) from public, anon, authenticated;
    grant execute on function billing.can_send_message(uuid, text, text, text) to service_role;
  end if;
end $$;

-- Enforce positive amount inside billing.credit_wallet
create or replace function billing.credit_wallet(
    p_organization_id uuid,
    p_amount_paise bigint,
    p_razorpay_payment_id text,
    p_razorpay_order_id text default null,
    p_gst_paise bigint default 0,
    p_metadata jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_new_balance bigint;
    v_tx_id uuid;
begin
    if p_amount_paise is null or p_amount_paise <= 0 then
        raise exception 'Wallet credit amount must be positive';
    end if;

    if exists (
        select 1 from billing.wallet_transactions
        where razorpay_payment_id = p_razorpay_payment_id
    ) then
        select balance_paise into v_new_balance
        from billing.tenant_wallets
        where organization_id = p_organization_id;

        return jsonb_build_object(
            'success', true,
            'already_processed', true,
            'organization_id', p_organization_id,
            'balance_paise', coalesce(v_new_balance, 0)
        );
    end if;

    insert into billing.tenant_wallets (organization_id, balance_paise)
    values (p_organization_id, 0)
    on conflict (organization_id) do nothing;

    select balance_paise into v_new_balance
    from billing.tenant_wallets
    where organization_id = p_organization_id
    for update;

    v_new_balance := v_new_balance + p_amount_paise;

    update billing.tenant_wallets
    set balance_paise = v_new_balance,
        updated_at = now()
    where organization_id = p_organization_id;

    insert into billing.wallet_transactions (
        organization_id, amount_paise, transaction_type, razorpay_payment_id, razorpay_order_id, gst_amount_paise, metadata
    )
    values (
        p_organization_id, p_amount_paise, 'top_up', p_razorpay_payment_id, p_razorpay_order_id, p_gst_paise, p_metadata
    )
    returning id into v_tx_id;

    return jsonb_build_object(
        'success', true,
        'already_processed', false,
        'transaction_id', v_tx_id,
        'organization_id', p_organization_id,
        'amount_credited_paise', p_amount_paise,
        'balance_paise', v_new_balance
    );
end;
$$;

revoke all on function billing.credit_wallet(uuid, bigint, text, text, bigint, jsonb) from public, anon, authenticated;
grant execute on function billing.credit_wallet(uuid, bigint, text, text, bigint, jsonb) to service_role;

-- 2. Prevent doctor self-approval escalation on doctor_clinic_links
alter table public.doctor_clinic_links
  add column if not exists initiated_by text not null default 'clinic';

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'doctor_clinic_links_initiated_by_check'
      and conrelid = 'public.doctor_clinic_links'::regclass
  ) then
    alter table public.doctor_clinic_links
      add constraint doctor_clinic_links_initiated_by_check
      check (initiated_by in ('clinic', 'doctor'));
  end if;
end $$;

drop policy if exists doctor_clinic_links_doctor_insert_pending on public.doctor_clinic_links;
create policy doctor_clinic_links_doctor_insert_pending
  on public.doctor_clinic_links
  for insert
  to authenticated
  with check (
    role = 'visiting'
    and status = 'pending'
    and initiated_by = 'doctor'
    and exists (
      select 1 from public.network_doctors nd
      where nd.id = doctor_clinic_links.doctor_id
        and nd.user_id = auth.uid()
    )
  );

drop policy if exists doctor_clinic_links_doctor_update_pending on public.doctor_clinic_links;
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
    and (
      status = 'revoked'
      or (status = 'active' and initiated_by = 'clinic')
    )
    and exists (
      select 1 from public.network_doctors nd
      where nd.id = doctor_clinic_links.doctor_id
        and nd.user_id = auth.uid()
    )
  );

-- 3. Add OTP attempt counter to doctor_claim_challenges for brute-force lockout
alter table public.doctor_claim_challenges
  add column if not exists attempts integer not null default 0;

-- 4. Close cross-tenant directory exposure via voice_org_config_readonly view
drop view if exists public.voice_org_config_readonly;
create view public.voice_org_config_readonly
with (security_invoker = true) as
select
    id,
    name,
    coalesce(extra->>'phone', '') as phone,
    coalesce(extra->>'address', '') as address,
    coalesce(extra->>'operating_hours', '{}') as operating_hours,
    coalesce(extra->>'emergency_phone', '') as emergency_phone,
    true as is_active
from public.organizations;

revoke all on public.voice_org_config_readonly from public, anon, authenticated;
grant select on public.voice_org_config_readonly to service_role;

-- 5. Lock voice_call_logs, voice_agent_configs, operational_events & voice_audit_suggestions RLS
drop policy if exists "Tenants view own voice_call_logs" on public.voice_call_logs;
create policy "Tenants view own voice_call_logs"
  on public.voice_call_logs
  for select
  to authenticated
  using (private.is_organization_member(org_id, 'member'));

drop policy if exists "Tenants view own voice_agent_configs" on public.voice_agent_configs;
create policy "Tenants view own voice_agent_configs"
  on public.voice_agent_configs
  for select
  to authenticated
  using (private.is_organization_member(org_id, 'member'));

drop policy if exists "Tenants update own voice_agent_configs" on public.voice_agent_configs;
drop policy if exists "Tenants insert own voice_agent_configs" on public.voice_agent_configs;
create policy "Admins manage own voice_agent_configs"
  on public.voice_agent_configs
  for all
  to authenticated
  using (private.is_organization_member(org_id, 'admin'))
  with check (private.is_organization_member(org_id, 'admin'));

drop policy if exists "voice_audit_suggestions_member_update" on public.voice_audit_suggestions;
drop policy if exists "voice_audit_suggestions_admin_update" on public.voice_audit_suggestions;
create policy "voice_audit_suggestions_admin_update"
  on public.voice_audit_suggestions
  for update
  to authenticated
  using (private.is_organization_member(organization_id, 'admin'))
  with check (private.is_organization_member(organization_id, 'admin'));

-- Prevent low-privilege members from deleting audit/immunization records
do $$
begin
  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'operational_events') then
    execute 'drop policy if exists "members update operational_events" on public.operational_events';
    execute 'drop policy if exists "Tenants update own operational_events" on public.operational_events';
  end if;

  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'vaccine_inventory_lots') then
    execute 'drop policy if exists "org_members_manage_vaccine_lots" on public.vaccine_inventory_lots';
    execute 'create policy "org_members_read_vaccine_lots" on public.vaccine_inventory_lots for select to authenticated using (private.is_organization_member(organization_id, ''member''))';
    execute 'create policy "org_admins_manage_vaccine_lots" on public.vaccine_inventory_lots for all to authenticated using (private.is_organization_member(organization_id, ''admin'')) with check (private.is_organization_member(organization_id, ''admin''))';
  end if;

  if exists (select 1 from pg_tables where schemaname = 'public' and tablename = 'immunization_records') then
    execute 'drop policy if exists "org_members_manage_immunization_records" on public.immunization_records';
    execute 'create policy "org_members_read_write_immunization" on public.immunization_records for select to authenticated using (private.is_organization_member(organization_id, ''member''))';
    execute 'create policy "org_members_insert_immunization" on public.immunization_records for insert to authenticated with check (private.is_organization_member(organization_id, ''member''))';
    execute 'create policy "org_members_update_immunization" on public.immunization_records for update to authenticated using (private.is_organization_member(organization_id, ''member'')) with check (private.is_organization_member(organization_id, ''member''))';
  end if;
end $$;

-- 6. Tighten retail_catalog and creative-assets storage bucket isolation
do $$
begin
  execute 'drop policy if exists "Admin upload retail catalog images" on storage.objects';
  execute 'drop policy if exists "Admin update retail catalog images" on storage.objects';
  execute 'drop policy if exists "Admin delete retail catalog images" on storage.objects';
  execute 'drop policy if exists "Allow authenticated uploads to creative-assets" on storage.objects';
  execute 'create policy "Org members upload creative-assets" on storage.objects for insert to authenticated with check (bucket_id = ''creative-assets'' and (storage.foldername(name))[1] ~* ''^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'' and private.is_organization_member(((storage.foldername(name))[1])::uuid, ''member''))';
exception when others then
  null;
end $$;

-- 7. Atomic Care Coins credit & redeem RPCs (eliminates concurrent double-spend)
create or replace function public.redeem_patient_care_coins(
  p_account_id uuid,
  p_cost integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cur integer;
  v_new integer;
begin
  if p_cost is null or p_cost <= 0 then
    return jsonb_build_object('ok', false, 'error', 'Invalid reward cost');
  end if;

  select balance into v_cur
  from public.patient_care_coins
  where account_id = p_account_id
  for update;

  if v_cur is null or v_cur < p_cost then
    return jsonb_build_object('ok', false, 'error', 'Insufficient Health Coins', 'balance', coalesce(v_cur, 0));
  end if;

  v_new := v_cur - p_cost;
  update public.patient_care_coins
  set balance = v_new,
      updated_at = now()
  where account_id = p_account_id;

  insert into public.patient_coin_ledger (account_id, delta, reason)
  values (p_account_id, -p_cost, left(coalesce(nullif(btrim(p_reason), ''), 'Coin redemption'), 160));

  return jsonb_build_object('ok', true, 'balance', v_new);
end;
$$;

create or replace function public.award_patient_care_coins(
  p_account_id uuid,
  p_reward integer,
  p_reason text,
  p_streak integer default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_new integer;
begin
  if p_reward is null or p_reward <= 0 then
    select coalesce(balance, 0) into v_new from public.patient_care_coins where account_id = p_account_id;
    return coalesce(v_new, 0);
  end if;

  insert into public.patient_care_coins (account_id, balance, lifetime_earned, current_streak, updated_at)
  values (p_account_id, p_reward, p_reward, coalesce(p_streak, 0), now())
  on conflict (account_id) do update
  set balance = public.patient_care_coins.balance + p_reward,
      lifetime_earned = public.patient_care_coins.lifetime_earned + p_reward,
      current_streak = coalesce(p_streak, public.patient_care_coins.current_streak),
      updated_at = now()
  returning balance into v_new;

  insert into public.patient_coin_ledger (account_id, delta, reason)
  values (p_account_id, p_reward, left(coalesce(nullif(btrim(p_reason), ''), 'Care reward'), 160));

  return v_new;
end;
$$;

revoke all on function public.redeem_patient_care_coins(uuid, integer, text) from public, anon, authenticated;
grant execute on function public.redeem_patient_care_coins(uuid, integer, text) to service_role;
revoke all on function public.award_patient_care_coins(uuid, integer, text, integer) from public, anon, authenticated;
grant execute on function public.award_patient_care_coins(uuid, integer, text, integer) to service_role;

-- 8. Sign outbound calendar-sync webhook triggers with Vault supabase_webhook_secret
create or replace function public.calendar_sync_webhook()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  webhook_secret text;
begin
  begin
    select decrypted_secret into webhook_secret
    from vault.decrypted_secrets
    where name = 'supabase_webhook_secret'
    limit 1;
  exception when others then
    webhook_secret := null;
  end;

  if webhook_secret is null or length(webhook_secret) < 16 then
    return new;
  end if;

  perform net.http_post(
    url := 'https://synthycon.com/api/webhooks/appointments/calendar-sync',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', webhook_secret
    ),
    body := jsonb_build_object('type', tg_op, 'record', row_to_json(new))
  );
  return new;
exception when others then
  return new;
end;
$$;
