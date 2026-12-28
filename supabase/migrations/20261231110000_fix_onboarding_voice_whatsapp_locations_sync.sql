-- ============================================================================
-- 360 Fix for Onboarding-to-CRM Sync:
-- 1. Ensure Voice AI virtual_number ('08031008500' shared Plivo DID) &
--    onboarding_completed state are activated cleanly during trial & paid plans.
-- 2. Ensure WhatsApp Booking Concierge (whatsapp_booking_settings, booking_pages,
--    organization_services, provider_location_services) is provisioned on both
--    workspace/plan activation and WhatsApp onboarding.
-- 3. Fix enforce_location_plan_limit() & upsert_onboarding_state() so clinics'
--    onboarding branches and OPD chambers are never silently dropped pre-activation.
-- 4. Backfill any recently onboarded workspaces (e.g., Hope Clinic).
-- ============================================================================

CREATE OR REPLACE FUNCTION public.enforce_location_plan_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $fn$
DECLARE
  v_status text;
  v_plan_id text;
  v_mandate_status text;
  v_max_locations integer := 1;
  v_current_count integer := 0;
  v_onboarding_state jsonb;
  v_onboard_status text;
  v_draft_branches integer := 1;
  v_effective_branch_cap integer := 1;
BEGIN
  SELECT e.status, e.plan_id, e.mandate_status, coalesce(e.max_workspaces, p.max_locations, 1)
  INTO v_status, v_plan_id, v_mandate_status, v_max_locations
  FROM public.entitlements e
  LEFT JOIN public.saas_plans p ON p.id = e.plan_id
  WHERE e.organization_id = NEW.organization_id;

  IF NOT FOUND THEN
    RETURN NEW;
  END IF;

  IF v_status IN ('suspended', 'cancelled', 'expired') THEN
    RAISE EXCEPTION 'Workspace subscription is %. Reactivate your subscription in Billing before adding branches.', v_status;
  END IF;

  -- OPD consultation rooms ('chamber') inside a clinic/hospital are allowed up to 35
  IF coalesce(NEW.location_type, 'clinic') = 'chamber' THEN
    SELECT count(*) INTO v_current_count
    FROM public.business_locations
    WHERE organization_id = NEW.organization_id
      AND active = true
      AND location_type = 'chamber';

    IF v_current_count >= greatest(35, coalesce(v_max_locations, 1)) THEN
      RAISE EXCEPTION 'OPD chamber limit reached (%/35 active chambers).', v_current_count;
    END IF;
    RETURN NEW;
  END IF;

  -- Allow initial onboarding branches fed in Step 2 before Step 7 activates the plan quota
  SELECT onboarding_state INTO v_onboarding_state
  FROM public.onboarding_profiles
  WHERE organization_id = NEW.organization_id;

  v_onboard_status := coalesce(v_onboarding_state->>'status', '');
  IF coalesce((v_onboarding_state->>'branch_count') ~ '^[0-9]+$', false) THEN
    v_draft_branches := greatest(1, least(25, (v_onboarding_state->>'branch_count')::integer));
  END IF;

  IF v_onboard_status IN ('in_progress', 'deferred_integrations')
     OR (v_status = 'trialing' AND coalesce(v_mandate_status, 'none') <> 'authorized') THEN
    v_effective_branch_cap := greatest(1, coalesce(v_max_locations, 1), v_draft_branches);
  ELSE
    v_effective_branch_cap := greatest(1, coalesce(v_max_locations, 1));
  END IF;

  SELECT count(*) INTO v_current_count
  FROM public.business_locations
  WHERE organization_id = NEW.organization_id
    AND active = true
    AND coalesce(location_type, 'clinic') <> 'chamber';

  IF v_current_count >= v_effective_branch_cap THEN
    RAISE EXCEPTION 'Branch limit reached (%/% allowed on % plan). Upgrade or add extra branches in Billing.',
      v_current_count, v_effective_branch_cap, coalesce(v_plan_id, 'current');
  END IF;

  RETURN NEW;
END;
$fn$;

