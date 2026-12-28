-- ============================================================================
-- Onboarding Email, Trial GSTIN, Real Cartesia Voice UUID, Languages &
-- Doctor Fee Sync into Live Booking Services
-- ============================================================================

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
  v_owner_email text;
  v_clinic_display text;
  v_max_branches integer := 1;
  v_voice_enabled boolean := false;
  v_whatsapp_enabled boolean := false;
  v_ai_concierge_enabled boolean := false;
  v_base_slug text;
  v_final_slug text;
  v_existing_voice public.voice_agent_configs%rowtype;
  v_prev_hours jsonb;
  v_prev_persona jsonb;
  v_draft_voice jsonb;
  v_completed_voice boolean := false;
  v_faq_count integer := 0;
BEGIN
  SELECT * INTO v_org FROM public.organizations WHERE id = p_organization_id;
  IF v_org.id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_ent FROM public.entitlements WHERE organization_id = p_organization_id;
  SELECT * INTO v_profile FROM public.onboarding_profiles WHERE organization_id = p_organization_id;
  v_state := coalesce(v_profile.onboarding_state, '{}'::jsonb);
  v_clean_phone := nullif(trim(coalesce(v_profile.primary_phone, v_state->'draft_clinic'->>'primaryPhone', '')), '');
  v_clinic_display := coalesce(nullif(trim(v_org.name), ''), 'Synthycon Clinic');
  v_max_branches := greatest(1, least(25, coalesce(v_ent.max_workspaces, (v_state->>'branch_count')::integer, 1)));

  -- 0. Ensure onboarding_profiles.email is synced from auth user when missing
  IF v_profile.organization_id IS NOT NULL AND nullif(trim(coalesce(v_profile.email, '')), '') IS NULL THEN
    SELECT u.email INTO v_owner_email
    FROM public.agents a
    JOIN auth.users u ON u.id = a.user_id
    WHERE a.organization_id = p_organization_id
      AND a.ai = false
      AND u.email IS NOT NULL
    ORDER BY a.created_at ASC
    LIMIT 1;

    IF v_owner_email IS NOT NULL THEN
      UPDATE public.onboarding_profiles
      SET email = v_owner_email,
          updated_at = now()
      WHERE organization_id = p_organization_id
        AND nullif(trim(coalesce(email, '')), '') IS NULL;
    END IF;
  END IF;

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

  -- 2. Ensure default booking service, booking page, provider service links (with doctor fees!) & WhatsApp Booking Concierge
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

    INSERT INTO public.provider_location_services (organization_id, assignment_id, service_id, price_paise, active)
    SELECT
      p_organization_id,
      pla.id,
      os.id,
      coalesce(nullif(pp.consultation_fee_paise, 0), os.price_paise),
      true
    FROM public.provider_location_assignments pla
    CROSS JOIN public.organization_services os
    LEFT JOIN public.provider_profiles pp ON pp.resource_id = pla.resource_id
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

    UPDATE public.provider_location_services pls
    SET price_paise = pp.consultation_fee_paise,
        updated_at = now()
    FROM public.provider_location_assignments pla
    JOIN public.provider_profiles pp ON pp.resource_id = pla.resource_id
    WHERE pls.organization_id = p_organization_id
      AND pls.assignment_id = pla.id
      AND pp.consultation_fee_paise IS NOT NULL
      AND pp.consultation_fee_paise > 0
      AND coalesce(pls.price_paise, 0) = 0;

    IF NOT EXISTS (
      SELECT 1 FROM public.booking_pages bp
      WHERE bp.organization_id = p_organization_id AND bp.active = true
    ) THEN
      v_base_slug := coalesce(
        nullif(trim(both '-' FROM regexp_replace(lower(v_clinic_display), '[^a-z0-9]+', '-', 'g')), ''),
        'clinic'
      );
      v_final_slug := substr(v_base_slug, 1, 40) || '-' || substr(replace(p_organization_id::text, '-', ''), 1, 6);
      INSERT INTO public.booking_pages (
        organization_id, slug, headline, description, accent_color, active
      ) VALUES (
        p_organization_id, v_final_slug, v_clinic_display, 'Official Online & WhatsApp Booking Page', '#087fb9', true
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

    -- 3. Ensure Voice AI config has shared Plivo DID ('08031008500'), real Cartesia UUID, languages & completion metadata
    v_voice_enabled := coalesce((v_ent.features->>'voice_ai_agent')::boolean, false)
      OR coalesce((v_ent.features->>'ai_voice_enabled')::boolean, false)
      OR v_ent.plan_id IN ('payg', 'voice_starter', 'pro_growth', 'hospital', 'specialty_flagship', 'network_chain');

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
        'voice_id', CASE
          WHEN coalesce(nullif(trim(v_prev_persona->>'voice_id'), ''), '') IN ('', 'sonic-english-indian-1')
            THEN coalesce(nullif(nullif(trim(v_draft_voice->>'voice_id'), ''), 'sonic-english-indian-1'), '47f3bbb1-2085-4f86-9955-261529f51946')
          ELSE trim(v_prev_persona->>'voice_id')
        END,
        'primary_language', coalesce(nullif(trim(v_prev_persona->>'primary_language'), ''), nullif(trim(v_draft_voice->>'primary_language'), ''), 'en-IN'),
        'enabled_languages', coalesce(
          v_prev_persona->'enabled_languages',
          v_draft_voice->'enabled_languages',
          '["en-IN","hi-IN"]'::jsonb
        ),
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
        v_clinic_display,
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

    -- 4. Auto-activate AI Appointment Concierge profile & starter FAQs
    v_ai_concierge_enabled := v_whatsapp_enabled
      OR v_voice_enabled
      OR coalesce((v_ent.features->>'rag_knowledge')::boolean, false)
      OR v_ent.plan_id IN ('starter', 'payg', 'voice_starter', 'pro_growth', 'hospital', 'specialty_flagship', 'network_chain');

    IF v_ai_concierge_enabled THEN
      INSERT INTO public.ai_agent_profiles (
        organization_id, name, role, status, instructions, handoff_message, channels, updated_at
      ) VALUES (
        p_organization_id,
        'Appointment Concierge',
        'booking_concierge',
        'ready',
        'Answer strictly from approved clinic knowledge, live doctor rosters, and operating hours for ' || v_clinic_display || '. Never diagnose or prescribe.',
        'I will connect you with the ' || v_clinic_display || ' front desk team right away.',
        CASE WHEN v_whatsapp_enabled THEN ARRAY['web', 'whatsapp']::text[] ELSE ARRAY['web']::text[] END,
        now()
      )
      ON CONFLICT (organization_id, role) DO UPDATE
      SET status = CASE WHEN public.ai_agent_profiles.status = 'training' THEN 'ready' ELSE public.ai_agent_profiles.status END,
          channels = EXCLUDED.channels,
          updated_at = now();

      SELECT count(*) INTO v_faq_count
      FROM public.rag_knowledge_items
      WHERE organization_id = p_organization_id
        AND status = 'approved';

      IF v_faq_count < 5 THEN
        INSERT INTO public.rag_knowledge_items (
          organization_id, title, source_type, content, status, language_code, embedding_status
        )
        SELECT p_organization_id, v.title, v.source_type, v.content, 'approved', 'en', 'indexed'
        FROM (VALUES
          ('Clinic OPD Hours & Timings', 'business_info', v_clinic_display || ' OPD consultations generally operate Monday to Saturday between 9:00 AM and 7:00 PM. Individual doctor slot availability is shown live during booking.'),
          ('How to Book or Reschedule an Appointment', 'faq', 'Patients can book, reschedule, or cancel an appointment anytime by messaging Hi on our official WhatsApp concierge or using the Synthycon patient booking page.'),
          ('Consultation Fees & Payment Options', 'policy', 'Doctor consultation fees are displayed clearly before booking confirmation. Patients may pay securely online or choose Pay at Clinic when enabled.'),
          ('Arrival & Preparation Guidance', 'policy', 'Please arrive 15 minutes before your scheduled slot and carry any recent prescriptions or diagnostic reports for your consultation at ' || v_clinic_display || '.'),
          ('Front Desk & Emergency Support', 'faq', 'For urgent medical emergencies please seek immediate emergency hospital care. For schedule assistance at ' || v_clinic_display || ', contact ' || coalesce(v_clean_phone, 'the front desk') || '.')
        ) AS v(title, source_type, content)
        WHERE NOT EXISTS (
          SELECT 1 FROM public.rag_knowledge_items existing
          WHERE existing.organization_id = p_organization_id
            AND existing.title = v.title
        );
      END IF;
    END IF;
  END IF;
END;
$fn$;

REVOKE ALL ON FUNCTION private.sync_onboarding_foundation(uuid) FROM public, anon, authenticated;

-- Sync customer_gstin during 7-day trial mandate authorization too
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
  v_order_gstin text;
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

  IF p_mandate_subscription_id IS NOT NULL THEN
    SELECT nullif(trim(coalesce(customer_gstin, '')), '') INTO v_order_gstin
    FROM public.saas_billing_orders
    WHERE organization_id = p_organization_id
      AND provider_order_id = p_mandate_subscription_id
    ORDER BY created_at DESC
    LIMIT 1;
  END IF;

  SELECT extra INTO v_org_extra FROM public.organizations WHERE id = p_organization_id FOR UPDATE;
  IF coalesce((v_org_extra->>'trial_plan_locked')::boolean, false)
     OR coalesce(v_ent.voice_minutes_used, 0) > 0 THEN
    IF p_mandate_subscription_id IS NOT NULL
       AND (v_ent.mandate_subscription_id IS NULL OR v_ent.mandate_status <> 'authorized')
       AND (v_norm_plan = v_ent.plan_id OR v_norm_plan IN ('launch', 'free') OR v_ent.plan_id IN ('launch', 'free')) THEN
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

      IF v_order_gstin IS NOT NULL THEN
        UPDATE public.organizations
        SET extra = coalesce(extra, '{}'::jsonb)
              || jsonb_build_object('billing', coalesce(extra->'billing', '{}'::jsonb) || jsonb_build_object('gstin', v_order_gstin)),
            updated_at = now()
        WHERE id = p_organization_id;
      END IF;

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
    OR v_plan.id IN ('payg', 'voice_starter', 'pro_growth', 'hospital', 'specialty_flagship', 'network_chain');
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
      extra = CASE
        WHEN v_order_gstin IS NOT NULL THEN
          (coalesce(extra, '{}'::jsonb) || jsonb_build_object('trial_plan_locked', true))
          || jsonb_build_object('billing', coalesce(extra->'billing', '{}'::jsonb) || jsonb_build_object('gstin', v_order_gstin))
        ELSE coalesce(extra, '{}'::jsonb) || jsonb_build_object('trial_plan_locked', true)
      END,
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
