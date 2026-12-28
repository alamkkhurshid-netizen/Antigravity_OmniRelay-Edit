-- ============================================================================
-- 360° SaaS Subscription Hardening:
-- 1) Fix GST saas_invoices trigger (skip ₹0 trial mandates, issue on renewal INSERTs, use SYN- prefix)
-- 2) Clean up any false trial invoice rows without a real provider_payment_id
-- 3) Handle Day-7 first real charge cleanly on trial_mandate orders + cancel_at_period_end expiry
-- 4) Add owner/admin RPC to save Tax / GST billing profile (GSTIN, State Code, Address, Email)
-- ============================================================================

-- 0. Ensure order GST columns exist idempotently across environments
ALTER TABLE public.saas_billing_orders
  ADD COLUMN IF NOT EXISTS base_amount_paise integer,
  ADD COLUMN IF NOT EXISTS gst_amount_paise integer,
  ADD COLUMN IF NOT EXISTS customer_gstin text;

-- 1. Trigger: issue SYN-YYYYMM-XXXXXX invoice ONLY for actual paid charges (INSERT or UPDATE)
CREATE OR REPLACE FUNCTION private.issue_saas_invoice_after_payment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_subtotal integer;
  v_tax integer;
  v_is_trial_unpaid boolean;
BEGIN
  v_is_trial_unpaid := coalesce((new.metadata->>'trial_mandate')::boolean, false)
    AND nullif(trim(coalesce(new.provider_payment_id, '')), '') IS NULL;

  IF new.status = 'paid'
     AND NOT v_is_trial_unpaid
     AND (
       TG_OP = 'INSERT'
       OR old.status IS DISTINCT FROM 'paid'
       OR (nullif(trim(coalesce(old.provider_payment_id, '')), '') IS NULL AND nullif(trim(coalesce(new.provider_payment_id, '')), '') IS NOT NULL)
     ) THEN
    v_subtotal := coalesce(new.base_amount_paise, round(new.amount_paise / 1.18)::integer);
    v_tax := coalesce(new.gst_amount_paise, greatest(0, new.amount_paise - v_subtotal));
    INSERT INTO public.saas_invoices(
      organization_id, billing_order_id, invoice_number, plan_id,
      subtotal_paise, tax_paise, total_paise, currency, issued_at, period_start, period_end, metadata
    ) VALUES (
      new.organization_id,
      new.id,
      'SYN-' || to_char(coalesce(new.paid_at, now()) AT TIME ZONE 'Asia/Kolkata', 'YYYYMM') || '-' || lpad(nextval('private.saas_invoice_number_seq')::text, 6, '0'),
      new.plan_id,
      greatest(1, v_subtotal),
      greatest(0, v_tax),
      new.amount_paise,
      new.currency,
      coalesce(new.paid_at, now()),
      coalesce(new.period_start, now()),
      coalesce(new.period_end, now() + interval '1 month'),
      jsonb_build_object(
        'provider', new.provider,
        'provider_payment_id', new.provider_payment_id,
        'customer_gstin', new.customer_gstin
      )
    )
    ON CONFLICT (billing_order_id) DO NOTHING;
  END IF;
  RETURN new;
END;
$fn$;

DROP TRIGGER IF EXISTS issue_saas_invoice_after_payment ON public.saas_billing_orders;
CREATE TRIGGER issue_saas_invoice_after_payment
AFTER INSERT OR UPDATE OF status, provider_payment_id ON public.saas_billing_orders
FOR EACH ROW EXECUTE FUNCTION private.issue_saas_invoice_after_payment();

-- Clean any bogus saas_invoices created solely from ₹1 free-trial mandate auths (₹0 billed)
DELETE FROM public.saas_invoices si
USING public.saas_billing_orders sbo
WHERE si.billing_order_id = sbo.id
  AND coalesce((sbo.metadata->>'trial_mandate')::boolean, false) = true
  AND nullif(trim(coalesce(sbo.provider_payment_id, '')), '') IS NULL;