CREATE OR REPLACE FUNCTION private.sync_onboarding_foundation(
  p_organization_id uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_org public.organizations%rowtype;
  v_ent public.entitlements%rowtype;
  v_profile public.onboarding_profiles%rowtype;
  v_state jsonb;
  v_branch_obj jsonb;
  v_branch text;
  v_first_branch_id uuid;
  v_idx integer := 0;
  v_addr_json jsonb;
  v_raw_url text;
  v_safe_url text;
  v_clean_phone text;
  v_max_branches integer := 1;
  v_voice_enabled boolean := false;
  v_whatsapp_enabled boolean := false;
  v_base_slug text;
  v_final_slug text;
  v_existing_voice public.voice_agent_configs%rowtype;
  v_prev_hours jsonb;
  v_prev_persona jsonb;
  v_draft_voice jsonb;
  v_completed_voice boolean := false;
BEGIN
  SELECT * INTO v_org FROM public.organizations WHERE id = p_organization_id;
  IF v_org.id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_ent FROM public.entitlements WHERE organization_id = p_organization_id;
  SELECT * INTO v_profile FROM public.onboarding_profiles WHERE organization_id = p_organization_id;
  v_state := coalesce(v_profile.onboarding_state, '{}'::jsonb);
  v_clean_phone := nullif(trim(coalesce(v_profile.primary_phone, v_state->'draft_clinic'->>'primaryPhone', '')), '');
  v_max_branches := greatest(1, least(25, coalesce(v_ent.max_workspaces, (v_state->>'branch_count')::integer, 1)));

  -- 1. Sync onboarding draft branches cleanly into business_locations
  IF jsonb_typeof(v_state->'draft_clinic'->'branches') = 'array' THEN
    SELECT id INTO v_first_branch_id
    FROM public.business_locations
    WHERE organization_id = p_organization_id
      AND active = true
      AND coalesce(location_type, 'clinic') <> 'chamber'
    ORDER BY created_at ASC
    LIMIT 1;

    IF v_first_branch_id IS NULL THEN
      SELECT id INTO v_first_branch_id
      FROM public.business_locations
      WHERE organization_id = p_organization_id AND active = true
      ORDER BY created_at ASC
      LIMIT 1;
    END IF;

    FOR v_branch_obj IN SELECT value FROM jsonb_array_elements(v_state->'draft_clinic'->'branches') LOOP
      v_idx := v_idx + 1;
      EXIT WHEN v_idx > v_max_branches;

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
                location_type = CASE WHEN location_type = 'chamber' THEN location_type ELSE 'clinic' END,
                phone = coalesce(phone, v_clean_phone),
                address = CASE
                  WHEN v_addr_json = '{}'::jsonb THEN address
                  WHEN address IS NULL OR address = '{}'::jsonb THEN v_addr_json
                  ELSE address || v_addr_json
                END,
                google_review_url = coalesce(google_review_url, v_safe_url),
                google_maps_url = coalesce(google_maps_url, v_safe_url),
                active = true,
                updated_at = now()
            WHERE id = v_first_branch_id;
          ELSE
            IF NOT EXISTS (
              SELECT 1 FROM public.business_locations dup
              WHERE dup.organization_id = p_organization_id AND lower(trim(dup.name)) = lower(v_branch)
            ) THEN
              INSERT INTO public.business_locations (
                organization_id, name, location_type, timezone, phone, address, google_review_url, google_maps_url, active
              ) VALUES (
                p_organization_id,
                v_branch,
                CASE WHEN v_idx = 1 THEN 'clinic' ELSE 'branch' END,
                'Asia/Kolkata',
                v_clean_phone,
                v_addr_json,
                v_safe_url,
                v_safe_url,
                true
              );
            ELSE
              UPDATE public.business_locations
              SET phone = coalesce(phone, v_clean_phone),
                  address = CASE
                    WHEN v_addr_json = '{}'::jsonb THEN address
                    WHEN address IS NULL OR address = '{}'::jsonb THEN v_addr_json
                    ELSE address || v_addr_json
                  END,
                  google_review_url = coalesce(google_review_url, v_safe_url),
                  google_maps_url = coalesce(google_maps_url, v_safe_url),
                  active = true,
                  updated_at = now()
              WHERE organization_id = p_organization_id AND lower(trim(name)) = lower(v_branch);
            END IF;
          END IF;
        EXCEPTION WHEN OTHERS THEN
          NULL;
        END;
      END IF;
    END LOOP;
  END IF;

  -- 2. Ensure default booking service, booking page, provider service links & WhatsApp Booking Concierge
  IF v_ent.organization_id IS NOT NULL AND v_ent.status IN ('trialing', 'active') THEN
    v_whatsapp_enabled := coalesce(v_ent.channels @> '["whatsapp"]'::jsonb, false)
      OR exists (
        SELECT 1 FROM public.channel_connections cc
        WHERE cc.organization_id = p_organization_id
          AND cc.channel = 'whatsapp'
          AND cc.status IN ('live', 'connected', 'acceptance_testing', 'test')
      );

    IF NOT EXISTS (
      SELECT 1 FROM public.organization_services os
      WHERE os.organization_id = p_organization_id AND os.active = true AND os.booking_enabled = true
    ) THEN
      INSERT INTO public.organization_services (
        organization_id, name, service_type, duration_minutes, active, booking_enabled
      ) VALUES (
        p_organization_id, 'Doctor Consultation', 'healthcare', 30, true, true
      ) ON CONFLICT (organization_id, name) DO UPDATE
      SET active = true, booking_enabled = true, updated_at = now();
    END IF;

    INSERT INTO public.provider_location_services (organization_id, assignment_id, service_id, active)
    SELECT p_organization_id, pla.id, os.id, true
    FROM public.provider_location_assignments pla
    CROSS JOIN public.organization_services os
    WHERE pla.organization_id = p_organization_id
      AND pla.active = true
      AND os.organization_id = p_organization_id
      AND os.active = true
      AND os.booking_enabled = true
      AND NOT EXISTS (
        SELECT 1 FROM public.provider_location_services pls
        WHERE pls.assignment_id = pla.id AND pls.service_id = os.id
      )
    ON CONFLICT DO NOTHING;

    IF NOT EXISTS (
      SELECT 1 FROM public.booking_pages bp
      WHERE bp.organization_id = p_organization_id AND bp.active = true
    ) THEN
      v_base_slug := coalesce(
        nullif(trim(both '-' FROM regexp_replace(lower(coalesce(v_org.name, 'clinic')), '[^a-z0-9]+', '-', 'g')), ''),
        'clinic'
      );
      v_final_slug := substr(v_base_slug, 1, 40) || '-' || substr(replace(p_organization_id::text, '-', ''), 1, 6);
      INSERT INTO public.booking_pages (
        organization_id, slug, headline, description, accent_color, active
      ) VALUES (
        p_organization_id, v_final_slug, coalesce(nullif(trim(v_org.name), ''), 'Clinic Appointments'), 'Official Online & WhatsApp Booking Page', '#087fb9', true
      ) ON CONFLICT (organization_id) DO UPDATE
      SET active = true, updated_at = now();
    END IF;

    IF v_whatsapp_enabled THEN
      INSERT INTO public.whatsapp_booking_settings (
        organization_id, enabled, confirmation_mode, allow_secure_history,
        welcome_message, session_timeout_minutes, waitlist_offer_minutes,
        patient_portal_base_url, updated_at
      ) VALUES (
        p_organization_id,
        true,
        'instant',
        true,
        'Welcome. I can help you book an appointment, view an existing booking, or speak with our team.',
        30,
        30,
        'https://care.synthycon.com',
        now()
      )
      ON CONFLICT (organization_id) DO UPDATE
      SET enabled = true,
          allow_secure_history = true,
          updated_at = now();
    END IF;

    -- 3. Ensure Voice AI config has shared Plivo DID ('08031008500') & onboarding completion metadata
    v_voice_enabled := coalesce((v_ent.features->>'voice_ai_agent')::boolean, false)
      OR coalesce((v_ent.features->>'ai_voice_enabled')::boolean, false)
      OR v_ent.plan_id = 'payg';

    IF v_voice_enabled THEN
      SELECT * INTO v_existing_voice FROM public.voice_agent_configs WHERE org_id = p_organization_id;
      v_draft_voice := coalesce(v_state->'draft_voice', '{}'::jsonb);
      v_completed_voice := coalesce(v_state->>'status', '') IN ('completed', 'deferred_integrations')
        OR coalesce(v_ent.mandate_status, '') = 'authorized'
        OR (v_state->'completed_steps' @> '["voice"]'::jsonb);

      v_prev_hours := coalesce(v_existing_voice.operating_hours, jsonb_build_object('mon_sat', '09:00 - 19:00', 'sunday', 'closed'));
      v_prev_persona := coalesce(v_prev_hours->'_persona_settings', '{}'::jsonb);
      v_prev_persona := v_prev_persona || jsonb_strip_nulls(jsonb_build_object(
        'bot_name', coalesce(nullif(trim(v_prev_persona->>'bot_name'), ''), nullif(trim(v_draft_voice->>'bot_name'), ''), 'Maya'),
        'voice_id', coalesce(nullif(trim(v_prev_persona->>'voice_id'), ''), nullif(trim(v_draft_voice->>'voice_id'), ''), 'sonic-english-indian-1'),
        'greeting_message', coalesce(nullif(trim(v_prev_persona->>'greeting_message'), ''), nullif(trim(v_draft_voice->>'greeting_message'), '')),
        'receptionist_phone', coalesce(nullif(trim(v_prev_persona->>'receptionist_phone'), ''), nullif(trim(v_draft_voice->>'receptionist_phone'), ''), v_clean_phone),
        'onboarding_completed', CASE WHEN coalesce((v_prev_persona->>'onboarding_completed')::boolean, false) OR v_completed_voice THEN true ELSE false END
      ));

      INSERT INTO public.voice_agent_configs (
        org_id,
        clinic_name,
        virtual_number,
        emergency_fallback_number,
        forwarding_phone_number,
        telephony_mode,
        forwarding_carrier,
        operating_hours,
        is_active,
        updated_at
      ) VALUES (
        p_organization_id,
        coalesce(nullif(trim(v_org.name), ''), 'Synthycon Clinic'),
        coalesce(
          nullif(nullif(trim(coalesce(v_existing_voice.vmn_number, '')), ''), '08047283676'),
          nullif(nullif(trim(coalesce(v_existing_voice.virtual_number, '')), ''), '08047283676'),
          '08031008500'
        ),
        coalesce(nullif(trim(coalesce(v_draft_voice->>'receptionist_phone', '')), ''), v_clean_phone, ''),
        coalesce(nullif(trim(coalesce(v_draft_voice->>'forwarding_phone_number', '')), ''), v_clean_phone, ''),
        coalesce(nullif(trim(coalesce(v_existing_voice.telephony_mode, '')), ''), 'smart_forwarding'),
        coalesce(nullif(trim(coalesce(v_draft_voice->>'forwarding_carrier', '')), ''), 'airtel'),
        v_prev_hours || jsonb_build_object('_persona_settings', v_prev_persona),
        true,
        now()
      )
      ON CONFLICT (org_id) DO UPDATE
      SET clinic_name = coalesce(nullif(trim(public.voice_agent_configs.clinic_name), ''), EXCLUDED.clinic_name),
          virtual_number = coalesce(
            nullif(nullif(trim(coalesce(public.voice_agent_configs.vmn_number, '')), ''), '08047283676'),
            nullif(nullif(trim(coalesce(public.voice_agent_configs.virtual_number, '')), ''), '08047283676'),
            '08031008500'
          ),
          emergency_fallback_number = coalesce(nullif(trim(public.voice_agent_configs.emergency_fallback_number), ''), EXCLUDED.emergency_fallback_number),
          forwarding_phone_number = coalesce(nullif(trim(public.voice_agent_configs.forwarding_phone_number), ''), EXCLUDED.forwarding_phone_number),
          telephony_mode = coalesce(nullif(trim(public.voice_agent_configs.telephony_mode), ''), EXCLUDED.telephony_mode),
          forwarding_carrier = coalesce(nullif(trim(public.voice_agent_configs.forwarding_carrier), ''), EXCLUDED.forwarding_carrier),
          operating_hours = EXCLUDED.operating_hours,
          is_active = true,
          updated_at = now();
    END IF;
  END IF;
END;
$fn$;

REVOKE ALL ON FUNCTION private.sync_onboarding_foundation(uuid) FROM public, anon, authenticated;

-- Fix upsert_onboarding_state so branch phones, clinic/branch location_type & dup guards always sync cleanly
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

  IF v_clean_name IS NOT NULL OR p_state ? 'status' OR p_business_category IS NOT NULL THEN
    UPDATE public.organizations
    SET name = coalesce(v_clean_name, name),
        extra = coalesce(extra, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
          'business_category', nullif(trim(coalesce(p_business_category, '')), ''),
          'onboarding_status', coalesce(p_state->>'status', extra->>'onboarding_status'),
          'selected_plan', coalesce(p_state->>'selected_plan', extra->>'selected_plan'),
          'google_review_url', coalesce(nullif(p_state->'draft_clinic'->>'googleReviewUrl', ''), nullif(p_state->'draft_clinic'->>'google_review_url', ''), extra->>'google_review_url')
        )),
        updated_at = now()
    WHERE id = p_organization_id;
  END IF;

  IF v_clean_name IS NOT NULL OR v_clean_phone IS NOT NULL THEN
    UPDATE public.voice_agent_configs
    SET clinic_name = coalesce(v_clean_name, clinic_name),
        emergency_fallback_number = coalesce(v_clean_phone, emergency_fallback_number),
        forwarding_phone_number = coalesce(v_clean_phone, forwarding_phone_number),
        virtual_number = coalesce(
          nullif(nullif(trim(coalesce(vmn_number, '')), ''), '08047283676'),
          nullif(nullif(trim(coalesce(virtual_number, '')), ''), '08047283676'),
          '08031008500'
        ),
        updated_at = now()
    WHERE org_id = p_organization_id;
  END IF;

  IF jsonb_typeof(p_state->'draft_clinic'->'branches') = 'array' THEN
    SELECT id INTO v_first_branch_id
    FROM public.business_locations
    WHERE organization_id = p_organization_id
      AND active = true
      AND coalesce(location_type, 'clinic') <> 'chamber'
    ORDER BY created_at ASC LIMIT 1;

    IF v_first_branch_id IS NULL THEN
      SELECT id INTO v_first_branch_id
      FROM public.business_locations
      WHERE organization_id = p_organization_id AND active = true
      ORDER BY created_at ASC LIMIT 1;
    END IF;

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
                location_type = CASE WHEN location_type = 'chamber' THEN location_type ELSE 'clinic' END,
                phone = coalesce(v_clean_phone, phone),
                address = CASE WHEN v_addr_json = '{}'::jsonb THEN address ELSE v_addr_json END,
                google_review_url = coalesce(v_safe_url, google_review_url),
                google_maps_url = coalesce(v_safe_url, google_maps_url),
                active = true,
                updated_at = now()
            WHERE id = v_first_branch_id;
          ELSE
            IF NOT EXISTS (
              SELECT 1 FROM public.business_locations dup
              WHERE dup.organization_id = p_organization_id AND lower(trim(dup.name)) = lower(v_branch)
            ) THEN
              INSERT INTO public.business_locations (
                organization_id, name, location_type, timezone, phone, address, google_review_url, google_maps_url, created_by, active
              ) VALUES (
                p_organization_id, v_branch, CASE WHEN v_idx = 1 THEN 'clinic' ELSE 'branch' END, 'Asia/Kolkata', v_clean_phone, v_addr_json, v_safe_url, v_safe_url, v_user_id, true
              );
            ELSE
              UPDATE public.business_locations
              SET phone = coalesce(v_clean_phone, phone),
                  address = CASE WHEN v_addr_json = '{}'::jsonb THEN address ELSE v_addr_json END,
                  google_review_url = coalesce(v_safe_url, google_review_url),
                  google_maps_url = coalesce(v_safe_url, google_maps_url),
                  active = true,
                  updated_at = now()
              WHERE organization_id = p_organization_id AND lower(trim(name)) = lower(v_branch);
            END IF;
          END IF;
        EXCEPTION WHEN OTHERS THEN
          NULL;
        END;
      END IF;
    END LOOP;
  END IF;

  RETURN coalesce(v_next_state, '{}'::jsonb);
