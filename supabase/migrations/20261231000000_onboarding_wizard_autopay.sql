-- SynthyCon Plan-First Floating Onboarding, Persistent Resume State & Trial AutoPay Mandates
-- Safe, idempotent, backward-compatible migration.

-- 1. Persistent Onboarding Draft & Resume State
ALTER TABLE public.onboarding_profiles
  ADD COLUMN IF NOT EXISTS onboarding_state jsonb NOT NULL DEFAULT '{}'::jsonb;

-- 2. Subscription Mandate & Dunning Metadata on Entitlements
ALTER TABLE public.entitlements
  ADD COLUMN IF NOT EXISTS extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS mandate_gateway text,
  ADD COLUMN IF NOT EXISTS mandate_subscription_id text,
  ADD COLUMN IF NOT EXISTS mandate_status text NOT NULL DEFAULT 'none';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'entitlements_mandate_gateway_check'
  ) THEN
    ALTER TABLE public.entitlements
      ADD CONSTRAINT entitlements_mandate_gateway_check
      CHECK (mandate_gateway IS NULL OR mandate_gateway IN ('cashfree', 'razorpay'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'entitlements_mandate_status_check'
  ) THEN
    ALTER TABLE public.entitlements
      ADD CONSTRAINT entitlements_mandate_status_check
      CHECK (mandate_status IN ('none', 'pending', 'authorized', 'cancelled', 'halted'));
  END IF;
END $$;

-- 3. Onboarding Progress + Multi-Branch Location Sync RPC (Owner/Admin Only)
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
  v_first_branch_id uuid;
  v_idx integer := 0;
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

  IF v_clean_name IS NOT NULL OR p_state ? 'status' THEN
    UPDATE public.organizations
    SET name = coalesce(v_clean_name, name),
        extra = coalesce(extra, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
          'onboarding_status', coalesce(p_state->>'status', extra->>'onboarding_status'),
          'selected_plan', coalesce(p_state->>'selected_plan', extra->>'selected_plan'),
          'google_review_url', coalesce(nullif(p_state->'draft_clinic'->>'googleReviewUrl', ''), nullif(p_state->'draft_clinic'->>'google_review_url', ''), extra->>'google_review_url')
        )),
        updated_at = now()
    WHERE id = p_organization_id;
  END IF;

  -- Rename / create custom chamber or branch names so CSV roster uploads match directly
  IF p_branch_names IS NOT NULL AND jsonb_typeof(p_branch_names) = 'array' THEN
    SELECT id INTO v_first_branch_id
    FROM public.business_locations
    WHERE organization_id = p_organization_id AND active
    ORDER BY created_at ASC
    LIMIT 1;

    FOR v_branch IN SELECT trim(value) FROM jsonb_array_elements_text(p_branch_names) LOOP
      v_idx := v_idx + 1;
      IF length(v_branch) >= 2 THEN
        IF v_idx = 1 AND v_first_branch_id IS NOT NULL THEN
          UPDATE public.business_locations
          SET name = v_branch, updated_at = now()
          WHERE id = v_first_branch_id
            AND NOT EXISTS (
              SELECT 1 FROM public.business_locations dup
              WHERE dup.organization_id = p_organization_id
                AND lower(trim(dup.name)) = lower(v_branch)
                AND dup.id <> v_first_branch_id
            );
        ELSE
          INSERT INTO public.business_locations (
            organization_id, name, location_type, timezone, created_by
          ) VALUES (
            p_organization_id, v_branch, 'Clinic', 'Asia/Kolkata', v_user_id
          )
          ON CONFLICT (organization_id, name) DO UPDATE SET active = true, updated_at = now();
        END IF;
      END IF;
    END LOOP;
  END IF;

  RETURN coalesce(v_next_state, '{}'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_onboarding_state(uuid, jsonb, text, text, text, text, jsonb) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.upsert_onboarding_state(uuid, jsonb, text, text, text, text, jsonb) TO authenticated, service_role;

-- 4. Upgrade set_initial_trial_plan to support Verified Card/UPI AutoPay Mandate Activation
DROP FUNCTION IF EXISTS public.set_initial_trial_plan(uuid, text);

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
  v_org_extra jsonb;
  v_voice_enabled boolean := false;
  v_voice_trial_mins integer := 0;
  v_trial_chats integer := 100;
  v_trial_branches integer := 1;
  v_features jsonb;
  v_geo_enabled boolean := false;
  v_mandate_status text := 'none';
BEGIN
  SELECT * INTO v_ent FROM public.entitlements WHERE organization_id = p_organization_id FOR UPDATE;
  IF v_ent.organization_id IS NULL THEN
    RAISE EXCEPTION 'Entitlement record not found';
  END IF;
  IF v_ent.status <> 'trialing' THEN
    RETURN jsonb_build_object('skipped', true, 'reason', 'already_active_subscription', 'plan_id', v_ent.plan_id);
  END IF;

  SELECT extra INTO v_org_extra FROM public.organizations WHERE id = p_organization_id FOR UPDATE;
  IF coalesce((v_org_extra->>'trial_plan_locked')::boolean, false)
     OR coalesce(v_ent.voice_minutes_used, 0) > 0 THEN
    -- Allow mandate attachment if it's setting mandate for the already-selected trial plan
    IF p_mandate_subscription_id IS NOT NULL AND v_ent.mandate_subscription_id IS NULL THEN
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

  SELECT * INTO v_plan FROM public.saas_plans WHERE id = coalesce(nullif(trim(lower(p_plan_id)), ''), 'starter') AND active;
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
  v_trial_branches := greatest(1, least(greatest(2, v_plan.max_locations), coalesce(p_branch_count, 1), CASE WHEN v_plan.id = 'free' THEN 1 ELSE 10 END));

  IF p_mandate_subscription_id IS NOT NULL THEN
    v_mandate_status := 'authorized';
  END IF;

  UPDATE public.entitlements
  SET plan_id = v_plan.id,
      max_workspaces = v_trial_branches,
      max_seats = v_plan.max_seats,
      conversations_quota = v_trial_chats,
      channels = v_plan.channels,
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

-- 5. Preserve Mandate Details When Direct Paid / AutoPay Order Activates
CREATE OR REPLACE FUNCTION public.activate_saas_subscription_mandate_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_sub_id text;
  v_gateway text;
BEGIN
  IF new.status = 'paid' AND (old.status IS DISTINCT FROM 'paid') THEN
    v_sub_id := nullif(trim(coalesce(new.metadata->>'subscription_id', '')), '');
    IF v_sub_id IS NOT NULL THEN
      v_gateway := coalesce(nullif(trim(new.provider), ''), 'cashfree');
      UPDATE public.entitlements
      SET mandate_gateway = v_gateway,
          mandate_subscription_id = v_sub_id,
          mandate_status = 'authorized',
          cancel_at_period_end = false,
          updated_at = now()
      WHERE organization_id = new.organization_id;
    END IF;
  END IF;
  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS trg_activate_saas_subscription_mandate_sync ON public.saas_billing_orders;
CREATE TRIGGER trg_activate_saas_subscription_mandate_sync
  AFTER UPDATE OF status ON public.saas_billing_orders
  FOR EACH ROW
  EXECUTE FUNCTION public.activate_saas_subscription_mandate_sync();

-- 6. Self-Serve Trial / AutoPay Cancellation RPC (Instant Revoke Before Charge)
CREATE OR REPLACE FUNCTION public.cancel_trial_or_subscription(
  p_organization_id uuid,
  p_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ent public.entitlements%rowtype;
  v_now timestamptz := now();
  v_is_trial boolean;
  v_effective_until timestamptz;
BEGIN
  SELECT * INTO v_ent FROM public.entitlements WHERE organization_id = p_organization_id FOR UPDATE;
  IF v_ent.organization_id IS NULL THEN
    RAISE EXCEPTION 'Entitlement record not found';
  END IF;

  v_is_trial := (v_ent.status = 'trialing');
  v_effective_until := CASE
    WHEN v_is_trial THEN coalesce(v_ent.trial_ends_at, v_now)
    ELSE coalesce(v_ent.current_period_end, v_now)
  END;

  UPDATE public.entitlements
  SET mandate_status = CASE WHEN mandate_subscription_id IS NOT NULL THEN 'cancelled' ELSE mandate_status END,
      cancel_at_period_end = true,
      extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object(
        'cancelled_at', v_now,
        'cancel_reason', nullif(trim(coalesce(p_reason, '')), ''),
        'cancelled_during_trial', v_is_trial
      ),
      updated_at = v_now
  WHERE organization_id = p_organization_id;

  RETURN jsonb_build_object(
    'ok', true,
    'was_trial', v_is_trial,
    'mandate_status', CASE WHEN v_ent.mandate_subscription_id IS NOT NULL THEN 'cancelled' ELSE v_ent.mandate_status END,
    'access_until', v_effective_until,
    'cancel_at_period_end', true
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cancel_trial_or_subscription(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.cancel_trial_or_subscription(uuid, text) TO service_role;
