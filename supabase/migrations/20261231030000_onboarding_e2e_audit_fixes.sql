-- E2E Onboarding Audit Fixes:
-- 1. Fix private.initialize_omnirelay_workspace() capitalized location_type check violation + default booking page
-- 2. Fix complete_workspace_onboarding() RLS failure for non-practicing admins, align allowed categories, avoid fake Primary provider DOC-ID
-- 3. Restore saas_plans.channels wiped to [] by pricing updates
-- 4. Upgrade set_initial_trial_plan() to allow Hospital 25-branch cap & sync deferred onboarding branches after upgrade
-- 5. Update upsert_onboarding_state() so multi-branch progress saves cleanly pre-activation without quota rollback
-- 6. Add provider_profiles.consultation_fee_paise column for bulk CSV/Excel roster imports

-- 6. Provider profile consultation fee column (paired with provider_location_services.price_paise)
ALTER TABLE public.provider_profiles
  ADD COLUMN IF NOT EXISTS consultation_fee_paise integer CHECK (consultation_fee_paise IS NULL OR consultation_fee_paise >= 0);

-- 3. Restore saas_plans.channels (ensure activate_saas_subscription / set_initial_trial_plan preserve WhatsApp channels)
UPDATE public.saas_plans
SET channels = CASE
  WHEN id IN ('free', 'geo_standalone') THEN '[]'::jsonb
  ELSE '["whatsapp"]'::jsonb
END,
updated_at = now();

-- 1. Fix initialize_omnirelay_workspace lowercase location_type + auto booking_pages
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

  -- Strictly lowercase to satisfy public.business_locations_location_type_check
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

  RETURN new;
END;
$$;