END;
$fn$;

REVOKE ALL ON FUNCTION public.upsert_onboarding_state(uuid, jsonb, text, text, text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_onboarding_state(uuid, jsonb, text, text, text, text, jsonb) TO authenticated, service_role;

-- Update set_initial_trial_plan so mandate_attached fast-path & default voice/WhatsApp foundation both sync completely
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
  v_voice_enabled boolean := false;
  v_voice_trial_mins integer := 0;
  v_trial_chats integer := 100;
  v_trial_branches integer := 1;
  v_features jsonb;
  v_geo_enabled boolean := false;
  v_mandate_status text := 'none';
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

  IF v_ent.status NOT IN ('trialing', 'free')
     AND (
       p_mandate_subscription_id IS NULL
       OR v_ent.mandate_status = 'authorized'
       OR (v_ent.mandate_subscription_id IS NOT NULL AND v_ent.mandate_subscription_id <> p_mandate_subscription_id)
     ) THEN
    PERFORM private.sync_onboarding_foundation(p_organization_id);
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

      PERFORM private.sync_onboarding_foundation(p_organization_id);
      RETURN jsonb_build_object('status', 'trialing', 'plan_id', v_norm_plan, 'mandate_attached', true);
    END IF;
    PERFORM private.sync_onboarding_foundation(p_organization_id);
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

  PERFORM private.sync_onboarding_foundation(p_organization_id);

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

-- Update activate_saas_subscription to also sync foundation (08031008500 Plivo DID, branches, WhatsApp booking)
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
      PERFORM private.sync_onboarding_foundation(v_order.organization_id);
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

  PERFORM private.sync_onboarding_foundation(v_order.organization_id);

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

-- One-time safe backfill for Hope Clinic & any active/trialing workspace missing AI phone/WhatsApp/branch foundation
DO $backfill$
DECLARE
  v_org_rec record;
BEGIN
  FOR v_org_rec IN
    SELECT e.organization_id
    FROM public.entitlements e
    JOIN public.organizations o ON o.id = e.organization_id
    WHERE e.status IN ('trialing', 'active')
  LOOP
    PERFORM private.sync_onboarding_foundation(v_org_rec.organization_id);
  END LOOP;
END;
$backfill$;
