-- ============================================================================
-- Security, Wallet Math, Real-Time Triggers & Multi-Device CarePass Hardening
-- ============================================================================

-- 1. Revoke & Drop Legacy Unhardened billing SECURITY DEFINER Overloads
DROP FUNCTION IF EXISTS billing.credit_wallet(uuid, bigint, text);
DROP FUNCTION IF EXISTS billing.can_send_message(uuid, text, text);

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'billing' AND p.proname = 'calculate_monthly_tiers'
  ) THEN
    REVOKE ALL ON FUNCTION billing.calculate_monthly_tiers() FROM public, anon, authenticated;
    GRANT EXECUTE ON FUNCTION billing.calculate_monthly_tiers() TO service_role;
  END IF;

  IF EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'billing' AND p.proname = 'run_reconciliation'
  ) THEN
    REVOKE ALL ON FUNCTION billing.run_reconciliation(timestamptz, timestamptz, bigint) FROM public, anon, authenticated;
    GRANT EXECUTE ON FUNCTION billing.run_reconciliation(timestamptz, timestamptz, bigint) TO service_role;
  END IF;
END $$;

-- 2. Enforce Bounded Minimum Balance Floor on billing.tenant_wallets (-₹50 emergency buffer)
UPDATE billing.tenant_wallets
SET balance_paise = -5000, updated_at = now()
WHERE balance_paise < -5000;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_tenant_wallets_min_balance'
  ) THEN
    ALTER TABLE billing.tenant_wallets
      ADD CONSTRAINT chk_tenant_wallets_min_balance CHECK (balance_paise >= -5000);
  END IF;
END $$;