-- Backfill any real paid renewal/order rows that missed saas_invoices
INSERT INTO public.saas_invoices(
  organization_id, billing_order_id, invoice_number, plan_id,
  subtotal_paise, tax_paise, total_paise, currency, issued_at, period_start, period_end, metadata
)
SELECT
  o.organization_id,
  o.id,
  'SYN-' || to_char(coalesce(o.paid_at, o.created_at) AT TIME ZONE 'Asia/Kolkata', 'YYYYMM') || '-' || lpad(nextval('private.saas_invoice_number_seq')::text, 6, '0'),
  o.plan_id,
  greatest(1, coalesce(o.base_amount_paise, round(o.amount_paise / 1.18)::integer)),
  greatest(0, coalesce(o.gst_amount_paise, o.amount_paise - round(o.amount_paise / 1.18)::integer)),
  o.amount_paise,
  o.currency,
  coalesce(o.paid_at, o.created_at),
  coalesce(o.period_start, o.paid_at, o.created_at),
  coalesce(o.period_end, coalesce(o.paid_at, o.created_at) + interval '1 month'),
  jsonb_build_object('provider', o.provider, 'provider_payment_id', o.provider_payment_id, 'customer_gstin', o.customer_gstin)
FROM public.saas_billing_orders o
WHERE o.status = 'paid'
  AND NOT (coalesce((o.metadata->>'trial_mandate')::boolean, false) AND nullif(trim(coalesce(o.provider_payment_id, '')), '') IS NULL)
ON CONFLICT (billing_order_id) DO NOTHING;

-- 2. Update activate_saas_subscription: treat Day-7 first real charge on trial_mandate seamlessly as Cycle 1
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
    IF v_order.provider_payment_id LIKE 'cf_sub_%' THEN
      UPDATE public.saas_billing_orders
      SET provider_payment_id = p_provider_payment_id, updated_at = v_start
      WHERE id = v_order.id;
      UPDATE public.entitlements
      SET voice_minutes_quota_override = NULL, updated_at = v_start
      WHERE organization_id = v_order.organization_id;
      RETURN jsonb_build_object('status', 'active', 'already_processed', true, 'plan_id', v_order.plan_id, 'period_end', coalesce(v_ent.current_period_end, v_order.period_end));
    END IF;
    -- Day-7 first actual charge converting an authorized 7-day trial mandate into paid Cycle 1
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

-- 3. Honor cancel_at_period_end transitions & past_due grace expiry cleanly in daily cron RPC
CREATE OR REPLACE FUNCTION private.materialize_billing_notices()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_count integer := 0;
  v_added integer := 0;
BEGIN
  INSERT INTO public.billing_notice_events(organization_id, notice_type, channel, recipient, scheduled_for, metadata)
  SELECT e.organization_id, x.notice_type, 'in_app', null, x.scheduled_for,
    jsonb_build_object('trial_ends_at', e.trial_ends_at)
  FROM public.entitlements e
  CROSS JOIN LATERAL (VALUES
    ('trial_3_days'::text, date_trunc('minute', e.trial_ends_at - interval '3 days')),
    ('trial_1_day'::text, date_trunc('minute', e.trial_ends_at - interval '1 day')),
    ('trial_expired'::text, date_trunc('minute', e.trial_ends_at))
  ) x(notice_type, scheduled_for)
  WHERE e.status = 'trialing'
    AND e.trial_ends_at IS NOT NULL
    AND x.scheduled_for <= now() + interval '4 days'
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  INSERT INTO public.billing_notice_events(organization_id, notice_type, channel, recipient, scheduled_for, metadata)
  SELECT e.organization_id, 'renewal_due', 'in_app', null,
    date_trunc('minute', e.current_period_end - interval '3 days'),
    jsonb_build_object('current_period_end', e.current_period_end, 'grace_ends_at', e.grace_ends_at)
  FROM public.entitlements e
  WHERE e.status IN ('active', 'past_due')
    AND coalesce(e.cancel_at_period_end, false) = false
    AND e.current_period_end IS NOT NULL
    AND e.current_period_end - interval '3 days' <= now() + interval '4 days'
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS v_added = ROW_COUNT;
  v_count := v_count + v_added;

  -- Expired cancelled subscriptions/trials transition cleanly once period/trial ends
  UPDATE public.entitlements
  SET status = CASE WHEN coalesce(cancel_at_period_end, false) = true THEN 'cancelled' ELSE 'expired' END,
      updated_at = now()
  WHERE status = 'trialing' AND trial_ends_at IS NOT NULL AND trial_ends_at < now();

  UPDATE public.entitlements
  SET status = 'cancelled', updated_at = now()
  WHERE status = 'active' AND coalesce(cancel_at_period_end, false) = true
    AND current_period_end IS NOT NULL AND current_period_end < now();

  -- Active unpaid renewals past current_period_end enter past_due with grace window
  UPDATE public.entitlements
  SET status = 'past_due',
      grace_ends_at = greatest(coalesce(grace_ends_at, current_period_end + interval '3 days'), current_period_end + interval '3 days'),
      updated_at = now()
  WHERE status = 'active'
    AND coalesce(cancel_at_period_end, false) = false
    AND current_period_end IS NOT NULL
    AND current_period_end < now();

  UPDATE public.entitlements
  SET status = 'expired', updated_at = now()
  WHERE status = 'past_due' AND grace_ends_at IS NOT NULL AND grace_ends_at < now();

  RETURN v_count;
