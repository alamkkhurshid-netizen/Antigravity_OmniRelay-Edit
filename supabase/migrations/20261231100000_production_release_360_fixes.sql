-- ============================================================================
-- Production Release 360° Hardening:
-- 1) Lock extra->>'status' in member_self_update_rules (no self-reactivation)
-- 2) Enforce 0% Meta direct-pay protection in billing.record_and_deduct for WhatsApp
-- 3) Fix cf_sub_% placeholder window in activate_saas_subscription for Month 2+ renewals
-- 4) Clear mandate_gateway / mandate_subscription_id / mandate_status on free downgrade
-- ============================================================================

-- 1. Prevent deactivated staff with active JWTs from self-reactivating via PostgREST
CREATE OR REPLACE FUNCTION public.member_self_update_rules(
  p_id uuid,
  p_user_id uuid,
  p_organization_id uuid,
  p_ai boolean,
  p_extra jsonb
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM public.agents
    WHERE id = p_id
      AND user_id = p_user_id
      AND organization_id = p_organization_id
      AND ai = p_ai
      AND coalesce(extra->>'role', 'member') = coalesce(p_extra->>'role', 'member')
      AND coalesce(extra->>'status', 'active') = coalesce(p_extra->>'status', 'active')
  );
END;
$fn$;

-- 2. Enforce strict 0% WhatsApp wallet non-debit (clinics pay Meta directly; log ledger telemetry safely)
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
AS $fn$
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

  -- Clinics pay Meta directly for WhatsApp Cloud API (0% markup); never debit prepaid Voice wallet for whatsapp
  IF coalesce(v_charging_active, false) = true AND lower(coalesce(p_channel, 'whatsapp')) <> 'whatsapp' THEN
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
    'skipped_shadow', (NOT coalesce(v_charging_active, false) OR lower(coalesce(p_channel, 'whatsapp')) = 'whatsapp'),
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
$fn$;

REVOKE ALL ON FUNCTION billing.record_and_deduct(uuid, text, text, text, text, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION billing.record_and_deduct(uuid, text, text, text, text, integer) TO service_role;

-- 3. Fix cf_sub_% placeholder renewal window in activate_saas_subscription
CREATE OR REPLACE FUNCTION public.activate_saas_subscription(
  p_provider_order_id text,
  p_provider_payment_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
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
  v_is_trial_first_charge boolean := false;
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
    IF v_order.provider_payment_id LIKE 'cf_sub_%'
       AND coalesce(v_order.period_start, v_order.paid_at, now()) + interval '7 days' > now() THEN
      UPDATE public.saas_billing_orders
      SET provider_payment_id = p_provider_payment_id, updated_at = v_start
      WHERE id = v_order.id;
      UPDATE public.entitlements
      SET voice_minutes_quota_override = NULL, updated_at = v_start
      WHERE organization_id = v_order.organization_id;
      RETURN jsonb_build_object('status', 'active', 'already_processed', true, 'plan_id', v_order.plan_id, 'period_end', coalesce(v_ent.current_period_end, v_order.period_end));
    END IF;
    IF coalesce((v_order.metadata->>'trial_mandate')::boolean, false) = true
       AND nullif(trim(coalesce(v_order.provider_payment_id, '')), '') IS NULL THEN
      v_is_trial_first_charge := true;
    ELSIF p_provider_order_id LIKE 'sub_%' OR coalesce(v_order.metadata->>'billing_mode', '') = 'autopay' THEN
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
        metadata = CASE
          WHEN v_is_trial_first_charge THEN coalesce(metadata, '{}'::jsonb) || jsonb_build_object('trial_converted_at', v_start)
          ELSE metadata
        END,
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
      mandate_gateway = CASE WHEN p_provider_order_id LIKE 'sub_%' THEN v_order.provider ELSE mandate_gateway END,
      mandate_subscription_id = CASE WHEN p_provider_order_id LIKE 'sub_%' THEN p_provider_order_id ELSE mandate_subscription_id END,
      mandate_status = CASE WHEN p_provider_order_id LIKE 'sub_%' THEN 'authorized' ELSE mandate_status END,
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
      extra = CASE
        WHEN nullif(trim(coalesce(v_order.customer_gstin, '')), '') IS NOT NULL THEN
          coalesce(extra, '{}'::jsonb) || jsonb_build_object(
            'billing',
            coalesce(extra->'billing', '{}'::jsonb) || jsonb_build_object('gstin', upper(trim(v_order.customer_gstin)))
          )
        ELSE extra
      END,
      updated_at = v_start
  WHERE id = v_order.organization_id
  RETURNING * INTO v_org;

  IF v_voice_enabled AND v_org.id IS NOT NULL THEN
    INSERT INTO public.voice_agent_configs (
      org_id, clinic_name, virtual_number, emergency_fallback_number, forwarding_phone_number, operating_hours, is_active
    ) VALUES (
      v_org.id,
      coalesce(nullif(trim(v_org.name), ''), 'Synthycon Clinic'),
      '',
      coalesce((SELECT primary_phone FROM public.onboarding_profiles WHERE organization_id = v_org.id LIMIT 1), ''),
      coalesce((SELECT primary_phone FROM public.onboarding_profiles WHERE organization_id = v_org.id LIMIT 1), ''),
      jsonb_build_object(
        'mon_sat', '09:00 - 19:00',
        'sunday', 'closed',
        '_persona_settings', jsonb_build_object('bot_name', 'Maya', 'onboarding_completed', false)
      ),
      true
    )
    ON CONFLICT (org_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'status', 'active',
    'renewal', v_is_renewal,
    'trial_converted', v_is_trial_first_charge,
    'plan_id', v_plan.id,
    'plan_name', v_plan.name,
    'geo_ai_growth', v_geo_enabled,
    'branches', v_max_locations,
    'voice_minutes_quota', v_plan.voice_minutes_quota,
    'period_start', v_start,
    'period_end', v_end
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.activate_saas_subscription(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_saas_subscription(text, text) TO service_role;

-- 4. Clear stale mandate fields cleanly when downgrading to Free plan
CREATE OR REPLACE FUNCTION public.activate_free_saas_plan(
  p_organization_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_plan public.saas_plans%rowtype;
  v_start timestamptz := now();
BEGIN
  SELECT * INTO v_plan FROM public.saas_plans WHERE id = 'free' AND active;
  IF v_plan.id IS NULL THEN RAISE EXCEPTION 'Free plan row missing'; END IF;

  UPDATE public.entitlements
  SET plan_id = 'free',
      max_workspaces = v_plan.max_locations,
      max_seats = v_plan.max_seats,
      conversations_quota = v_plan.conversations_quota,
      channels = v_plan.channels,
      features = v_plan.features,
      status = 'active',
      trial_ends_at = NULL,
      current_period_end = NULL,
      grace_ends_at = NULL,
      voice_minutes_used = 0,
      voice_cycle_started_at = v_start,
      voice_minutes_quota_override = NULL,
      cancel_at_period_end = false,
      mandate_gateway = NULL,
      mandate_subscription_id = NULL,
      mandate_status = 'none',
      updated_at = v_start
  WHERE organization_id = p_organization_id;

  UPDATE public.organizations
  SET geo_audit_enabled = false,
      premium_admin_agent_active = false,
      premium_growth_agent_active = false,
      morning_brief_enabled = false,
      updated_at = v_start
  WHERE id = p_organization_id;

  RETURN jsonb_build_object('status', 'active', 'plan_id', 'free');
END;
$fn$;

REVOKE ALL ON FUNCTION public.activate_free_saas_plan(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_free_saas_plan(uuid) TO service_role;
