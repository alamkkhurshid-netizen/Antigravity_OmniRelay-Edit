-- Gate 2 A1: Care Pass AI Voice Reminders SQL Hardening (expand-only)
-- Preserves all existing RPC signatures and existing table rows.
-- Verified against live schemas and live RPC definitions before authoring.

-- 1. Widen patient_ai_voice_call_runs status check constraint
ALTER TABLE public.patient_ai_voice_call_runs
  DROP CONSTRAINT IF EXISTS patient_ai_voice_call_runs_status_check;

ALTER TABLE public.patient_ai_voice_call_runs
  ADD CONSTRAINT patient_ai_voice_call_runs_status_check
  CHECK (
    status = ANY (ARRAY[
      'scheduled'::text,
      'dialing'::text,
      'answered'::text,
      'confirmed'::text,
      'snoozed'::text,
      'missed'::text,
      'opted_out'::text,
      'skipped_confirmed'::text,
      'skipped_low_balance'::text,
      'skipped_expired'::text,
      'skipped_inactive'::text,
      'skipped_opted_out'::text,
      'skipped_trai_window'::text,
      'skipped_daily_cap'::text,
      'dry_run'::text,
      'failed'::text
    ])
  );

-- 2. Expand-only columns on reminders and call runs
ALTER TABLE public.patient_ai_voice_reminders
  ADD COLUMN IF NOT EXISTS schedule_date date,
  ADD COLUMN IF NOT EXISTS idempotency_key text,
  ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

ALTER TABLE public.patient_ai_voice_call_runs
  ADD COLUMN IF NOT EXISTS is_test boolean NOT NULL DEFAULT false;