END;
$fn$;

REVOKE ALL ON FUNCTION private.materialize_billing_notices() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.materialize_billing_notices() TO service_role;

-- 4. Organization GST & Billing Profile RPC (for owner/admin self-serve updates)
CREATE OR REPLACE FUNCTION public.update_organization_billing_profile(
  p_organization_id uuid,
  p_gstin text DEFAULT NULL,
  p_state_code text DEFAULT NULL,
  p_billing_email text DEFAULT NULL,
  p_billing_address text DEFAULT NULL,
  p_billing_phone text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_user_id uuid := auth.uid();
  v_clean_gstin text := nullif(upper(trim(coalesce(p_gstin, ''))), '');
  v_clean_state text := nullif(trim(coalesce(p_state_code, '')), '');
  v_clean_email text := nullif(lower(trim(coalesce(p_billing_email, ''))), '');
  v_clean_addr text := nullif(trim(coalesce(p_billing_address, '')), '');
  v_clean_phone text := nullif(trim(coalesce(p_billing_phone, '')), '');
  v_billing_obj jsonb;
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

  IF v_clean_gstin IS NOT NULL AND v_clean_gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$' THEN
    RAISE EXCEPTION 'Invalid 15-character GSTIN format (e.g. 27ABCDE1234F1Z5).';
  END IF;

  IF v_clean_state IS NULL AND v_clean_gstin IS NOT NULL THEN
    v_clean_state := substr(v_clean_gstin, 1, 2);
  END IF;

  IF v_clean_state IS NOT NULL AND v_clean_state !~ '^(0[1-9]|[1-2][0-9]|3[0-8])$' THEN
    RAISE EXCEPTION 'Invalid 2-digit Indian GST State Code (01-38).';
  END IF;

  IF v_clean_email IS NOT NULL AND v_clean_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' THEN
    RAISE EXCEPTION 'Invalid billing email address.';
  END IF;

  v_billing_obj := jsonb_strip_nulls(jsonb_build_object(
    'gstin', v_clean_gstin,
    'state_code', coalesce(v_clean_state, '19'),
    'email', v_clean_email,
    'address', left(v_clean_addr, 300),
    'phone', left(v_clean_phone, 30),
    'updated_at', now()
  ));

  UPDATE public.organizations
  SET extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object('billing', v_billing_obj),
      updated_at = now()
  WHERE id = p_organization_id;

  RETURN jsonb_build_object('ok', true, 'billing', v_billing_obj);
END;
$fn$;

REVOKE ALL ON FUNCTION public.update_organization_billing_profile(uuid, text, text, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_organization_billing_profile(uuid, text, text, text, text, text) TO authenticated, service_role;