-- 2. Harden complete_workspace_onboarding (SECURITY DEFINER, UI categories allowed, avoid fake Primary provider DOC-ID)
CREATE OR REPLACE FUNCTION public.complete_workspace_onboarding(
  p_business_name text,
  p_business_category text,
  p_location_count integer DEFAULT 1,
  p_timezone text DEFAULT 'Asia/Kolkata',
  p_clinic_mode text DEFAULT null,
  p_primary_provider_name text DEFAULT null,
  p_subscription_tier text DEFAULT 'standard',
  p_is_practicing_doctor boolean DEFAULT true,
  p_doctor_specialty text DEFAULT 'General Medicine',
  p_doctor_phone text DEFAULT null
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  new_organization_id uuid;
  normalized_location_count integer;
  normalized_provider_name text;
  normalized_clinic_mode text;
  normalized_phone text;
  current_user_id uuid;
  v_resource_id uuid;
  v_doctor_id uuid;
BEGIN
  current_user_id := (SELECT auth.uid());
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.agents
    WHERE user_id = current_user_id AND NOT ai
  ) THEN
    RAISE EXCEPTION 'This account is already bound to an existing business profile. Each user account is strictly limited to one clinic profile.';
  END IF;

  IF length(trim(coalesce(p_business_name, ''))) < 2 THEN
    RAISE EXCEPTION 'Business name must contain at least 2 characters';
  END IF;

  IF coalesce(p_business_category, '') NOT IN (
    'Healthcare', 'Retail & e-commerce', 'Coaching & education', 'Beauty & wellness', 'Professional services', 'Other'
  ) THEN
    RAISE EXCEPTION 'Unsupported business category selected.';
  END IF;

  IF coalesce(p_subscription_tier, 'standard') NOT IN ('standard', 'premium') THEN
    RAISE EXCEPTION 'Invalid subscription tier selected.';
  END IF;

  normalized_location_count := greatest(1, least(coalesce(p_location_count, 1), 5));

  new_organization_id := gen_random_uuid();
  INSERT INTO public.organizations (id, name, subscription_tier, extra)
  VALUES (
    new_organization_id,
    trim(p_business_name),
    coalesce(p_subscription_tier, 'standard'),
    jsonb_build_object(
      'business_category', p_business_category,
      'location_count', normalized_location_count,
      'timezone', coalesce(nullif(trim(p_timezone), ''), 'Asia/Kolkata'),
      'onboarding_version', 8,
      'onboarding_status', 'in_progress'
    )
  );

  IF p_business_category = 'Healthcare' THEN
    normalized_clinic_mode := coalesce(nullif(trim(p_clinic_mode), ''), 'solo_practitioner');
    IF normalized_clinic_mode NOT IN ('solo_practitioner', 'multi_doctor_clinic', 'diagnostic_centre') THEN
      RAISE EXCEPTION 'Unsupported clinic operating model';
    END IF;

    normalized_provider_name := nullif(trim(p_primary_provider_name), '');
    IF length(coalesce(normalized_provider_name, '')) < 2 THEN
      normalized_provider_name := 'Primary provider';
    END IF;

    UPDATE public.booking_resources
    SET name = normalized_provider_name, updated_at = now()
    WHERE organization_id = new_organization_id AND name = 'Primary provider';

    UPDATE public.onboarding_profiles
    SET clinic_mode = normalized_clinic_mode, updated_at = now()
    WHERE organization_id = new_organization_id;

    SELECT id INTO v_resource_id
    FROM public.booking_resources
    WHERE organization_id = new_organization_id
    ORDER BY created_at ASC
    LIMIT 1;

    -- Do NOT auto-mint a placeholder DOC-ID when p_is_practicing_doctor = false or placeholder name used
    IF p_is_practicing_doctor AND normalized_provider_name <> 'Primary provider' THEN
      normalized_phone := nullif(regexp_replace(coalesce(p_doctor_phone, ''), '[^0-9+]', '', 'g'), '');

      SELECT id INTO v_doctor_id
      FROM public.network_doctors
      WHERE user_id = current_user_id
      LIMIT 1;

      IF v_doctor_id IS NULL AND normalized_phone IS NOT NULL THEN
        SELECT id INTO v_doctor_id
        FROM public.network_doctors
        WHERE phone_e164 = normalized_phone
          AND (user_id IS NULL OR user_id = current_user_id)
        LIMIT 1;
      END IF;

      IF v_doctor_id IS NULL THEN
        INSERT INTO public.network_doctors (user_id, doc_code, full_name, specialty, phone_e164, claim_status)
        VALUES (
          current_user_id,
          '',
          normalized_provider_name,
          coalesce(nullif(trim(p_doctor_specialty), ''), 'General Medicine'),
          normalized_phone,
          'claimed'
        )
        RETURNING id INTO v_doctor_id;
      ELSE
        UPDATE public.network_doctors
        SET user_id = coalesce(user_id, current_user_id),
            claim_status = 'claimed',
            updated_at = now()
        WHERE id = v_doctor_id;
      END IF;

      INSERT INTO public.doctor_clinic_links (doctor_id, organization_id, resource_id, role, status, payment_mode)
      VALUES (v_doctor_id, new_organization_id, v_resource_id, 'owner', 'active', 'online_and_offline')
      ON CONFLICT (doctor_id, organization_id) DO UPDATE
        SET resource_id = coalesce(public.doctor_clinic_links.resource_id, excluded.resource_id),
            role = 'owner',
            status = 'active',
            payment_mode = 'online_and_offline',
            updated_at = now();
    END IF;
  END IF;

  RETURN new_organization_id;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_workspace_onboarding(text, text, integer, text, text, text, text, boolean, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.complete_workspace_onboarding(text, text, integer, text, text, text, text, boolean, text, text) TO authenticated, service_role;

-- 5. Make upsert_onboarding_state resilient to pre-activation branch quota limits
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

  SELECT id INTO v_first_branch_id
  FROM public.business_locations
  WHERE organization_id = p_organization_id AND active
  ORDER BY created_at ASC
  LIMIT 1;

  IF jsonb_typeof(p_state->'draft_clinic'->'branches') = 'array' THEN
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

        BEGIN
          IF v_idx = 1 AND v_first_branch_id IS NOT NULL THEN
            UPDATE public.business_locations
            SET name = CASE
                  WHEN NOT EXISTS (
                    SELECT 1 FROM public.business_locations dup
                    WHERE dup.organization_id = p_organization_id
                      AND lower(trim(dup.name)) = lower(v_branch)
                      AND dup.id <> v_first_branch_id
                  ) THEN v_branch
                  ELSE name
                END,
                phone = coalesce(v_clean_phone, phone),
                address = CASE WHEN v_addr_json <> '{}'::jsonb THEN v_addr_json ELSE address END,
                google_review_url = coalesce(v_safe_url, google_review_url),
                google_maps_url = coalesce(v_safe_url, google_maps_url),
                updated_at = now()
            WHERE id = v_first_branch_id;
          ELSE
            IF EXISTS (
              SELECT 1 FROM public.business_locations dup
              WHERE dup.organization_id = p_organization_id AND lower(trim(dup.name)) = lower(v_branch)
            ) THEN
              UPDATE public.business_locations
              SET active = true,
                  phone = coalesce(v_clean_phone, phone),
                  address = CASE WHEN v_addr_json <> '{}'::jsonb THEN v_addr_json ELSE address END,
                  google_review_url = coalesce(v_safe_url, google_review_url),
                  google_maps_url = coalesce(v_safe_url, google_maps_url),
                  updated_at = now()
              WHERE organization_id = p_organization_id AND lower(trim(name)) = lower(v_branch);
            ELSE
              INSERT INTO public.business_locations (
                organization_id, name, location_type, timezone, phone, address, google_review_url, google_maps_url, created_by
              ) VALUES (
                p_organization_id,
                v_branch,
                CASE WHEN v_idx = 1 THEN 'clinic' ELSE 'branch' END,
                'Asia/Kolkata',
                v_clean_phone,
                v_addr_json,
                v_safe_url,
                v_safe_url,
                v_user_id
              );
            END IF;
          END IF;
        EXCEPTION WHEN OTHERS THEN
          -- Pre-activation branch quota may limit extra branches until Step 7 upgrades entitlements;
          -- draft_clinic.branches stays safely persisted in onboarding_state and syncs upon activation.
          NULL;
        END;
      END IF;
    END LOOP;
  END IF;

  RETURN coalesce(v_next_state, '{}'::jsonb);
END;
$$;

-- 4. Update set_initial_trial_plan (support Hospital 25-branch cap + sync deferred onboarding branches)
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

  -- Sync deferred draft_clinic.branches now that max_workspaces reflects the selected plan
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