-- 3. Partial unique index to block duplicate reminder creation via idempotency_key
CREATE UNIQUE INDEX IF NOT EXISTS idx_patient_voice_reminders_idemp
  ON public.patient_ai_voice_reminders (account_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

-- 4. Harden debit_patient_voice_call_run (exact live signature preserved)
CREATE OR REPLACE FUNCTION public.debit_patient_voice_call_run(
  p_call_run_id uuid,
  p_duration_seconds integer,
  p_dtmf_or_intent text,
  p_final_status text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_run public.patient_ai_voice_call_runs%rowtype;
  v_rem public.patient_ai_voice_reminders%rowtype;
  v_wallet public.patient_voice_wallets%rowtype;
  v_pulses integer := 0;
  v_pulse_rate integer := 200;
  v_cost integer := 0;
  v_new_balance integer := 0;
  v_call2_at timestamptz;
  v_should_bill boolean := false;
  v_effective_status text := p_final_status;
  v_low_alert_triggered boolean := false;
begin
  select * into v_run from public.patient_ai_voice_call_runs where id = p_call_run_id for update;
  if v_run.id is null then raise exception 'Call run not found'; end if;

  select * into v_rem from public.patient_ai_voice_reminders where id = v_run.reminder_id;
  select * into v_wallet from public.patient_voice_wallets where account_id = v_run.account_id for update;

  -- Separate billing finalization from outcome status (handles out-of-order outcome + call.completed webhooks)
  v_should_bill := (
    v_run.billed_at IS NULL
    AND v_run.billed_paise = 0
    AND coalesce(p_duration_seconds, 0) > 0
    AND p_final_status IN ('answered', 'confirmed', 'snoozed')
    AND v_wallet.account_id IS NOT NULL
  );

  if v_should_bill then
    v_pulses := greatest(1, ceil(p_duration_seconds::numeric / 30.0)::integer);
    v_pulse_rate := ceil(v_wallet.active_rate_per_min_paise::numeric / 2.0)::integer;
    v_cost := least(v_wallet.balance_paise, v_pulses * v_pulse_rate);

    update public.patient_voice_wallets
    set balance_paise = balance_paise - v_cost,
        total_calls_completed = total_calls_completed + CASE WHEN v_cost > 0 THEN 1 ELSE 0 END,
        low_balance_alerted_at = CASE
          WHEN (balance_paise - v_cost) <= greatest(v_pulse_rate * 2, 1000) AND low_balance_alerted_at IS NULL THEN now()
          ELSE low_balance_alerted_at
        END,
        updated_at = now()
    where account_id = v_run.account_id
    returning balance_paise into v_new_balance;

    v_low_alert_triggered := (v_new_balance <= greatest(v_pulse_rate * 2, 1000) AND v_wallet.low_balance_alerted_at IS NULL);

    if v_cost > 0 then
      insert into public.patient_voice_wallet_transactions(
        account_id, tx_type, amount_paise, call_run_id, status, metadata
      ) values (
        v_run.account_id,
        'call_debit',
        -v_cost,
        v_run.id,
        'completed',
        jsonb_build_object(
          'call_stage', v_run.call_stage,
          'duration_seconds', p_duration_seconds,
          'pulses', v_pulses,
          'pulse_rate_paise', v_pulse_rate
        )
      )
      on conflict (call_run_id, tx_type) where call_run_id is not null and tx_type = 'call_debit' do nothing;
    end if;
  else
    v_new_balance := coalesce(v_wallet.balance_paise, 0);
    v_pulses := coalesce(v_run.billed_pulses, 0);
    v_cost := coalesce(v_run.billed_paise, 0);
  end if;

  -- Preserve terminal outcomes (confirmed, snoozed, opted_out) against late answered/missed/failed downgrades
  if v_run.status in ('confirmed', 'snoozed') and p_final_status in ('answered', 'missed', 'failed') then
    v_effective_status := v_run.status;
  elsif v_run.status = 'opted_out' and p_final_status in ('answered', 'missed', 'failed') then
    v_effective_status := v_run.status;
  end if;

  update public.patient_ai_voice_call_runs
  set status = v_effective_status,
      duration_seconds = greatest(coalesce(duration_seconds, 0), greatest(0, coalesce(p_duration_seconds, 0))),
      billed_pulses = CASE WHEN v_should_bill THEN v_pulses ELSE billed_pulses END,
      billed_paise = CASE WHEN v_should_bill THEN v_cost ELSE billed_paise END,
      billed_at = CASE WHEN v_should_bill THEN now() ELSE billed_at END,
      dtmf_or_intent = coalesce(nullif(trim(coalesce(p_dtmf_or_intent, '')), ''), dtmf_or_intent),
      updated_at = now()
  where id = v_run.id;

  if v_effective_status = 'confirmed' and v_run.status <> 'confirmed' and v_rem.id is not null then
    update public.patient_ai_voice_reminders
    set streak_count = streak_count + 1,
        updated_at = now()
    where id = v_rem.id;
  end if;

  -- If opted out, cancel any already-scheduled Call 2 for this reminder/run_date
  if v_effective_status = 'opted_out' and v_rem.id is not null then
    update public.patient_ai_voice_call_runs
    set status = 'skipped_opted_out', updated_at = now()
    where reminder_id = v_rem.id and call_stage = 2 and status = 'scheduled';
  end if;

  -- Schedule Call 2 only for non-test Call 1 runs when enabled and not failed/opted_out/skipped
  if v_run.call_stage = 1
     and coalesce(v_run.is_test, false) = false
     and v_rem.id is not null
     and v_rem.call_2_enabled
     and v_effective_status not in (
       'failed',
       'opted_out',
       'skipped_confirmed',
       'skipped_low_balance',
       'skipped_expired',
       'skipped_inactive',
       'skipped_opted_out',
       'skipped_trai_window',
       'skipped_daily_cap',
       'dry_run'
     ) then
    if v_effective_status = 'confirmed' and v_rem.call_2_mode <> 'always_confirm' then
      update public.patient_ai_voice_call_runs
      set status = 'skipped_confirmed', updated_at = now()
      where reminder_id = v_rem.id and run_date = v_run.run_date and call_stage = 2 and status = 'scheduled';

      insert into public.patient_ai_voice_call_runs(
        reminder_id, account_id, run_date, call_stage, scheduled_for, status
      ) values (
        v_rem.id, v_rem.account_id, v_run.run_date, 2, now(), 'skipped_confirmed'
      )
      on conflict (reminder_id, run_date, call_stage) do nothing;
    elsif v_rem.call_2_mode = 'always_confirm' or v_effective_status <> 'confirmed' then
      v_call2_at := now() + make_interval(mins => v_rem.call_2_delay_minutes);
      insert into public.patient_ai_voice_call_runs(
        reminder_id, account_id, run_date, call_stage, scheduled_for, status
      ) values (
        v_rem.id, v_rem.account_id, v_run.run_date, 2, v_call2_at, 'scheduled'
      )
      on conflict (reminder_id, run_date, call_stage) do nothing;
    end if;
  end if;

  return jsonb_build_object(
    'status', v_effective_status,
    'billed_paise', v_cost,
    'billed_pulses', v_pulses,
    'balance_paise', v_new_balance,
    'low_balance_alert_triggered', v_low_alert_triggered,
    'account_id', v_run.account_id
  );
end;
$function$;

-- 5. Restore least() rate preservation in credit_patient_voice_wallet (exact live signature preserved)
CREATE OR REPLACE FUNCTION public.credit_patient_voice_wallet(
  p_provider_order_id text,
  p_provider_payment_id text
)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_tx public.patient_voice_wallet_transactions%rowtype;
  v_wallet public.patient_voice_wallets%rowtype;
  v_rate integer := 399;
begin
  select * into v_tx
  from public.patient_voice_wallet_transactions
  where provider_order_id = p_provider_order_id
  for update;

  if v_tx.id is null then raise exception 'Wallet recharge order not found'; end if;
  if v_tx.status = 'completed' then
    if coalesce(v_tx.provider_payment_id, '') <> p_provider_payment_id then
      raise exception 'Payment reference mismatch';
    end if;
    select * into v_wallet from public.patient_voice_wallets where account_id = v_tx.account_id;
    return jsonb_build_object('status', 'completed', 'balance_paise', coalesce(v_wallet.balance_paise, 0));
  end if;
  if v_tx.status <> 'pending' then raise exception 'Recharge order is not payable'; end if;

  v_rate := case
    when v_tx.pack_id = 'power_499' then 285
    when v_tx.pack_id = 'habit_249' then 332
    else 399
  end;

  perform public.ensure_patient_voice_wallet(v_tx.account_id, false);

  update public.patient_voice_wallet_transactions
  set status = 'completed',
      provider_payment_id = p_provider_payment_id
  where id = v_tx.id;

  update public.patient_voice_wallets
  set balance_paise = balance_paise + v_tx.amount_paise,
      active_rate_per_min_paise = least(active_rate_per_min_paise, v_rate),
      total_recharged_paise = total_recharged_paise + v_tx.amount_paise,
      low_balance_alerted_at = null,
      updated_at = now()
  where account_id = v_tx.account_id
  returning * into v_wallet;

  return jsonb_build_object(
    'status', 'completed',
    'balance_paise', v_wallet.balance_paise,
    'active_rate_per_min_paise', v_wallet.active_rate_per_min_paise
  );
end;
$function$;
