-- Patient App Personalized AI Voice Reminder Calls, 2-Call Confirmation Runs & Rechargeable Prepaid Wallet

CREATE TABLE IF NOT EXISTS public.patient_voice_wallets (
  account_id uuid PRIMARY KEY REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  balance_paise integer NOT NULL DEFAULT 0 CHECK (balance_paise >= 0),
  active_rate_per_min_paise integer NOT NULL DEFAULT 399 CHECK (active_rate_per_min_paise BETWEEN 100 AND 1000),
  trial_bonus_granted boolean NOT NULL DEFAULT false,
  total_recharged_paise integer NOT NULL DEFAULT 0,
  total_calls_completed integer NOT NULL DEFAULT 0,
  low_balance_alerted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.patient_voice_wallet_transactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  tx_type text NOT NULL CHECK (tx_type IN ('welcome_bonus', 'recharge', 'call_debit', 'refund', 'adjustment')),
  amount_paise integer NOT NULL,
  gst_amount_paise integer NOT NULL DEFAULT 0,
  total_paid_paise integer NOT NULL DEFAULT 0,
  pack_id text,
  provider_order_id text UNIQUE,
  provider_payment_id text,
  call_run_id uuid,
  status text NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed')),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_voice_wallet_tx_account
  ON public.patient_voice_wallet_transactions(account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.patient_ai_voice_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  caller_display_name text NOT NULL,
  title text NOT NULL,
  category text NOT NULL DEFAULT 'workout'
    CHECK (category IN ('wakeup', 'workout', 'medicine', 'work_focus', 'custom')),
  tone_style text NOT NULL DEFAULT 'high_energy_coach'
    CHECK (tone_style IN ('high_energy_coach', 'calm_caregiver', 'crisp_assistant')),
  template_id text DEFAULT 'custom',
  custom_script text NOT NULL,
  schedule_time text NOT NULL CHECK (schedule_time ~ '^([01]\d|2[0-3]):[0-5]\d$'),
  days_of_week integer[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}',
  timezone text NOT NULL DEFAULT 'Asia/Kolkata',
  call_2_enabled boolean NOT NULL DEFAULT true,
  call_2_mode text NOT NULL DEFAULT 'always_confirm'
    CHECK (call_2_mode IN ('always_confirm', 'retry_if_unconfirmed')),
  call_2_delay_minutes integer NOT NULL DEFAULT 15 CHECK (call_2_delay_minutes BETWEEN 5 AND 120),
  opt_in_consent_at timestamptz NOT NULL DEFAULT now(),
  opt_in_ip text,
  active boolean NOT NULL DEFAULT true,
  last_triggered_date date,
  streak_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_ai_voice_reminders_active_time
  ON public.patient_ai_voice_reminders(active, schedule_time);
CREATE INDEX IF NOT EXISTS idx_patient_ai_voice_reminders_account
  ON public.patient_ai_voice_reminders(account_id, active);

CREATE TABLE IF NOT EXISTS public.patient_ai_voice_call_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reminder_id uuid NOT NULL REFERENCES public.patient_ai_voice_reminders(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  run_date date NOT NULL,
  call_stage integer NOT NULL CHECK (call_stage IN (1, 2)),
  scheduled_for timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'scheduled'
    CHECK (status IN (
      'scheduled', 'dialing', 'answered', 'confirmed', 'snoozed',
      'missed', 'skipped_confirmed', 'skipped_low_balance', 'dry_run', 'failed'
    )),
  provider_call_sid text,
  session_id text UNIQUE,
  duration_seconds integer NOT NULL DEFAULT 0,
  billed_pulses integer NOT NULL DEFAULT 0,
  billed_paise integer NOT NULL DEFAULT 0,
  dtmf_or_intent text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (reminder_id, run_date, call_stage)
);

CREATE INDEX IF NOT EXISTS idx_patient_ai_voice_call_runs_due
  ON public.patient_ai_voice_call_runs(status, scheduled_for);
CREATE INDEX IF NOT EXISTS idx_patient_ai_voice_call_runs_account
  ON public.patient_ai_voice_call_runs(account_id, created_at DESC);

ALTER TABLE public.patient_voice_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_voice_wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_ai_voice_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_ai_voice_call_runs ENABLE ROW LEVEL SECURITY;

-- Ensure or initialize wallet with optional ₹20 (2000 paise) free welcome bonus for verified patients
CREATE OR REPLACE FUNCTION public.ensure_patient_voice_wallet(
  p_account_id uuid,
  p_grant_bonus boolean DEFAULT true
) RETURNS public.patient_voice_wallets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
declare
  v_wallet public.patient_voice_wallets%rowtype;
  v_bonus integer := case when p_grant_bonus then 2000 else 0 end;
begin
  select * into v_wallet from public.patient_voice_wallets where account_id = p_account_id for update;
  if v_wallet.account_id is null then
    insert into public.patient_voice_wallets(
      account_id, balance_paise, active_rate_per_min_paise, trial_bonus_granted
    ) values (
      p_account_id, v_bonus, 399, p_grant_bonus
    )
    returning * into v_wallet;

    if v_bonus > 0 then
      insert into public.patient_voice_wallet_transactions(
        account_id, tx_type, amount_paise, status, metadata
      ) values (
        p_account_id, 'welcome_bonus', v_bonus, 'completed', '{"note":"Care Pass ₹20 Free Trial Credits"}'::jsonb
      );
    end if;
  elsif p_grant_bonus and not v_wallet.trial_bonus_granted then
    update public.patient_voice_wallets
    set balance_paise = balance_paise + 2000,
        trial_bonus_granted = true,
        updated_at = now()
    where account_id = p_account_id
    returning * into v_wallet;

    insert into public.patient_voice_wallet_transactions(
      account_id, tx_type, amount_paise, status, metadata
    ) values (
      p_account_id, 'welcome_bonus', 2000, 'completed', '{"note":"Care Pass ₹20 Free Trial Credits"}'::jsonb
    );
  end if;
  return v_wallet;
end;
$$;

-- Atomically credit wallet on verified Cashfree/Razorpay recharge
CREATE OR REPLACE FUNCTION public.credit_patient_voice_wallet(
  p_provider_order_id text,
  p_provider_payment_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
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
$$;

-- Atomically meter 30-second pulses, debit wallet (₹0 if unanswered), update streak, & schedule Call 2
CREATE OR REPLACE FUNCTION public.debit_patient_voice_call_run(
  p_call_run_id uuid,
  p_duration_seconds integer,
  p_dtmf_or_intent text,
  p_final_status text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
declare
  v_run public.patient_ai_voice_call_runs%rowtype;
  v_rem public.patient_ai_voice_reminders%rowtype;
  v_wallet public.patient_voice_wallets%rowtype;
  v_pulses integer := 0;
  v_pulse_rate integer := 200;
  v_cost integer := 0;
  v_new_balance integer := 0;
  v_call2_at timestamptz;
begin
  select * into v_run from public.patient_ai_voice_call_runs where id = p_call_run_id for update;
  if v_run.id is null then raise exception 'Call run not found'; end if;

  -- Idempotency check if already metered or finalized cleanly
  if v_run.status in ('confirmed', 'missed', 'skipped_confirmed', 'skipped_low_balance', 'dry_run', 'failed')
     and v_run.billed_paise > 0 then
    select * into v_wallet from public.patient_voice_wallets where account_id = v_run.account_id;
    return jsonb_build_object(
      'already_processed', true,
      'billed_paise', v_run.billed_paise,
      'balance_paise', coalesce(v_wallet.balance_paise, 0)
    );
  end if;

  select * into v_rem from public.patient_ai_voice_reminders where id = v_run.reminder_id;
  select * into v_wallet from public.patient_voice_wallets where account_id = v_run.account_id for update;

  if p_duration_seconds > 0 and p_final_status in ('answered', 'confirmed', 'snoozed') and v_wallet.account_id is not null then
    v_pulses := greatest(1, ceil(p_duration_seconds::numeric / 30.0)::integer);
    v_pulse_rate := ceil(v_wallet.active_rate_per_min_paise::numeric / 2.0)::integer;
    v_cost := least(v_wallet.balance_paise, v_pulses * v_pulse_rate);

    update public.patient_voice_wallets
    set balance_paise = balance_paise - v_cost,
        total_calls_completed = total_calls_completed + 1,
        updated_at = now()
    where account_id = v_run.account_id
    returning balance_paise into v_new_balance;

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
      );
    end if;
  else
    v_new_balance := coalesce(v_wallet.balance_paise, 0);
  end if;

  update public.patient_ai_voice_call_runs
  set status = p_final_status,
      duration_seconds = greatest(0, p_duration_seconds),
      billed_pulses = v_pulses,
      billed_paise = v_cost,
      dtmf_or_intent = p_dtmf_or_intent,
      updated_at = now()
  where id = v_run.id;

  if p_final_status = 'confirmed' and v_rem.id is not null then
    update public.patient_ai_voice_reminders
    set streak_count = streak_count + 1,
        updated_at = now()
    where id = v_rem.id;
  end if;

  -- Schedule Call 2 confirmation follow-up automatically after Call 1 completes
  if v_run.call_stage = 1 and v_rem.id is not null and v_rem.call_2_enabled then
    if v_rem.call_2_mode = 'always_confirm' or p_final_status <> 'confirmed' then
      v_call2_at := now() + make_interval(mins => v_rem.call_2_delay_minutes);
      insert into public.patient_ai_voice_call_runs(
        reminder_id, account_id, run_date, call_stage, scheduled_for, status
      ) values (
        v_rem.id, v_rem.account_id, v_run.run_date, 2, v_call2_at, 'scheduled'
      )
      on conflict (reminder_id, run_date, call_stage) do nothing;
    else
      -- Smart conditional skip saved user wallet money because Call 1 already confirmed!
      insert into public.patient_ai_voice_call_runs(
        reminder_id, account_id, run_date, call_stage, scheduled_for, status
      ) values (
        v_rem.id, v_rem.account_id, v_run.run_date, 2, now(), 'skipped_confirmed'
      )
      on conflict (reminder_id, run_date, call_stage) do nothing;
    end if;
  end if;

  return jsonb_build_object(
    'status', p_final_status,
    'billed_paise', v_cost,
    'billed_pulses', v_pulses,
    'balance_paise', v_new_balance
  );
end;
$$;

revoke all on function public.ensure_patient_voice_wallet(uuid, boolean) from public, anon, authenticated;
grant execute on function public.ensure_patient_voice_wallet(uuid, boolean) to service_role;

revoke all on function public.credit_patient_voice_wallet(text, text) from public, anon, authenticated;
grant execute on function public.credit_patient_voice_wallet(text, text) to service_role;

revoke all on function public.debit_patient_voice_call_run(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.debit_patient_voice_call_run(uuid, integer, text, text) to service_role;
