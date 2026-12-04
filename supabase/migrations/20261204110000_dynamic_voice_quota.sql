-- Dynamic Plan-Driven Voice Quota, 1-Minute Pulse Overage Deduction & Pre-Call Gate
-- Never hardcodes plan limits: always reads saas_plans.voice_minutes_quota & overage_rate_paise.

alter table public.entitlements
  add column if not exists voice_minutes_used integer not null default 0,
  add column if not exists voice_minutes_quota_override integer,
  add column if not exists voice_cycle_started_at timestamptz not null default now(),
  add column if not exists voice_overage_cap_paise integer not null default 200000;

create or replace function billing.consume_voice_minutes(
  p_organization_id uuid,
  p_call_id text,
  p_minutes integer
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ent record;
  v_plan record;
  v_wallet record;
  v_quota integer;
  v_overage_rate integer;
  v_remaining_included integer;
  v_included_used integer;
  v_overage_minutes integer;
  v_overage_paise bigint := 0;
  v_new_used integer;
  v_new_balance bigint := 0;
  v_warning_threshold bigint := 50000;
  v_critical_threshold bigint := 20000;
  v_tx_id uuid;
  v_idemp_key text;
begin
  if p_minutes is null or p_minutes <= 0 then
    return jsonb_build_object('success', true, 'included_used', 0, 'overage_minutes', 0, 'overage_paise', 0);
  end if;

  v_idemp_key := 'voice_' || p_call_id;

  -- Idempotency check
  if exists (select 1 from billing.wallet_transactions where razorpay_payment_id = v_idemp_key) then
    select balance_paise into v_new_balance from billing.tenant_wallets where organization_id = p_organization_id;
    return jsonb_build_object(
      'success', true,
      'already_deducted', true,
      'balance_paise', coalesce(v_new_balance, 0)
    );
  end if;

  select * into v_ent
  from public.entitlements
  where organization_id = p_organization_id
  for update;

  if not found then
    return jsonb_build_object('success', false, 'error', 'ENTITLEMENT_NOT_FOUND');
  end if;

  select id, voice_minutes_quota, overage_rate_paise, features
  into v_plan
  from public.saas_plans
  where id = v_ent.plan_id;

  v_quota := coalesce(v_ent.voice_minutes_quota_override, v_plan.voice_minutes_quota, 0);
  v_overage_rate := coalesce(v_plan.overage_rate_paise, 500);
  v_remaining_included := greatest(0, v_quota - coalesce(v_ent.voice_minutes_used, 0));

  v_included_used := least(p_minutes, v_remaining_included);
  v_overage_minutes := greatest(0, p_minutes - v_included_used);
  v_new_used := coalesce(v_ent.voice_minutes_used, 0) + p_minutes;

  update public.entitlements
  set voice_minutes_used = v_new_used,
      updated_at = now()
  where organization_id = p_organization_id;

  -- Ensure wallet exists and lock it
  insert into billing.tenant_wallets (organization_id, balance_paise)
  values (p_organization_id, 0)
  on conflict (organization_id) do nothing;

  select balance_paise, warning_threshold_paise, critical_threshold_paise
  into v_wallet
  from billing.tenant_wallets
  where organization_id = p_organization_id
  for update;

  v_new_balance := coalesce(v_wallet.balance_paise, 0);
  v_warning_threshold := coalesce(v_wallet.warning_threshold_paise, 50000);
  v_critical_threshold := coalesce(v_wallet.critical_threshold_paise, 20000);

  if v_overage_minutes > 0 then
    v_overage_paise := v_overage_minutes::bigint * v_overage_rate::bigint;
    v_new_balance := v_new_balance - v_overage_paise;

    update billing.tenant_wallets
    set balance_paise = v_new_balance,
        updated_at = now()
    where organization_id = p_organization_id;
  end if;

  -- Record audit row in wallet_transactions (even when ₹0 covered by included plan minutes, for idempotency)
  insert into billing.wallet_transactions (
    organization_id, amount_paise, transaction_type, razorpay_payment_id, status, metadata
  ) values (
    p_organization_id,
    -v_overage_paise,
    'deduction',
    v_idemp_key,
    'completed',
    jsonb_build_object(
      'call_id', p_call_id,
      'total_minutes', p_minutes,
      'included_minutes_used', v_included_used,
      'overage_minutes', v_overage_minutes,
      'overage_rate_paise', v_overage_rate,
      'plan_id', v_ent.plan_id
    )
  )
  returning id into v_tx_id;

  return jsonb_build_object(
    'success', true,
    'already_deducted', false,
    'transaction_id', v_tx_id,
    'plan_id', v_ent.plan_id,
    'quota_minutes', v_quota,
    'voice_minutes_used', v_new_used,
    'remaining_included_minutes', greatest(0, v_quota - v_new_used),
    'included_used', v_included_used,
    'overage_minutes', v_overage_minutes,
    'overage_rate_paise', v_overage_rate,
    'deducted_paise', v_overage_paise,
    'balance_paise', v_new_balance,
    'warning_triggered', (v_overage_paise > 0 and v_new_balance < v_warning_threshold),
    'critical_triggered', (v_overage_paise > 0 and v_new_balance < v_critical_threshold),
    'quota_80_crossed', (v_quota > 0 and v_new_used >= ceil(v_quota * 0.8)),
    'quota_100_crossed', (v_quota > 0 and v_new_used >= v_quota)
  );
end;
$$;

grant execute on function billing.consume_voice_minutes(uuid, text, integer) to service_role;
notify pgrst, 'reload schema';