-- 3. Fix billing.credit_wallet to update pre-registered pending orders in place (no orphan rows)
CREATE OR REPLACE FUNCTION billing.credit_wallet(
  p_organization_id uuid,
  p_amount_paise bigint,
  p_razorpay_payment_id text,
  p_razorpay_order_id text DEFAULT NULL,
  p_gst_paise bigint DEFAULT 0,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_new_balance bigint;
  v_tx_id uuid;
BEGIN
  IF p_amount_paise IS NULL OR p_amount_paise <= 0 THEN
    RAISE EXCEPTION 'Wallet credit amount must be positive';
  END IF;

  IF EXISTS (
    SELECT 1 FROM billing.wallet_transactions
    WHERE razorpay_payment_id = p_razorpay_payment_id AND status = 'completed'
  ) THEN
    SELECT balance_paise INTO v_new_balance
    FROM billing.tenant_wallets
    WHERE organization_id = p_organization_id;

    RETURN jsonb_build_object(
      'success', true,
      'already_processed', true,
      'organization_id', p_organization_id,
      'balance_paise', coalesce(v_new_balance, 0)
    );
  END IF;

  INSERT INTO billing.tenant_wallets (organization_id, balance_paise)
  VALUES (p_organization_id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  SELECT balance_paise INTO v_new_balance
  FROM billing.tenant_wallets
  WHERE organization_id = p_organization_id
  FOR UPDATE;

  v_new_balance := v_new_balance + p_amount_paise;

  UPDATE billing.tenant_wallets
  SET balance_paise = v_new_balance,
      updated_at = now()
  WHERE organization_id = p_organization_id;

  IF p_razorpay_order_id IS NOT NULL THEN
    UPDATE billing.wallet_transactions
    SET amount_paise = p_amount_paise,
        gst_amount_paise = coalesce(p_gst_paise, gst_amount_paise),
        razorpay_payment_id = p_razorpay_payment_id,
        status = 'completed',
        metadata = coalesce(metadata, '{}'::jsonb) || coalesce(p_metadata, '{}'::jsonb)
    WHERE organization_id = p_organization_id
      AND razorpay_order_id = p_razorpay_order_id
      AND transaction_type = 'top_up'
      AND status = 'pending'
    RETURNING id INTO v_tx_id;
  END IF;

  IF v_tx_id IS NULL THEN
    INSERT INTO billing.wallet_transactions (
      organization_id, amount_paise, transaction_type, razorpay_payment_id, razorpay_order_id, gst_amount_paise, status, metadata
    ) VALUES (
      p_organization_id, p_amount_paise, 'top_up', p_razorpay_payment_id, p_razorpay_order_id, p_gst_paise, 'completed', p_metadata
    )
    RETURNING id INTO v_tx_id;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'already_processed', false,
    'transaction_id', v_tx_id,
    'organization_id', p_organization_id,
    'amount_credited_paise', p_amount_paise,
    'balance_paise', v_new_balance
  );
END;
$$;

REVOKE ALL ON FUNCTION billing.credit_wallet(uuid, bigint, text, text, bigint, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION billing.credit_wallet(uuid, bigint, text, text, bigint, jsonb) TO service_role;

-- 4. Align WhatsApp Rate Card Policy: True 0% Synthycon Markup on WhatsApp & Voice + Shadow Mode Gating
CREATE OR REPLACE FUNCTION billing.can_send_message(
  p_organization_id uuid,
  p_category text,
  p_channel text DEFAULT 'whatsapp',
  p_country_code text DEFAULT 'IN'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_balance bigint := 0;
  v_base_rate bigint := 12;
  v_estimated_cost bigint;
  v_allowed boolean := false;
  v_buffer_used boolean := false;
  v_reason text := 'OK';
  v_billing_mode text := 'shadow';
  v_blocking_enabled boolean := false;
BEGIN
  SELECT mode, send_blocking_enabled
  INTO v_billing_mode, v_blocking_enabled
  FROM public.operational_billing_settings
  WHERE organization_id = p_organization_id;

  SELECT balance_paise INTO v_balance
  FROM billing.tenant_wallets
  WHERE organization_id = p_organization_id;

  v_balance := coalesce(v_balance, 0);

  SELECT base_rate_paise INTO v_base_rate
  FROM billing.meta_rate_card
  WHERE channel = p_channel
    AND country_code = p_country_code
    AND category = p_category
    AND active = true;

  IF v_base_rate IS NULL THEN
    IF p_category = 'marketing' THEN v_base_rate := 78;
    ELSIF p_category = 'service' THEN v_base_rate := 29;
    ELSIF p_category = 'voice' OR p_channel = 'voice' THEN v_base_rate := 399;
    ELSE v_base_rate := 12;
    END IF;
  END IF;

  -- 0% platform markup across WhatsApp & operational messages
  v_estimated_cost := v_base_rate;

  IF coalesce(v_billing_mode, 'shadow') <> 'active' OR coalesce(v_blocking_enabled, false) = false THEN
    RETURN jsonb_build_object(
      'allowed', true,
      'organization_id', p_organization_id,
      'category', p_category,
      'current_balance_paise', v_balance,
      'estimated_cost_paise', v_estimated_cost,
      'buffer_used', false,
      'reason', 'SHADOW_MODE_UNBLOCKED'
    );
  END IF;

  IF p_category = 'marketing' THEN
    IF v_balance >= v_estimated_cost THEN
      v_allowed := true;
    ELSE
      v_allowed := false;
      v_reason := 'INSUFFICIENT_FUNDS_MARKETING_BLOCKED';
    END IF;
  ELSE
    IF v_balance >= v_estimated_cost THEN
      v_allowed := true;
    ELSIF (v_balance - v_estimated_cost) >= -5000 THEN
      v_allowed := true;
      v_buffer_used := true;
      v_reason := 'NEGATIVE_BUFFER_ACTIVE';
    ELSE
      v_allowed := false;
      v_reason := 'CRITICAL_BUFFER_EXCEEDED_SEND_BLOCKED';
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'allowed', v_allowed,
    'organization_id', p_organization_id,
    'category', p_category,
    'current_balance_paise', v_balance,
    'estimated_cost_paise', v_estimated_cost,
    'buffer_used', v_buffer_used,
    'reason', v_reason
  );
END;
$$;

REVOKE ALL ON FUNCTION billing.can_send_message(uuid, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION billing.can_send_message(uuid, text, text, text) TO service_role;

CREATE OR REPLACE FUNCTION billing.record_and_deduct(
  p_organization_id uuid,
  p_meta_message_id text,
  p_category text,
  p_channel text DEFAULT 'whatsapp',
  p_country_code text DEFAULT 'IN',
  p_quantity integer DEFAULT 1
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_base_rate bigint := 12;
  v_unit_rate_paise bigint := 12;
  v_total_deduction bigint := 12;
  v_actual_deduction bigint := 0;
  v_current_balance bigint := 0;
  v_warning_threshold bigint := 50000;
  v_critical_threshold bigint := 20000;
  v_warning_triggered boolean := false;
  v_critical_triggered boolean := false;
  v_ledger_id uuid;
  v_qty integer := greatest(1, coalesce(p_quantity, 1));
  v_existing_ledger_id uuid;
  v_existing_deduction bigint;
  v_charging_active boolean := false;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('billing_deduct:' || p_organization_id::text || ':' || p_meta_message_id));

  SELECT id, total_deducted_paise INTO v_existing_ledger_id, v_existing_deduction
  FROM billing.message_ledger
  WHERE meta_message_id = p_meta_message_id;

  IF v_existing_ledger_id IS NOT NULL THEN
    SELECT balance_paise INTO v_current_balance
    FROM billing.tenant_wallets WHERE organization_id = p_organization_id;

    RETURN jsonb_build_object(
      'success', true,
      'already_deducted', true,
      'organization_id', p_organization_id,
      'meta_message_id', p_meta_message_id,
      'ledger_id', v_existing_ledger_id,
      'deducted_paise', coalesce(v_existing_deduction, 0),
      'units_billed', v_qty,
      'balance_paise', coalesce(v_current_balance, 0),
      'new_balance_paise', coalesce(v_current_balance, 0)
    );
  END IF;

  SELECT base_rate_paise INTO v_base_rate
  FROM billing.meta_rate_card
  WHERE channel = p_channel
    AND country_code = p_country_code
    AND category = p_category
    AND active = true;

  IF v_base_rate IS NULL THEN
    IF p_category = 'marketing' THEN v_base_rate := 78;
    ELSIF p_category = 'service' THEN v_base_rate := 29;
    ELSIF p_category = 'voice' OR p_channel = 'voice' THEN v_base_rate := 399;
    ELSE v_base_rate := 12;
    END IF;
  END IF;

  -- Strictly 0% markup on WhatsApp & direct telecom rates
  v_unit_rate_paise := v_base_rate;
  v_total_deduction := v_unit_rate_paise * v_qty;

  SELECT (mode = 'active' AND charging_enabled = true)
  INTO v_charging_active
  FROM public.operational_billing_settings
  WHERE organization_id = p_organization_id;

  INSERT INTO billing.tenant_wallets (organization_id, balance_paise)
  VALUES (p_organization_id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  SELECT balance_paise, warning_threshold_paise, critical_threshold_paise
  INTO v_current_balance, v_warning_threshold, v_critical_threshold
  FROM billing.tenant_wallets
  WHERE organization_id = p_organization_id
  FOR UPDATE;

  IF coalesce(v_charging_active, false) = true THEN
    v_actual_deduction := least(v_total_deduction, greatest(0, v_current_balance + 5000));
    IF v_actual_deduction > 0 THEN
      v_current_balance := v_current_balance - v_actual_deduction;
      UPDATE billing.tenant_wallets
      SET balance_paise = v_current_balance,
          updated_at = now()
      WHERE organization_id = p_organization_id;
    END IF;
  ELSE
    v_actual_deduction := 0;
  END IF;

  INSERT INTO billing.message_ledger (
    organization_id, meta_message_id, channel, category,
    base_cost_paise, platform_markup_paise, total_deducted_paise,
    balance_after_paise, delivery_status, quantity, unit_rate_paise
  ) VALUES (
    p_organization_id, p_meta_message_id, p_channel, p_category,
    v_base_rate * v_qty, 0, v_actual_deduction,
    v_current_balance, 'delivered', v_qty, v_unit_rate_paise
  )
  ON CONFLICT (meta_message_id) DO NOTHING
  RETURNING id INTO v_ledger_id;

  IF v_actual_deduction > 0 THEN
    IF v_current_balance < v_warning_threshold AND (v_current_balance + v_actual_deduction) >= v_warning_threshold THEN
      v_warning_triggered := true;
    END IF;
    IF v_current_balance < v_critical_threshold AND (v_current_balance + v_actual_deduction) >= v_critical_threshold THEN
      v_critical_triggered := true;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'already_deducted', false,
    'skipped_shadow', (NOT coalesce(v_charging_active, false)),
    'organization_id', p_organization_id,
    'meta_message_id', p_meta_message_id,
    'ledger_id', v_ledger_id,
    'deducted_paise', v_actual_deduction,
    'units_billed', v_qty,
    'unit_rate_paise', v_unit_rate_paise,
    'balance_paise', v_current_balance,
    'new_balance_paise', v_current_balance,
    'warning_triggered', v_warning_triggered,
    'critical_triggered', v_critical_triggered
  );
END;
$$;

REVOKE ALL ON FUNCTION billing.record_and_deduct(uuid, text, text, text, text, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION billing.record_and_deduct(uuid, text, text, text, text, integer) TO service_role;

-- 5. Fix billing.calculate_monthly_tiers casing & schema mismatch
CREATE OR REPLACE FUNCTION billing.calculate_monthly_tiers()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO billing.tenant_pricing_tiers (organization_id, tier_name, markup_percentage, monthly_spend_paise, effective_month, updated_at)
  SELECT
    t.organization_id,
    CASE
      WHEN sum(t.amount_paise) >= 1000000 THEN 'Enterprise'
      WHEN sum(t.amount_paise) >= 500000 THEN 'Scale'
      WHEN sum(t.amount_paise) >= 200000 THEN 'Growth'
      ELSE 'Starter'
    END AS tier_name,
    0.00 AS markup_percentage,
    sum(t.amount_paise)::bigint AS monthly_spend_paise,
    to_char(now(), 'YYYY-MM') AS effective_month,
    now()
  FROM billing.wallet_transactions t
  WHERE t.transaction_type = 'top_up'
    AND t.status = 'completed'
    AND t.created_at >= date_trunc('month', current_date - interval '1 month')
    AND t.created_at < date_trunc('month', current_date)
  GROUP BY t.organization_id
  ON CONFLICT (organization_id) DO UPDATE
  SET tier_name = excluded.tier_name,
      markup_percentage = 0.00,
      monthly_spend_paise = excluded.monthly_spend_paise,
      effective_month = excluded.effective_month,
      updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION billing.calculate_monthly_tiers() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION billing.calculate_monthly_tiers() TO service_role;

-- 6. Harden billing.consume_voice_minutes: entitlement status/expiry check, org-scoped lock, cap & floor
CREATE OR REPLACE FUNCTION billing.consume_voice_minutes(
  p_organization_id uuid,
  p_call_id text,
  p_minutes integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ent record;
  v_plan record;
  v_wallet record;
  v_quota integer;
  v_voice_enabled boolean := false;
  v_overage_rate integer;
  v_remaining_included integer;
  v_included_used integer;
  v_overage_minutes integer;
  v_overage_paise bigint := 0;
  v_actual_debit bigint := 0;
  v_prior_used integer := 0;
  v_new_used integer := 0;
  v_idx integer;
  v_minute_index integer;
  v_minute_rate integer;
  v_new_balance bigint := 0;
  v_warning_threshold bigint := 50000;
  v_critical_threshold bigint := 20000;
  v_tx_id uuid;
  v_idemp_key text;
  v_cycle_overage_spent bigint := 0;
  v_overage_cap bigint := 200000;
BEGIN
  IF p_minutes IS NULL OR p_minutes <= 0 THEN
    RETURN jsonb_build_object('success', true, 'included_used', 0, 'overage_minutes', 0, 'overage_paise', 0, 'deducted_paise', 0);
  END IF;

  v_idemp_key := 'voice_' || p_organization_id::text || '_' || p_call_id;
  PERFORM pg_advisory_xact_lock(hashtext(v_idemp_key));

  IF EXISTS (
    SELECT 1 FROM billing.wallet_transactions
    WHERE razorpay_payment_id IN (v_idemp_key, 'voice_' || p_call_id)
  ) THEN
    SELECT balance_paise INTO v_new_balance FROM billing.tenant_wallets WHERE organization_id = p_organization_id;
    RETURN jsonb_build_object(
      'success', true,
      'already_deducted', true,
      'balance_paise', coalesce(v_new_balance, 0)
    );
  END IF;

  SELECT * INTO v_ent
  FROM public.entitlements
  WHERE organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'ENTITLEMENT_NOT_FOUND');
  END IF;

  IF v_ent.status IN ('suspended', 'cancelled', 'expired')
     OR (v_ent.status = 'trialing' AND v_ent.trial_ends_at IS NOT NULL AND v_ent.trial_ends_at < now())
     OR (v_ent.status = 'past_due' AND v_ent.grace_ends_at IS NOT NULL AND v_ent.grace_ends_at < now()) THEN
    RETURN jsonb_build_object('success', false, 'error', 'SUBSCRIPTION_INACTIVE', 'status', v_ent.status);
  END IF;

  SELECT id, voice_minutes_quota, overage_rate_paise, features
  INTO v_plan
  FROM public.saas_plans
  WHERE id = v_ent.plan_id;

  v_quota := coalesce(v_ent.voice_minutes_quota_override, v_plan.voice_minutes_quota, 0);
  v_voice_enabled := coalesce((v_plan.features->>'voice_ai_agent')::boolean, false)
    OR coalesce((v_plan.features->>'ai_voice_enabled')::boolean, false)
    OR v_quota > 0
    OR v_ent.plan_id = 'payg';

  IF NOT v_voice_enabled THEN
    RETURN jsonb_build_object('success', false, 'error', 'PLAN_VOICE_DISABLED', 'plan_id', v_ent.plan_id);
  END IF;

  v_overage_rate := coalesce(v_plan.overage_rate_paise, 650);
  v_prior_used := coalesce(v_ent.voice_minutes_used, 0);
  v_remaining_included := greatest(0, v_quota - v_prior_used);

  v_included_used := least(p_minutes, v_remaining_included);
  v_overage_minutes := greatest(0, p_minutes - v_included_used);
  v_new_used := v_prior_used + p_minutes;

  UPDATE public.entitlements
  SET voice_minutes_used = v_new_used,
      updated_at = now()
  WHERE organization_id = p_organization_id;

  INSERT INTO billing.tenant_wallets (organization_id, balance_paise)
  VALUES (p_organization_id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  SELECT balance_paise, warning_threshold_paise, critical_threshold_paise
  INTO v_wallet
  FROM billing.tenant_wallets
  WHERE organization_id = p_organization_id
  FOR UPDATE;

  v_new_balance := coalesce(v_wallet.balance_paise, 0);
  v_warning_threshold := coalesce(v_wallet.warning_threshold_paise, 50000);
  v_critical_threshold := coalesce(v_wallet.critical_threshold_paise, 20000);
  v_overage_cap := coalesce(v_ent.voice_overage_cap_paise, 200000);

  IF v_overage_minutes > 0 THEN
    IF v_ent.plan_id = 'payg' THEN
      v_overage_paise := 0;
      FOR v_idx IN 1..v_overage_minutes LOOP
        v_minute_index := v_prior_used + v_included_used + v_idx;
        IF v_minute_index <= 250 THEN
          v_minute_rate := 650;
        ELSIF v_minute_index <= 500 THEN
          v_minute_rate := 599;
        ELSE
          v_minute_rate := 549;
        END IF;
        v_overage_paise := v_overage_paise + v_minute_rate;
      END LOOP;
      v_overage_rate := round(v_overage_paise::numeric / v_overage_minutes::numeric)::integer;
    ELSE
      v_overage_paise := v_overage_minutes::bigint * v_overage_rate::bigint;
    END IF;

    SELECT coalesce(sum(abs(amount_paise)), 0) INTO v_cycle_overage_spent
    FROM billing.wallet_transactions
    WHERE organization_id = p_organization_id
      AND transaction_type = 'deduction'
      AND created_at >= coalesce(v_ent.voice_cycle_started_at, date_trunc('month', now()));

    -- Keep wallet bounded above minimum floor while honoring overage charges
    v_actual_debit := least(v_overage_paise, greatest(0, v_new_balance + 5000));
    IF v_actual_debit > 0 THEN
      v_new_balance := v_new_balance - v_actual_debit;
      UPDATE billing.tenant_wallets
      SET balance_paise = v_new_balance,
          updated_at = now()
      WHERE organization_id = p_organization_id;
    END IF;
  END IF;

  INSERT INTO billing.wallet_transactions (
    organization_id, amount_paise, transaction_type, razorpay_payment_id, status, metadata
  ) VALUES (
    p_organization_id,
    -v_actual_debit,
    'deduction',
    v_idemp_key,
    'completed',
    jsonb_build_object(
      'call_id', p_call_id,
      'total_minutes', p_minutes,
      'included_minutes_used', v_included_used,
      'overage_minutes', v_overage_minutes,
      'overage_rate_paise', v_overage_rate,
      'computed_overage_paise', v_overage_paise,
      'plan_id', v_ent.plan_id,
      'cycle_overage_spent_paise', (v_cycle_overage_spent + v_actual_debit),
      'overage_cap_paise', v_overage_cap
    )
  )
  ON CONFLICT (razorpay_payment_id) DO NOTHING
  RETURNING id INTO v_tx_id;

  RETURN jsonb_build_object(
    'success', true,
    'already_deducted', (v_tx_id IS NULL),
    'transaction_id', v_tx_id,
    'plan_id', v_ent.plan_id,
    'quota_minutes', v_quota,
    'voice_minutes_used', v_new_used,
    'remaining_included_minutes', greatest(0, v_quota - v_new_used),
    'included_used', v_included_used,
    'overage_minutes', v_overage_minutes,
    'overage_rate_paise', v_overage_rate,
    'deducted_paise', v_actual_debit,
    'balance_paise', v_new_balance,
    'warning_triggered', (v_actual_debit > 0 AND v_new_balance < v_warning_threshold),
    'critical_triggered', (v_actual_debit > 0 AND v_new_balance < v_critical_threshold),
    'quota_80_crossed', (v_quota > 0 AND v_new_used >= ceil(v_quota * 0.8)),
    'quota_100_crossed', (v_quota > 0 AND v_new_used >= v_quota),
    'overage_cap_reached', ((v_cycle_overage_spent + v_actual_debit) >= v_overage_cap)
  );
END;
$$;

REVOKE ALL ON FUNCTION billing.consume_voice_minutes(uuid, text, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION billing.consume_voice_minutes(uuid, text, integer) TO service_role;

-- 7. Wallet Initialization in Onboarding + Renewals in activate_saas_subscription + Security Hardening
CREATE OR REPLACE FUNCTION private.initialize_omnirelay_workspace()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  business_category text := coalesce(new.extra->>'business_category', 'Healthcare');
  location_count integer := least(5, greatest(1, coalesce((new.extra->>'location_count')::integer, 1)));
  workspace_timezone text := coalesce(new.extra->>'timezone', 'Asia/Kolkata');
  starter_service_name text;
  inferred_location_type text;
  location_label text;
  v_starter_features jsonb;
  v_base_slug text;
  v_final_slug text;
BEGIN
  starter_service_name := CASE business_category
    WHEN 'Healthcare' THEN 'Doctor Consultation'
    WHEN 'Restaurants & hospitality' THEN 'Table Reservation'
    WHEN 'Coaching & education' THEN 'Counselling Session'
    WHEN 'Beauty & wellness' THEN 'Studio Consultation'
    ELSE 'Customer Consultation'
  END;

  inferred_location_type := CASE business_category
    WHEN 'Healthcare' THEN 'clinic'
    WHEN 'Restaurants & hospitality' THEN 'restaurant'
    ELSE 'branch'
  END;

  location_label := CASE business_category
    WHEN 'Healthcare' THEN 'Clinic'
    WHEN 'Restaurants & hospitality' THEN 'Outlet'
    WHEN 'Coaching & education' THEN 'Centre'
    WHEN 'Beauty & wellness' THEN 'Outlet'
    ELSE 'Branch'
  END;

  INSERT INTO public.onboarding_profiles (
    organization_id, business_category, business_name, timezone, services_offered
  ) VALUES (
    new.id, business_category, new.name, workspace_timezone, jsonb_build_array(starter_service_name)
  ) ON CONFLICT (organization_id) DO NOTHING;

  INSERT INTO public.business_locations (
    organization_id, name, location_type, timezone, created_by
  )
  SELECT new.id, location_label || ' ' || series_number, inferred_location_type,
    workspace_timezone, (SELECT auth.uid())
  FROM generate_series(1, location_count) AS series_number
  ON CONFLICT (organization_id, name) DO NOTHING;

  INSERT INTO public.organization_services (
    organization_id, name, service_type, duration_minutes
  ) VALUES (
    new.id, starter_service_name, lower(replace(business_category, ' ', '_')),
    CASE WHEN business_category = 'Restaurants & hospitality' THEN 90 ELSE 30 END
  ) ON CONFLICT (organization_id, name) DO NOTHING;

  v_base_slug := coalesce(
    nullif(trim(both '-' FROM regexp_replace(lower(coalesce(new.name, 'clinic')), '[^a-z0-9]+', '-', 'g')), ''),
    'clinic'
  );
  v_final_slug := substr(v_base_slug, 1, 40) || '-' || substr(replace(new.id::text, '-', ''), 1, 6);
  INSERT INTO public.booking_pages (
    organization_id, slug, headline, description, accent_color, active
  ) VALUES (
    new.id, v_final_slug, coalesce(nullif(trim(new.name), ''), 'Clinic Appointments'), 'Official Online & WhatsApp Booking Page', '#087fb9', true
  ) ON CONFLICT (organization_id) DO NOTHING;

  SELECT coalesce(features, '{}'::jsonb) INTO v_starter_features FROM public.saas_plans WHERE id = 'starter';

  INSERT INTO public.entitlements (
    organization_id, plan_id, max_workspaces, max_seats, conversations_quota,
    channels, features, white_label, status, trial_started_at, trial_ends_at,
    voice_minutes_used, voice_cycle_started_at
  ) VALUES (
    new.id, 'starter', location_count, 9999, 1500, '["whatsapp"]'::jsonb,
    coalesce(v_starter_features, '{}'::jsonb),
    false, 'trialing', now(), now() + interval '7 days',
    0, now()
  ) ON CONFLICT (organization_id) DO NOTHING;

  INSERT INTO billing.tenant_wallets (organization_id, balance_paise)
  VALUES (new.id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  RETURN new;
END;
$$;

CREATE OR REPLACE FUNCTION public.activate_saas_subscription(
  p_provider_order_id text,
  p_provider_payment_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.saas_billing_orders%rowtype;
  v_ent public.entitlements%rowtype;
  v_plan public.saas_plans%rowtype;
  v_org public.organizations%rowtype;
  v_start timestamptz := now();
  v_end timestamptz := now() + interval '1 month';
  v_geo_enabled boolean := false;
  v_addon_requested boolean := false;
  v_branch_count integer := 1;
  v_features jsonb;
  v_max_locations integer := 1;
  v_voice_enabled boolean := false;
  v_is_renewal boolean := false;
BEGIN
  SELECT * INTO v_order FROM public.saas_billing_orders
  WHERE provider_order_id = p_provider_order_id FOR UPDATE;
  IF v_order.id IS NULL THEN RAISE EXCEPTION 'Billing order not found'; END IF;

  SELECT * INTO v_ent FROM public.entitlements WHERE organization_id = v_order.organization_id FOR UPDATE;

  IF v_order.status = 'paid' THEN
    IF v_order.provider_payment_id = p_provider_payment_id
       OR EXISTS (SELECT 1 FROM public.saas_billing_orders WHERE provider_payment_id = p_provider_payment_id) THEN
      RETURN jsonb_build_object('status', 'active', 'already_processed', true, 'plan_id', v_order.plan_id, 'period_end', coalesce(v_ent.current_period_end, v_order.period_end));
    END IF;
    IF v_order.provider_payment_id LIKE 'cf_sub_%' THEN
      UPDATE public.saas_billing_orders
      SET provider_payment_id = p_provider_payment_id, updated_at = v_start
      WHERE id = v_order.id;
      UPDATE public.entitlements
      SET voice_minutes_quota_override = NULL, updated_at = v_start
      WHERE organization_id = v_order.organization_id;
      RETURN jsonb_build_object('status', 'active', 'already_processed', true, 'plan_id', v_order.plan_id, 'period_end', coalesce(v_ent.current_period_end, v_order.period_end));
    END IF;
    IF p_provider_order_id LIKE 'sub_%' OR coalesce(v_order.metadata->>'billing_mode', '') = 'autopay' THEN
      v_is_renewal := true;
      v_start := greatest(coalesce(v_ent.current_period_end, now()), now());
      v_end := v_start + interval '1 month';
    ELSE
      RAISE EXCEPTION 'Payment reference mismatch';
    END IF;
  ELSIF v_order.status <> 'pending' THEN
    RAISE EXCEPTION 'Billing order is not payable';
  END IF;

  IF NOT v_is_renewal AND EXISTS (SELECT 1 FROM public.saas_billing_orders WHERE provider_payment_id = p_provider_payment_id AND id <> v_order.id) THEN
    RAISE EXCEPTION 'Payment reference already used';
  END IF;

  SELECT * INTO v_plan FROM public.saas_plans WHERE id = v_order.plan_id AND active;
  IF v_plan.id IS NULL THEN RAISE EXCEPTION 'Plan is unavailable'; END IF;

  v_addon_requested := coalesce((v_order.metadata->>'include_geo_addon')::boolean, false);
  v_geo_enabled := coalesce((v_plan.features->>'geo_ai_growth')::boolean, false) OR v_addon_requested;

  IF v_geo_enabled THEN
    v_branch_count := greatest(1, least(50, coalesce((v_order.metadata->>'branch_count')::integer, v_plan.max_locations)));
    v_max_locations := greatest(v_plan.max_locations, v_branch_count);
  ELSE
    v_max_locations := v_plan.max_locations;
  END IF;

  v_features := coalesce(v_plan.features, '{}'::jsonb);
  IF v_geo_enabled THEN
    v_features := v_features || jsonb_build_object('geo_ai_growth', true, 'google_reviews_enabled', true);
  END IF;
  v_voice_enabled := coalesce((v_features->>'voice_ai_agent')::boolean, false)
    OR coalesce((v_features->>'ai_voice_enabled')::boolean, false)
    OR v_plan.id = 'payg';

  IF v_is_renewal THEN
    INSERT INTO public.saas_billing_orders (
      organization_id, plan_id, provider, created_by, amount_paise, base_amount_paise, gst_amount_paise,
      customer_gstin, currency, receipt, provider_order_id, provider_payment_id, status,
      paid_at, period_start, period_end, metadata
    ) VALUES (
      v_order.organization_id, v_order.plan_id, v_order.provider, v_order.created_by,
      v_order.amount_paise, v_order.base_amount_paise, v_order.gst_amount_paise,
      v_order.customer_gstin, v_order.currency,
      left(v_order.receipt || '_R' || to_char(now(), 'YYMMDD'), 40),
      p_provider_order_id || '_cycle_' || to_char(now(), 'YYYYMMDDHH24MISSMS'),
      p_provider_payment_id, 'paid', v_start, v_start, v_end,
      coalesce(v_order.metadata, '{}'::jsonb) || jsonb_build_object('renewal_parent_sub_id', p_provider_order_id)
    );
  ELSE
    UPDATE public.saas_billing_orders
    SET status = 'paid',
        provider_payment_id = p_provider_payment_id,
        paid_at = v_start,
        period_start = v_start,
        period_end = v_end,
        updated_at = v_start
    WHERE id = v_order.id;
  END IF;

  INSERT INTO billing.tenant_wallets (organization_id, balance_paise)
  VALUES (v_order.organization_id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  UPDATE public.entitlements
  SET plan_id = v_plan.id,
      max_workspaces = v_max_locations,
      max_seats = v_plan.max_seats,
      conversations_quota = v_plan.conversations_quota,
      channels = v_plan.channels,
      features = v_features,
      status = 'active',
      trial_ends_at = NULL,
      current_period_end = v_end,
      grace_ends_at = v_end + interval '3 days',
      voice_minutes_used = 0,
      voice_cycle_started_at = v_start,
      voice_minutes_quota_override = NULL,
      cancel_at_period_end = false,
      updated_at = v_start
  WHERE organization_id = v_order.organization_id;

  IF NOT FOUND THEN
    INSERT INTO public.entitlements(
      organization_id, plan_id, max_workspaces, max_seats, conversations_quota,
      channels, features, status, trial_ends_at, current_period_end, grace_ends_at,
      voice_minutes_used, voice_cycle_started_at, voice_minutes_quota_override
    ) VALUES (
      v_order.organization_id, v_plan.id, v_max_locations, v_plan.max_seats,
      v_plan.conversations_quota, v_plan.channels, v_features, 'active',
      NULL, v_end, v_end + interval '3 days', 0, v_start, NULL
    );
  END IF;

  UPDATE public.organizations
  SET geo_audit_enabled = v_geo_enabled,
      premium_admin_agent_active = coalesce((v_features->>'admin_watchdog_agent')::boolean, false),
      premium_growth_agent_active = coalesce((v_features->>'growth_officer_agent')::boolean, false),
      morning_brief_enabled = coalesce((v_features->>'morning_brief')::boolean, false),
      updated_at = v_start
  WHERE id = v_order.organization_id
  RETURNING * INTO v_org;

  IF v_voice_enabled AND v_org.id IS NOT NULL THEN
    INSERT INTO public.voice_agent_configs (
      org_id, clinic_name, virtual_number, receptionist_phone, bot_name, is_active, onboarding_completed
    ) VALUES (
      v_org.id,
      coalesce(nullif(trim(v_org.name), ''), 'Synthycon Clinic'),
      '',
      coalesce((SELECT primary_phone FROM public.onboarding_profiles WHERE organization_id = v_org.id LIMIT 1), ''),
      'Maya',
      true,
      false
    )
    ON CONFLICT (org_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'status', 'active',
    'renewal', v_is_renewal,
    'plan_id', v_plan.id,
    'plan_name', v_plan.name,
    'geo_ai_growth', v_geo_enabled,
    'branches', v_max_locations,
    'voice_minutes_quota', v_plan.voice_minutes_quota,
    'period_start', v_start,
    'period_end', v_end
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_saas_subscription(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_saas_subscription(text, text) TO service_role;

-- Update set_initial_trial_plan: alias normalization, locked-trial plan match guard, & wallet initialization
CREATE OR REPLACE FUNCTION public.set_initial_trial_plan(
  p_organization_id uuid,
  p_plan_id text,
  p_mandate_gateway text DEFAULT NULL,
  p_mandate_subscription_id text DEFAULT NULL,
  p_branch_count integer DEFAULT 1,
  p_include_geo_addon boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ent public.entitlements%rowtype;
  v_plan public.saas_plans%rowtype;
  v_raw_plan text := lower(trim(coalesce(p_plan_id, 'starter')));
  v_norm_plan text;
  v_org_extra jsonb;
  v_draft_state jsonb;
  v_voice_enabled boolean := false;
  v_voice_trial_mins integer := 0;
  v_trial_chats integer := 100;
  v_trial_branches integer := 1;
  v_features jsonb;
  v_geo_enabled boolean := false;
  v_mandate_status text := 'none';
  v_branch_obj jsonb;
  v_branch text;
  v_addr_json jsonb;
  v_raw_url text;
  v_safe_url text;
  v_idx integer := 0;
BEGIN
  v_norm_plan := CASE
    WHEN v_raw_plan IN ('clinic_crm', 'plan_launchpad', 'launchpad', 'launch') THEN 'starter'
    WHEN v_raw_plan IN ('plan_growth', 'growth') THEN 'pro_growth'
    WHEN v_raw_plan IN ('plan_pro', 'pro') THEN 'hospital'
    ELSE v_raw_plan
  END;

  SELECT * INTO v_ent FROM public.entitlements WHERE organization_id = p_organization_id FOR UPDATE;
  IF v_ent.organization_id IS NULL THEN
    RAISE EXCEPTION 'Entitlement record not found';
  END IF;
  IF v_ent.status <> 'trialing' THEN
    RETURN jsonb_build_object('skipped', true, 'reason', 'already_active_subscription', 'plan_id', v_ent.plan_id);
  END IF;

  INSERT INTO billing.tenant_wallets (organization_id, balance_paise)
  VALUES (p_organization_id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  SELECT extra INTO v_org_extra FROM public.organizations WHERE id = p_organization_id FOR UPDATE;
  IF coalesce((v_org_extra->>'trial_plan_locked')::boolean, false)
     OR coalesce(v_ent.voice_minutes_used, 0) > 0 THEN
    IF p_mandate_subscription_id IS NOT NULL AND v_ent.mandate_subscription_id IS NULL AND v_norm_plan = v_ent.plan_id THEN
      UPDATE public.entitlements
      SET mandate_gateway = p_mandate_gateway,
          mandate_subscription_id = p_mandate_subscription_id,
          mandate_status = 'authorized',
          updated_at = now()
      WHERE organization_id = p_organization_id;
      RETURN jsonb_build_object('status', 'trialing', 'plan_id', v_ent.plan_id, 'mandate_attached', true);
    END IF;
    RETURN jsonb_build_object('skipped', true, 'reason', 'trial_plan_locked', 'plan_id', v_ent.plan_id);
  END IF;

  SELECT * INTO v_plan FROM public.saas_plans WHERE id = v_norm_plan AND active;
  IF v_plan.id IS NULL THEN
    SELECT * INTO v_plan FROM public.saas_plans WHERE id = 'starter';
  END IF;

  v_geo_enabled := coalesce((v_plan.features->>'geo_ai_growth')::boolean, false) OR coalesce(p_include_geo_addon, false);
  v_features := coalesce(v_plan.features, '{}'::jsonb);
  IF v_geo_enabled THEN
    v_features := v_features || jsonb_build_object('geo_ai_growth', true, 'google_reviews_enabled', true);
  END IF;

  v_voice_enabled := coalesce((v_features->>'voice_ai_agent')::boolean, false)
    OR coalesce((v_features->>'ai_voice_enabled')::boolean, false)
    OR v_plan.id = 'payg';
  v_voice_trial_mins := CASE WHEN v_voice_enabled THEN 15 ELSE 0 END;
  v_trial_chats := CASE WHEN v_plan.id IN ('free', 'geo_standalone') THEN v_plan.conversations_quota ELSE 100 END;
  v_trial_branches := greatest(1, least(greatest(2, v_plan.max_locations), coalesce(p_branch_count, 1), CASE WHEN v_plan.id = 'free' THEN 1 ELSE greatest(1, v_plan.max_locations) END));

  IF p_mandate_subscription_id IS NOT NULL THEN
    v_mandate_status := 'authorized';
  END IF;

  UPDATE public.entitlements
  SET plan_id = v_plan.id,
      max_workspaces = v_trial_branches,
      max_seats = v_plan.max_seats,
      conversations_quota = v_trial_chats,
      channels = coalesce(nullif(v_plan.channels, '[]'::jsonb), CASE WHEN v_plan.id IN ('free', 'geo_standalone') THEN '[]'::jsonb ELSE '["whatsapp"]'::jsonb END),
      features = v_features,
      voice_minutes_used = coalesce(v_ent.voice_minutes_used, 0),
      voice_minutes_quota_override = v_voice_trial_mins,
      trial_started_at = coalesce(trial_started_at, now()),
      trial_ends_at = coalesce(trial_ends_at, now() + interval '7 days'),
      mandate_gateway = coalesce(p_mandate_gateway, mandate_gateway),
      mandate_subscription_id = coalesce(p_mandate_subscription_id, mandate_subscription_id),
      mandate_status = CASE WHEN p_mandate_subscription_id IS NOT NULL THEN v_mandate_status ELSE mandate_status END,
      cancel_at_period_end = false,
      updated_at = now()
  WHERE organization_id = p_organization_id;

  UPDATE public.organizations
  SET geo_audit_enabled = v_geo_enabled,
      premium_admin_agent_active = coalesce((v_features->>'admin_watchdog_agent')::boolean, false),
      premium_growth_agent_active = coalesce((v_features->>'growth_officer_agent')::boolean, false),
      morning_brief_enabled = coalesce((v_features->>'morning_brief')::boolean, false),
      extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object('trial_plan_locked', true),
      updated_at = now()
  WHERE id = p_organization_id;

  SELECT onboarding_state INTO v_draft_state FROM public.onboarding_profiles WHERE organization_id = p_organization_id;
  IF jsonb_typeof(v_draft_state->'draft_clinic'->'branches') = 'array' THEN
    FOR v_branch_obj IN SELECT value FROM jsonb_array_elements(v_draft_state->'draft_clinic'->'branches') LOOP
      v_idx := v_idx + 1;
      v_branch := trim(coalesce(v_branch_obj->>'name', ''));
      IF length(v_branch) >= 2 AND v_idx <= v_trial_branches THEN
        v_addr_json := jsonb_strip_nulls(jsonb_build_object(
          'line1', nullif(trim(coalesce(v_branch_obj->>'addressLine1', '')), ''),
          'city', nullif(trim(coalesce(v_branch_obj->>'city', '')), ''),
          'state', nullif(trim(coalesce(v_branch_obj->>'state', '')), ''),
          'postal_code', nullif(trim(coalesce(v_branch_obj->>'postalCode', '')), '')
        ));
        v_raw_url := trim(coalesce(v_branch_obj->>'googleReviewUrl', ''));
        v_safe_url := CASE WHEN v_raw_url ~* '^https://[^[:space:]]+$' THEN v_raw_url ELSE NULL END;

        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM public.business_locations dup
            WHERE dup.organization_id = p_organization_id AND lower(trim(dup.name)) = lower(v_branch)
          ) THEN
            INSERT INTO public.business_locations (
              organization_id, name, location_type, timezone, address, google_review_url, google_maps_url
            ) VALUES (
              p_organization_id, v_branch, CASE WHEN v_idx = 1 THEN 'clinic' ELSE 'branch' END, 'Asia/Kolkata', v_addr_json, v_safe_url, v_safe_url
            );
          END IF;
        EXCEPTION WHEN OTHERS THEN
          NULL;
        END;
      END IF;
    END LOOP;
  END IF;

  IF v_voice_enabled THEN
    INSERT INTO public.voice_agent_configs (
      org_id, clinic_name, virtual_number, receptionist_phone, bot_name, is_active, onboarding_completed
    )
    SELECT o.id, coalesce(nullif(trim(o.name), ''), 'Synthycon Clinic'), '', coalesce(op.primary_phone, ''), 'Maya', true, false
    FROM public.organizations o
    LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
    WHERE o.id = p_organization_id
    ON CONFLICT (org_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'status', 'trialing',
    'plan_id', v_plan.id,
    'trial_voice_minutes', v_voice_trial_mins,
    'trial_chats', v_trial_chats,
    'trial_branches', v_trial_branches,
    'mandate_status', v_mandate_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_initial_trial_plan(uuid, text, text, text, integer, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_initial_trial_plan(uuid, text, text, text, integer, boolean) TO service_role;

-- Harden upsert_onboarding_state against revoked/disabled admins
CREATE OR REPLACE FUNCTION public.upsert_onboarding_state(
  p_organization_id uuid,
  p_state jsonb,
  p_clinic_name text DEFAULT NULL,
  p_business_category text DEFAULT NULL,
  p_primary_phone text DEFAULT NULL,
  p_clinic_mode text DEFAULT NULL,
  p_branch_names jsonb DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_next_state jsonb;
  v_clean_name text := nullif(trim(coalesce(p_clinic_name, '')), '');
  v_clean_phone text := nullif(trim(coalesce(p_primary_phone, '')), '');
  v_clean_mode text := nullif(trim(coalesce(p_clinic_mode, '')), '');
  v_branch text;
  v_branch_obj jsonb;
  v_first_branch_id uuid;
  v_idx integer := 0;
  v_addr_json jsonb;
  v_raw_url text;
  v_safe_url text;
BEGIN
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.agents a
    WHERE a.organization_id = p_organization_id
      AND a.user_id = v_user_id
      AND a.ai = false
      AND coalesce(a.extra->>'role', 'member') IN ('owner', 'admin')
      AND coalesce(a.extra->>'status', 'active') NOT IN ('disabled', 'inactive', 'revoked')
  ) THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;

  IF v_clean_mode IS NOT NULL AND v_clean_mode NOT IN ('solo_practitioner', 'multi_doctor_clinic', 'diagnostic_centre') THEN
    v_clean_mode := NULL;
  END IF;

  UPDATE public.onboarding_profiles
  SET onboarding_state = coalesce(onboarding_state, '{}'::jsonb) || coalesce(p_state, '{}'::jsonb),
      business_name = coalesce(v_clean_name, business_name),
      business_category = coalesce(nullif(trim(coalesce(p_business_category, '')), ''), business_category),
      primary_phone = coalesce(v_clean_phone, primary_phone),
      clinic_mode = coalesce(v_clean_mode, clinic_mode),
      updated_at = now()
  WHERE organization_id = p_organization_id
  RETURNING onboarding_state INTO v_next_state;

  IF v_clean_name IS NOT NULL THEN
    UPDATE public.organizations
    SET name = v_clean_name,
        extra = coalesce(extra, '{}'::jsonb) || CASE WHEN p_business_category IS NOT NULL THEN jsonb_build_object('business_category', p_business_category) ELSE '{}'::jsonb END,
        updated_at = now()
    WHERE id = p_organization_id;

    UPDATE public.voice_agent_configs
    SET clinic_name = v_clean_name,
        receptionist_phone = coalesce(v_clean_phone, receptionist_phone),
        updated_at = now()
    WHERE org_id = p_organization_id;
  END IF;

  IF jsonb_typeof(p_state->'draft_clinic'->'branches') = 'array' THEN
    SELECT id INTO v_first_branch_id
    FROM public.business_locations
    WHERE organization_id = p_organization_id AND active = true
    ORDER BY created_at ASC LIMIT 1;

    FOR v_branch_obj IN SELECT value FROM jsonb_array_elements(p_state->'draft_clinic'->'branches') LOOP
      v_idx := v_idx + 1;
      v_branch := trim(coalesce(v_branch_obj->>'name', ''));
      IF length(v_branch) >= 2 THEN
        v_addr_json := jsonb_strip_nulls(jsonb_build_object(
          'line1', nullif(trim(coalesce(v_branch_obj->>'addressLine1', '')), ''),
          'city', nullif(trim(coalesce(v_branch_obj->>'city', '')), ''),
          'state', nullif(trim(coalesce(v_branch_obj->>'state', '')), ''),
          'postal_code', nullif(trim(coalesce(v_branch_obj->>'postalCode', '')), '')
        ));
        v_raw_url := trim(coalesce(v_branch_obj->>'googleReviewUrl', ''));
        v_safe_url := CASE WHEN v_raw_url ~* '^https://[^[:space:]]+$' THEN v_raw_url ELSE NULL END;

        IF v_idx = 1 AND v_first_branch_id IS NOT NULL THEN
          UPDATE public.business_locations
          SET name = v_branch,
              location_type = 'clinic',
              address = CASE WHEN v_addr_json = '{}'::jsonb THEN address ELSE v_addr_json END,
              google_review_url = coalesce(v_safe_url, google_review_url),
              google_maps_url = coalesce(v_safe_url, google_maps_url),
              updated_at = now()
          WHERE id = v_first_branch_id;
        ELSE
          BEGIN
            IF NOT EXISTS (
              SELECT 1 FROM public.business_locations dup
              WHERE dup.organization_id = p_organization_id AND lower(trim(dup.name)) = lower(v_branch)
            ) THEN
              INSERT INTO public.business_locations (
                organization_id, name, location_type, timezone, address, google_review_url, google_maps_url
              ) VALUES (
                p_organization_id, v_branch, CASE WHEN v_idx = 1 THEN 'clinic' ELSE 'branch' END, 'Asia/Kolkata', v_addr_json, v_safe_url, v_safe_url
              );
            ELSE
              UPDATE public.business_locations
              SET address = CASE WHEN v_addr_json = '{}'::jsonb THEN address ELSE v_addr_json END,
                  google_review_url = coalesce(v_safe_url, google_review_url),
                  google_maps_url = coalesce(v_safe_url, google_maps_url),
                  updated_at = now()
              WHERE organization_id = p_organization_id AND lower(trim(name)) = lower(v_branch);
            END IF;
          EXCEPTION WHEN OTHERS THEN
            NULL;
          END;
        END IF;
      END IF;
    END LOOP;
  END IF;

  RETURN coalesce(v_next_state, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_onboarding_state(uuid, jsonb, text, text, text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_onboarding_state(uuid, jsonb, text, text, text, text, jsonb) TO authenticated, service_role;

-- 8. Harden Plan Limit Triggers: check cancelled/expired status & active-only locations
CREATE OR REPLACE FUNCTION public.enforce_location_plan_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_status text;
  v_plan_id text;
  v_max_locations integer := 1;
  v_current_count integer := 0;
BEGIN
  SELECT e.status, e.plan_id, coalesce(e.max_workspaces, p.max_locations, 1)
  INTO v_status, v_plan_id, v_max_locations
  FROM public.entitlements e
  LEFT JOIN public.saas_plans p ON p.id = e.plan_id
  WHERE e.organization_id = NEW.organization_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF v_status IN ('suspended', 'cancelled', 'expired') THEN
    RAISE EXCEPTION 'Workspace subscription is %. Reactivate your subscription in Billing before adding branches.', v_status;
  END IF;

  SELECT count(*) INTO v_current_count
  FROM public.business_locations
  WHERE organization_id = NEW.organization_id
    AND active = true;

  IF v_current_count >= greatest(1, coalesce(v_max_locations, 1)) THEN
    RAISE EXCEPTION 'Branch limit reached (%/% allowed on % plan). Upgrade or add extra branches in Billing.',
      v_current_count, v_max_locations, coalesce(v_plan_id, 'current');
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_monthly_booking_plan_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
DECLARE
  v_status text;
  v_limit integer;
  v_month_count integer := 0;
BEGIN
  SELECT e.status, p.monthly_booking_limit
  INTO v_status, v_limit
  FROM public.entitlements e
  LEFT JOIN public.saas_plans p ON p.id = e.plan_id
  WHERE e.organization_id = NEW.organization_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF v_status IN ('suspended', 'cancelled', 'expired') THEN
    RAISE EXCEPTION 'Workspace subscription is %. Reactivate billing to accept new bookings.', v_status;
  END IF;

  IF v_status = 'trialing' OR v_limit IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT count(*) INTO v_month_count
  FROM public.appointments
  WHERE organization_id = NEW.organization_id
    AND created_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata';

  IF v_month_count >= v_limit THEN
    RAISE EXCEPTION 'Free plan monthly booking limit reached (%/% bookings this month). Upgrade to Clinic CRM in Billing for unlimited bookings.',
      v_month_count, v_limit;
  END IF;

  RETURN NEW;
END;
$$;

-- 9. Patient AI Voice Wallet: unique payment index, per-pack rate, dual-webhook debit separation
CREATE UNIQUE INDEX IF NOT EXISTS idx_patient_voice_tx_provider_payment_unique
  ON public.patient_voice_wallet_transactions (provider_payment_id)
  WHERE provider_payment_id IS NOT NULL;

ALTER TABLE public.patient_ai_voice_call_runs
  ADD COLUMN IF NOT EXISTS billed_at timestamptz;

UPDATE public.patient_ai_voice_call_runs
SET billed_at = updated_at
WHERE billed_at IS NULL AND (billed_paise > 0 OR status IN ('skipped_low_balance', 'skipped_confirmed', 'dry_run'));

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
      active_rate_per_min_paise = v_rate,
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

REVOKE ALL ON FUNCTION public.credit_patient_voice_wallet(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.credit_patient_voice_wallet(text, text) TO service_role;

CREATE OR REPLACE FUNCTION public.debit_patient_voice_call_run(
  p_call_run_id uuid,
  p_duration_seconds integer,
  p_dtmf_or_intent text,
  p_final_status text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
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

  -- Preserve confirmed/snoozed over generic answered if call.completed arrives after outcome
  if v_run.status in ('confirmed', 'snoozed') and p_final_status = 'answered' then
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

  if v_run.call_stage = 1 and v_rem.id is not null and v_rem.call_2_enabled then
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
$$;

REVOKE ALL ON FUNCTION public.debit_patient_voice_call_run(uuid, integer, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.debit_patient_voice_call_run(uuid, integer, text, text) TO service_role;

-- 10. Dedicated Cryptographic Voice Booking -> Payment Handoff Links (Fixes Broken Schema + Cross-Booking Hijack)
CREATE TABLE IF NOT EXISTS private.voice_payment_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  booking_reference text NOT NULL,
  token_hash bytea NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voice_payment_links_appt ON private.voice_payment_links (appointment_id);
ALTER TABLE private.voice_payment_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.voice_payment_links FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.create_voice_payment_handoff(
  p_organization_id uuid,
  p_appointment_id uuid,
  p_booking_reference text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_token text := encode(extensions.gen_random_bytes(24), 'hex');
  v_exp timestamptz := now() + interval '24 hours';
BEGIN
  INSERT INTO private.voice_payment_links (
    organization_id, appointment_id, booking_reference, token_hash, expires_at
  ) VALUES (
    p_organization_id, p_appointment_id, upper(trim(p_booking_reference)),
    extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), v_exp
  );
  RETURN jsonb_build_object('token', v_token, 'expires_at', v_exp);
END;
$$;

REVOKE ALL ON FUNCTION public.create_voice_payment_handoff(uuid, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_voice_payment_handoff(uuid, uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.resolve_voice_payment_handoff(
  p_token text,
  p_booking_reference text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_link private.voice_payment_links%rowtype;
BEGIN
  SELECT * INTO v_link
  FROM private.voice_payment_links
  WHERE token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND booking_reference = upper(trim(coalesce(p_booking_reference, '')))
    AND expires_at > now()
  LIMIT 1;

  IF v_link.id IS NULL THEN
    RETURN jsonb_build_object('valid', false);
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'organization_id', v_link.organization_id,
    'appointment_id', v_link.appointment_id,
    'booking_reference', v_link.booking_reference
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_voice_payment_handoff(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_voice_payment_handoff(text, text) TO service_role;

-- 11. Booking Payment Webhook Confirmation RPC (prevents paid-tab-close booking loss)
CREATE OR REPLACE FUNCTION public.confirm_public_payment_by_webhook(
  p_provider_order_id text,
  p_provider_payment_id text,
  p_provider text DEFAULT 'cashfree'
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_pay public.booking_payments%rowtype;
  v_appt public.appointments%rowtype;
  v_ref text;
BEGIN
  SELECT * INTO v_pay
  FROM public.booking_payments
  WHERE provider_order_id = trim(coalesce(p_provider_order_id, ''))
  FOR UPDATE;

  IF v_pay.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF v_pay.status = 'paid' THEN
    RETURN jsonb_build_object(
      'found', true,
      'already_paid', true,
      'appointment_id', v_pay.appointment_id,
      'organization_id', v_pay.organization_id
    );
  END IF;

  SELECT * INTO v_appt
  FROM public.appointments
  WHERE id = v_pay.appointment_id
  FOR UPDATE;

  IF v_appt.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF v_appt.status = 'cancelled' THEN
    -- Allow webhook settlement recovery unless slot was already rebooked
    IF EXISTS (
      SELECT 1 FROM public.appointments dup
      WHERE dup.resource_id = v_appt.resource_id
        AND dup.id <> v_appt.id
        AND dup.status IN ('confirmed', 'payment_pending')
        AND tstzrange(dup.starts_at, dup.ends_at) && tstzrange(v_appt.starts_at, v_appt.ends_at)
    ) THEN
      RETURN jsonb_build_object('found', true, 'slot_conflict', true, 'appointment_id', v_appt.id);
    END IF;
  END IF;

  UPDATE public.booking_payments
  SET status = 'paid',
      provider_payment_id = trim(p_provider_payment_id),
      paid_at = now(),
      updated_at = now()
  WHERE id = v_pay.id;

  UPDATE public.appointments
  SET status = 'confirmed',
      payment_status = CASE WHEN v_pay.payment_mode = 'deposit_online' THEN 'deposit_paid' ELSE 'paid' END,
      hold_expires_at = NULL,
      updated_at = now()
  WHERE id = v_appt.id;

  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
  VALUES (
    v_pay.organization_id, v_appt.id, 'payment_confirmed', 'system',
    jsonb_build_object('provider', p_provider, 'provider_payment_id', p_provider_payment_id, 'via', 'webhook')
  );

  PERFORM private.queue_appointment_reminders(v_appt.id);

  SELECT booking_reference INTO v_ref
  FROM private.customer_booking_access
  WHERE appointment_id = v_appt.id LIMIT 1;

  RETURN jsonb_build_object(
    'found', true,
    'already_paid', false,
    'appointment_id', v_appt.id,
    'organization_id', v_pay.organization_id,
    'booking_reference', v_ref,
    'amount_paise', v_pay.amount_paise
  );
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_public_payment_by_webhook(text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_public_payment_by_webhook(text, text, text) TO service_role;

-- 12. CarePass Multi-Device Access Tokens + 6-Digit CSPRNG OTP + Rate Limit + Session-Safe Lookup
ALTER TABLE private.patient_portal_devices
  ADD COLUMN IF NOT EXISTS access_token_hash bytea UNIQUE;

CREATE OR REPLACE FUNCTION public.exchange_patient_portal_link_v2(
  p_token text,
  p_device_token text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  v_access_token text;
  v_new_device_token text;
  v_device_trusted boolean := false;
  v_phone text;
  v_masked_phone text := '';
  v_slug text;
  v_clinic_name text;
  v_expires_at timestamptz := now() + interval '365 days';
BEGIN
  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL
    AND s.expires_at > now()
  FOR UPDATE;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'This Care Pass link is invalid or has been revoked';
  END IF;

  IF v_session.expires_at < now() + interval '30 days' THEN
    UPDATE private.patient_portal_sessions
    SET expires_at = now() + interval '50 years'
    WHERE id = v_session.id;
  END IF;

  IF nullif(trim(coalesce(p_device_token, '')), '') IS NOT NULL THEN
    SELECT true INTO v_device_trusted
    FROM private.patient_portal_devices d
    WHERE d.organization_id = v_session.organization_id
      AND d.patient_id = v_session.patient_id
      AND d.device_token_hash = extensions.digest(convert_to(p_device_token, 'UTF8'), 'sha256')
      AND d.trusted_until > now()
    LIMIT 1;
  END IF;

  IF v_session.consumed_at IS NOT NULL AND NOT coalesce(v_device_trusted, false) THEN
    SELECT p.phone INTO v_phone FROM public.patient_profiles p WHERE p.id = v_session.patient_id;
    SELECT bp.slug, coalesce(op.business_name, o.name)
    INTO v_slug, v_clinic_name
    FROM public.organizations o
    LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
    LEFT JOIN public.booking_pages bp ON bp.organization_id = o.id AND bp.active
    WHERE o.id = v_session.organization_id
    LIMIT 1;

    v_phone := regexp_replace(coalesce(v_phone, ''), '\D', '', 'g');
    IF length(v_phone) >= 4 THEN
      v_masked_phone := '••••••' || right(v_phone, 4);
    END IF;

    RETURN jsonb_build_object(
      'requires_otp', true,
      'session_id', v_session.id,
      'organization_id', v_session.organization_id,
      'masked_phone', v_masked_phone,
      'clinic_name', coalesce(v_clinic_name, 'Clinic'),
      'booking_slug', v_slug
    );
  END IF;

  v_access_token := encode(extensions.gen_random_bytes(32), 'hex');
  IF NOT coalesce(v_device_trusted, false) THEN
    v_new_device_token := encode(extensions.gen_random_bytes(32), 'hex');
    INSERT INTO private.patient_portal_devices (organization_id, patient_id, device_token_hash, access_token_hash, trusted_until)
    VALUES (
      v_session.organization_id,
      v_session.patient_id,
      extensions.digest(convert_to(v_new_device_token, 'UTF8'), 'sha256'),
      extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256'),
      v_expires_at
    );
  ELSE
    UPDATE private.patient_portal_devices
    SET trusted_until = v_expires_at,
        last_used_at = now(),
        access_token_hash = extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256')
    WHERE organization_id = v_session.organization_id
      AND patient_id = v_session.patient_id
      AND device_token_hash = extensions.digest(convert_to(p_device_token, 'UTF8'), 'sha256');
  END IF;

  UPDATE private.patient_portal_sessions
  SET consumed_at = coalesce(consumed_at, now()),
      last_accessed_at = now(),
      access_token_hash = coalesce(access_token_hash, extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256'))
  WHERE id = v_session.id;

  RETURN jsonb_build_object(
    'requires_otp', false,
    'access_token', v_access_token,
    'device_token', v_new_device_token,
    'expires_at', v_expires_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.request_care_pass_device_otp(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  v_patient public.patient_profiles%rowtype;
  v_otp text;
  v_rand_bytes bytea;
  v_rand_int bigint;
  v_phone text;
  v_clinic_name text;
  v_recent_count integer := 0;
BEGIN
  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL AND s.expires_at > now()
  FOR UPDATE;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Care Pass link not found';
  END IF;

  SELECT count(*) INTO v_recent_count
  FROM private.patient_portal_otp_challenges
  WHERE session_id = v_session.id
    AND created_at > now() - interval '15 minutes';

  IF v_recent_count >= 3 THEN
    RAISE EXCEPTION 'Too many OTP requests. Please wait 15 minutes before retrying.';
  END IF;

  -- Check if latest challenge exceeded attempts in the last 30 minutes
  IF EXISTS (
    SELECT 1 FROM private.patient_portal_otp_challenges c
    WHERE c.session_id = v_session.id
      AND c.attempts >= 5
      AND c.created_at > now() - interval '30 minutes'
  ) THEN
    RAISE EXCEPTION 'OTP verification temporarily locked due to too many failed attempts.';
  END IF;

  SELECT * INTO v_patient FROM public.patient_profiles WHERE id = v_session.patient_id;
  v_phone := regexp_replace(coalesce(v_patient.phone, v_patient.primary_contact_phone, ''), '\D', '', 'g');
  IF length(v_phone) < 10 THEN
    RAISE EXCEPTION 'No verified mobile number on profile';
  END IF;

  SELECT coalesce(op.business_name, o.name) INTO v_clinic_name
  FROM public.organizations o
  LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
  WHERE o.id = v_session.organization_id;

  -- 6-digit CSPRNG OTP using extensions.gen_random_bytes
  v_rand_bytes := extensions.gen_random_bytes(4);
  v_rand_int := (
    (get_byte(v_rand_bytes, 0)::bigint << 24) |
    (get_byte(v_rand_bytes, 1)::bigint << 16) |
    (get_byte(v_rand_bytes, 2)::bigint << 8)  |
    get_byte(v_rand_bytes, 3)::bigint
  );
  v_otp := (100000 + (v_rand_int % 900000))::text;

  -- Invalidate prior unverified challenges so old codes cannot replay
  UPDATE private.patient_portal_otp_challenges
  SET expires_at = now()
  WHERE session_id = v_session.id AND verified_at IS NULL AND expires_at > now();

  INSERT INTO private.patient_portal_otp_challenges(session_id, organization_id, patient_id, otp_hash, expires_at)
  VALUES (
    v_session.id, v_session.organization_id, v_session.patient_id,
    extensions.digest(convert_to(v_otp, 'UTF8'), 'sha256'),
    now() + interval '10 minutes'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'otp', v_otp,
    'phone', v_phone,
    'patient_name', coalesce(v_patient.full_name, 'Patient'),
    'organization_id', v_session.organization_id,
    'clinic_name', coalesce(v_clinic_name, 'Clinic')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_care_pass_device_otp(p_token text, p_otp text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  v_challenge private.patient_portal_otp_challenges%rowtype;
  v_access_token text;
  v_device_token text;
  v_expires_at timestamptz := now() + interval '365 days';
BEGIN
  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL AND s.expires_at > now()
  FOR UPDATE;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Care Pass link not found';
  END IF;

  SELECT * INTO v_challenge
  FROM private.patient_portal_otp_challenges c
  WHERE c.session_id = v_session.id
    AND c.verified_at IS NULL
    AND c.expires_at > now()
  ORDER BY c.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_challenge.id IS NULL THEN
    RAISE EXCEPTION 'OTP expired. Request a fresh code.';
  END IF;
  IF v_challenge.attempts >= 5 THEN
    RAISE EXCEPTION 'Too many incorrect OTP attempts. Request a new code later.';
  END IF;

  IF v_challenge.otp_hash <> extensions.digest(convert_to(trim(coalesce(p_otp, '')), 'UTF8'), 'sha256') THEN
    UPDATE private.patient_portal_otp_challenges SET attempts = attempts + 1 WHERE id = v_challenge.id;
    RAISE EXCEPTION 'Incorrect 6-digit OTP.';
  END IF;

  UPDATE private.patient_portal_otp_challenges SET verified_at = now() WHERE id = v_challenge.id;

  v_access_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_device_token := encode(extensions.gen_random_bytes(32), 'hex');

  INSERT INTO private.patient_portal_devices (organization_id, patient_id, device_token_hash, access_token_hash, trusted_until)
  VALUES (
    v_session.organization_id, v_session.patient_id,
    extensions.digest(convert_to(v_device_token, 'UTF8'), 'sha256'),
    extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256'),
    v_expires_at
  );

  UPDATE private.patient_portal_sessions
  SET consumed_at = coalesce(consumed_at, now()),
      last_accessed_at = now(),
      access_token_hash = coalesce(access_token_hash, extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256'))
  WHERE id = v_session.id;

  RETURN jsonb_build_object(
    'ok', true,
    'access_token', v_access_token,
    'device_token', v_device_token,
    'expires_at', v_expires_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_patient_portal(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  v_device private.patient_portal_devices%rowtype;
  v_tok_hash bytea := extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256');
  v_result jsonb;
  v_primary_doctor text;
  v_has_post_visit boolean := false;
  v_booking_slug text;
BEGIN
  SELECT * INTO v_device
  FROM private.patient_portal_devices d
  WHERE d.access_token_hash = v_tok_hash AND d.trusted_until > now()
  LIMIT 1;

  IF v_device.id IS NOT NULL THEN
    UPDATE private.patient_portal_devices SET last_used_at = now() WHERE id = v_device.id;
    SELECT * INTO v_session
    FROM private.patient_portal_sessions s
    WHERE s.organization_id = v_device.organization_id
      AND s.patient_id = v_device.patient_id
      AND s.revoked_at IS NULL
      AND s.expires_at > now()
    ORDER BY s.last_accessed_at DESC NULLS LAST, s.created_at DESC
    LIMIT 1;
  ELSE
    SELECT * INTO v_session
    FROM private.patient_portal_sessions s
    WHERE s.access_token_hash = v_tok_hash
      AND s.revoked_at IS NULL AND s.consumed_at IS NOT NULL AND s.expires_at > now();
  END IF;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'This secure session is invalid or has expired';
  END IF;

  UPDATE private.patient_portal_sessions SET last_accessed_at = now() WHERE id = v_session.id;

  SELECT r.name INTO v_primary_doctor
  FROM public.appointments a
  JOIN public.booking_resources r ON r.id = a.resource_id
  WHERE a.organization_id = v_session.organization_id AND a.patient_id = v_session.patient_id
  ORDER BY a.starts_at DESC LIMIT 1;

  SELECT slug INTO v_booking_slug
  FROM public.booking_pages
  WHERE organization_id = v_session.organization_id AND active
  LIMIT 1;

  SELECT (
    EXISTS(SELECT 1 FROM public.appointments a WHERE a.organization_id = v_session.organization_id AND a.patient_id = v_session.patient_id AND a.status = 'completed')
    OR EXISTS(SELECT 1 FROM public.patient_encounters e WHERE e.organization_id = v_session.organization_id AND e.patient_id = v_session.patient_id)
    OR EXISTS(SELECT 1 FROM public.prescriptions rx WHERE rx.organization_id = v_session.organization_id AND rx.patient_id = v_session.patient_id AND rx.status = 'issued')
  ) INTO v_has_post_visit;

  SELECT jsonb_build_object(
    'scope', v_session.scope,
    'expires_at', v_session.expires_at,
    'care_pass_stage', CASE WHEN v_has_post_visit THEN 'active_care_pass' ELSE 'pre_visit' END,
    'pwa_installed_at', v_session.pwa_installed_at,
    'booking_slug', v_booking_slug,
    'patient', jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'age', p.age, 'locality', p.locality, 'pincode', p.pincode, 'phone', p.phone
    ),
    'primary_doctor', coalesce(v_primary_doctor, 'Attending Physician'),
    'business', coalesce(op.business_name, o.name),
    'organization', jsonb_build_object('id', o.id, 'name', coalesce(op.business_name, o.name), 'slug', v_booking_slug),
    'appointments', CASE WHEN v_session.scope IN ('bookings', 'all') THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id, 'booking_reference', ca.booking_reference, 'starts_at', a.starts_at, 'ends_at', a.ends_at,
        'status', a.status, 'payment_status', a.payment_status, 'service_id', a.service_id, 'location_id', a.location_id,
        'resource_id', a.resource_id, 'service', sv.name, 'price_paise', coalesce(pls.price_paise, sv.price_paise),
        'location', l.name, 'provider', r.name, 'slug', v_booking_slug,
        'payment', CASE WHEN pay.id IS NULL THEN null ELSE jsonb_build_object(
          'mode', pay.payment_mode, 'amount_paise', pay.amount_paise, 'currency', pay.currency, 'status', pay.status, 'paid_at', pay.paid_at
        ) END
      ) ORDER BY a.starts_at DESC)
      FROM public.appointments a
      JOIN public.organization_services sv ON sv.id = a.service_id
      JOIN public.business_locations l ON l.id = a.location_id
      JOIN public.booking_resources r ON r.id = a.resource_id
      LEFT JOIN private.customer_booking_access ca ON ca.appointment_id = a.id
      LEFT JOIN public.provider_location_assignments pla ON pla.organization_id = a.organization_id AND pla.resource_id = a.resource_id AND pla.location_id = a.location_id AND pla.active
      LEFT JOIN public.provider_location_services pls ON pls.assignment_id = pla.id AND pls.service_id = a.service_id AND pls.active
      LEFT JOIN public.booking_payments pay ON pay.appointment_id = a.id
      WHERE a.organization_id = v_session.organization_id AND a.patient_id = v_session.patient_id AND a.starts_at > now() - interval '2 years'
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'visits', CASE WHEN v_session.scope IN ('records', 'all') AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', e.id, 'occurred_at', e.occurred_at, 'encounter_type', e.encounter_type, 'follow_up_at', e.follow_up_at, 'follow_up_status', e.follow_up_status) ORDER BY e.occurred_at DESC)
      FROM (SELECT * FROM public.patient_encounters WHERE organization_id = v_session.organization_id AND patient_id = v_session.patient_id ORDER BY occurred_at DESC LIMIT 20) e
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'prescriptions', CASE WHEN v_session.scope IN ('records', 'all') AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', rx.id, 'prescription_number', rx.prescription_number, 'issued_at', rx.issued_at,
        'diagnosis', rx.diagnosis, 'advice', rx.advice, 'tests_requested', rx.tests_requested, 'follow_up_at', rx.follow_up_at,
        'items', coalesce((
          SELECT jsonb_agg(jsonb_build_object('medicine_name', i.medicine_name, 'dosage', i.dosage, 'frequency', i.frequency, 'duration', i.duration, 'instructions', i.instructions) ORDER BY i.sort_order)
          FROM public.prescription_items i WHERE i.prescription_id = rx.id
        ), '[]'::jsonb)
      ) ORDER BY rx.issued_at DESC)
      FROM (SELECT * FROM public.prescriptions WHERE organization_id = v_session.organization_id AND patient_id = v_session.patient_id AND status = 'issued' ORDER BY issued_at DESC LIMIT 20) rx
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'care_plans', CASE WHEN v_session.scope IN ('records', 'all') AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', cp.id, 'title', cp.title, 'plan_type', cp.plan_type, 'status', cp.status, 'starts_on', cp.starts_on, 'target_date', cp.target_date, 'next_review_at', cp.next_review_at, 'reminder_status', cr.status, 'reminder_scheduled_for', cr.scheduled_for) ORDER BY cp.created_at DESC)
      FROM (SELECT * FROM public.patient_care_plans WHERE organization_id = v_session.organization_id AND patient_id = v_session.patient_id AND status IN ('active', 'paused', 'completed') ORDER BY created_at DESC LIMIT 20) cp
      LEFT JOIN public.care_reminders cr ON cr.care_plan_id = cp.id
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'documents', CASE WHEN v_session.scope IN ('records', 'all') AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'document_type', d.document_type, 'storage_path', d.storage_path, 'file_url', d.file_url, 'mime_type', d.mime_type, 'file_size_bytes', d.file_size_bytes, 'uploaded_by_patient', coalesce(d.uploaded_by_patient, false), 'created_at', d.created_at) ORDER BY d.created_at DESC)
      FROM public.patient_documents d WHERE d.organization_id = v_session.organization_id AND d.patient_id = v_session.patient_id LIMIT 50
    ), '[]'::jsonb) ELSE '[]'::jsonb END
  ) INTO v_result
  FROM public.patient_profiles p
  JOIN public.organizations o ON o.id = p.organization_id
  LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
  WHERE p.id = v_session.patient_id AND p.organization_id = v_session.organization_id;

  RETURN v_result;
END;
$$;

-- 13. Real-Time Expired Voice Hold Sweeper (remove 30m cutoff + schedule pg_cron every 1 min)
CREATE OR REPLACE FUNCTION public.finalize_expired_voice_booking_holds()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_appt public.appointments%rowtype;
  v_auto_confirmed integer := 0;
  v_expired_released jsonb := '[]'::jsonb;
  v_slug text;
BEGIN
  v_auto_confirmed := private.expire_stale_payment_holds(NULL);

  FOR v_appt IN
    SELECT a.* FROM public.appointments a
    WHERE a.status = 'cancelled'
      AND coalesce(a.metadata->>'voice_hold', 'false') = 'true'
      AND coalesce(a.metadata->>'fallback_pay_at_clinic', 'false') = 'false'
      AND coalesce(a.metadata->>'expiry_notice_sent', 'false') = 'false'
      AND a.created_at > now() - interval '7 days'
    FOR UPDATE SKIP LOCKED
  LOOP
    SELECT slug INTO v_slug FROM public.booking_pages WHERE organization_id = v_appt.organization_id AND active LIMIT 1;

    UPDATE public.appointments
    SET metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('expiry_notice_sent', true)
    WHERE id = v_appt.id;

    v_expired_released := v_expired_released || jsonb_build_array(jsonb_build_object(
      'appointment_id', v_appt.id,
      'organization_id', v_appt.organization_id,
      'customer_name', v_appt.customer_name,
      'customer_phone', v_appt.customer_phone,
      'slug', v_slug
    ));
  END LOOP;

  RETURN jsonb_build_object(
    'auto_confirmed_pay_at_clinic', v_auto_confirmed,
    'expired_released', v_expired_released
  );
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'expire-stale-payment-holds-1m') THEN
      PERFORM cron.schedule('expire-stale-payment-holds-1m', '* * * * *', 'SELECT private.expire_stale_payment_holds(NULL);');
    END IF;
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
