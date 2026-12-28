-- ============================================================================
-- Allow verified trial mandate attachment on legacy-initialized workspaces
-- (e.g. launch/free with mandate_status = 'none') & sync saas_billing_orders
-- ============================================================================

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
AS $fn$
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
  v_clinic_name text;
  v_primary_phone text;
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

  -- Skip ONLY if the workspace is already on a paid/active cycle with a verified mandate
  -- (or an active paid period without a new mandate transition).
  IF v_ent.status NOT IN ('trialing', 'free')
     AND (
       p_mandate_subscription_id IS NULL
       OR v_ent.mandate_status = 'authorized'
       OR (v_ent.mandate_subscription_id IS NOT NULL AND v_ent.mandate_subscription_id <> p_mandate_subscription_id)
     ) THEN
    RETURN jsonb_build_object('skipped', true, 'reason', 'already_active_subscription', 'plan_id', v_ent.plan_id);
  END IF;

  INSERT INTO billing.tenant_wallets (organization_id, balance_paise)
  VALUES (p_organization_id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  SELECT extra INTO v_org_extra FROM public.organizations WHERE id = p_organization_id FOR UPDATE;
  IF coalesce((v_org_extra->>'trial_plan_locked')::boolean, false)
     OR coalesce(v_ent.voice_minutes_used, 0) > 0 THEN
    IF p_mandate_subscription_id IS NOT NULL
       AND (v_ent.mandate_subscription_id IS NULL OR v_ent.mandate_status <> 'authorized')
       AND (v_norm_plan = v_ent.plan_id OR v_ent.plan_id IN ('launch', 'free')) THEN
      UPDATE public.entitlements
      SET status = CASE WHEN status IN ('active', 'trialing') AND v_norm_plan = plan_id THEN status ELSE 'trialing' END,
          plan_id = v_norm_plan,
          mandate_gateway = p_mandate_gateway,
          mandate_subscription_id = p_mandate_subscription_id,
          mandate_status = 'authorized',
          trial_started_at = coalesce(trial_started_at, now()),
          trial_ends_at = coalesce(trial_ends_at, now() + interval '7 days'),
          updated_at = now()
      WHERE organization_id = p_organization_id;

      UPDATE public.saas_billing_orders
      SET status = 'paid',
          paid_at = coalesce(paid_at, now()),
          metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('mandate_authorized_at', now()),
          updated_at = now()
      WHERE organization_id = p_organization_id
        AND provider_order_id = p_mandate_subscription_id
        AND status = 'pending';

      RETURN jsonb_build_object('status', 'trialing', 'plan_id', v_norm_plan, 'mandate_attached', true);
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
      status = 'trialing',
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

  IF p_mandate_subscription_id IS NOT NULL THEN
    UPDATE public.saas_billing_orders
    SET status = 'paid',
        paid_at = coalesce(paid_at, now()),
        metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('mandate_authorized_at', now()),
        updated_at = now()
    WHERE organization_id = p_organization_id
      AND provider_order_id = p_mandate_subscription_id
      AND status = 'pending';
  END IF;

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
    SELECT
      coalesce(nullif(trim(o.name), ''), 'Synthycon Clinic'),
      coalesce(op.primary_phone, '')
    INTO v_clinic_name, v_primary_phone
    FROM public.organizations o
    LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
    WHERE o.id = p_organization_id;

    INSERT INTO public.voice_agent_configs (
      org_id,
      clinic_name,
      virtual_number,
      emergency_fallback_number,
      forwarding_phone_number,
      operating_hours,
      is_active
    ) VALUES (
      p_organization_id,
      coalesce(v_clinic_name, 'Synthycon Clinic'),
      '',
      coalesce(v_primary_phone, ''),
      coalesce(v_primary_phone, ''),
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
    'status', 'trialing',
    'plan_id', v_plan.id,
    'trial_voice_minutes', v_voice_trial_mins,
    'trial_chats', v_trial_chats,
    'trial_branches', v_trial_branches,
    'mandate_status', v_mandate_status
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.set_initial_trial_plan(uuid, text, text, text, integer, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_initial_trial_plan(uuid, text, text, text, integer, boolean) TO service_role;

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
AS $fn$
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
        emergency_fallback_number = coalesce(v_clean_phone, emergency_fallback_number),
        forwarding_phone_number = coalesce(v_clean_phone, forwarding_phone_number),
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
$fn$;

REVOKE ALL ON FUNCTION public.upsert_onboarding_state(uuid, jsonb, text, text, text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_onboarding_state(uuid, jsonb, text, text, text, text, jsonb) TO authenticated, service_role;
