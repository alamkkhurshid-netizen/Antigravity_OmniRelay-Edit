-- ============================================================================
-- 1. Add missing public.appointments.metadata jsonb column (fixes 42703 in
--    private.expire_stale_payment_holds & create_public_appointment_v2)
-- 2. Guard public.activate_saas_subscription against ₹1 trial_mandate auth webhooks
-- 3. Prefer onboarding draft_voice forwarding/fallback/carrier in sync_onboarding_foundation
-- 4. Repair Cure Clinic's premature active flip caused by Cashfree ₹1 auth webhook
-- ============================================================================

ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS metadata jsonb NOT NULL DEFAULT '{}'::jsonb;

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
  v_pref_forwarding text;
  v_pref_fallback text;
  v_pref_carrier text;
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

    -- 3. Ensure Voice AI config has shared Plivo DID ('08031008500') and honours draft_voice forwarding/fallback
    v_voice_enabled := coalesce((v_ent.features->>'voice_ai_agent')::boolean, false)
      OR coalesce((v_ent.features->>'ai_voice_enabled')::boolean, false)
      OR v_ent.plan_id IN ('payg', 'voice_starter', 'pro_growth', 'hospital', 'specialty_flagship', 'network_chain');

    IF v_voice_enabled THEN
      SELECT * INTO v_existing_voice FROM public.voice_agent_configs WHERE org_id = p_organization_id;
      v_draft_voice := coalesce(v_state->'draft_voice', '{}'::jsonb);
      v_completed_voice := coalesce(v_state->>'status', '') IN ('completed', 'deferred_integrations')
        OR coalesce(v_ent.mandate_status, '') = 'authorized'
        OR (v_state->'completed_steps' @> '["voice"]'::jsonb);

      v_pref_forwarding := nullif(trim(coalesce(v_draft_voice->>'forwarding_phone_number', '')), '');
      v_pref_fallback := nullif(trim(coalesce(v_draft_voice->>'receptionist_phone', '')), '');
      v_pref_carrier := nullif(trim(coalesce(v_draft_voice->>'forwarding_carrier', '')), '');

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
        'receptionist_phone', coalesce(v_pref_fallback, nullif(trim(v_prev_persona->>'receptionist_phone'), ''), v_clean_phone),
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
        coalesce(v_pref_fallback, v_clean_phone, ''),
        coalesce(v_pref_forwarding, v_clean_phone, ''),
        coalesce(nullif(trim(coalesce(v_existing_voice.telephony_mode, '')), ''), 'smart_forwarding'),
        coalesce(v_pref_carrier, 'airtel'),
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
          emergency_fallback_number = coalesce(v_pref_fallback, nullif(trim(public.voice_agent_configs.emergency_fallback_number), ''), EXCLUDED.emergency_fallback_number),
          forwarding_phone_number = coalesce(v_pref_forwarding, nullif(trim(public.voice_agent_configs.forwarding_phone_number), ''), EXCLUDED.forwarding_phone_number),
          telephony_mode = coalesce(nullif(trim(public.voice_agent_configs.telephony_mode), ''), EXCLUDED.telephony_mode),
          forwarding_carrier = coalesce(v_pref_carrier, nullif(trim(public.voice_agent_configs.forwarding_carrier), ''), EXCLUDED.forwarding_carrier),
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

-- Guard activate_saas_subscription so ₹1 trial_mandate auth charges never activate Day-0 paid cycle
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
  v_first_charge_at timestamptz;
BEGIN
  SELECT * INTO v_order FROM public.saas_billing_orders
  WHERE provider_order_id = p_provider_order_id FOR UPDATE;
  IF v_order.id IS NULL THEN RAISE EXCEPTION 'Billing order not found'; END IF;

  SELECT * INTO v_ent FROM public.entitlements WHERE organization_id = v_order.organization_id FOR UPDATE;

  -- Never convert a 7-day trial mandate to active paid billing during the ₹1 mandate verification window
  IF coalesce((v_order.metadata->>'trial_mandate')::boolean, false) = true
     AND nullif(trim(coalesce(v_order.metadata->>'first_charge_at', '')), '') IS NOT NULL THEN
    v_first_charge_at := (v_order.metadata->>'first_charge_at')::timestamptz;
    IF now() < (v_first_charge_at - interval '12 hours') THEN
      UPDATE public.saas_billing_orders
      SET metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
            'auth_payment_id', p_provider_payment_id,
            'auth_verified_at', now()
          ),
          updated_at = now()
      WHERE id = v_order.id;

      PERFORM public.set_initial_trial_plan(
        v_order.organization_id,
        v_order.plan_id,
        v_order.provider,
        p_provider_order_id,
        greatest(1, coalesce((v_order.metadata->>'branch_count')::integer, 1)),
        coalesce((v_order.metadata->>'include_geo_addon')::boolean, false)
      );

      RETURN jsonb_build_object(
        'status', 'trialing',
        'trial_mandate_authorized', true,
        'plan_id', v_order.plan_id,
        'first_charge_at', v_first_charge_at
      );
    END IF;
  END IF;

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

-- Repair any organization prematurely flipped to 'active' during a 7-day trial mandate ₹1 authorization (e.g. Cure Clinic)
DO $repair_trials$
DECLARE
  v_rec record;
BEGIN
  FOR v_rec IN
    SELECT sbo.id AS order_id,
           sbo.organization_id,
           sbo.plan_id,
           sbo.provider_order_id,
           sbo.provider_payment_id,
           (sbo.metadata->>'first_charge_at')::timestamptz AS first_charge_at,
           coalesce((sbo.metadata->>'branch_count')::integer, 2) AS branch_count,
           coalesce((sbo.metadata->>'include_geo_addon')::boolean, false) AS include_geo_addon
    FROM public.saas_billing_orders sbo
    JOIN public.entitlements e ON e.organization_id = sbo.organization_id
    WHERE coalesce((sbo.metadata->>'trial_mandate')::boolean, false) = true
      AND nullif(trim(coalesce(sbo.metadata->>'first_charge_at', '')), '') IS NOT NULL
      AND (sbo.metadata->>'first_charge_at')::timestamptz > now() + interval '12 hours'
      AND sbo.provider_payment_id IS NOT NULL
      AND sbo.provider_payment_id NOT LIKE 'cf_sub_%'
      AND e.status = 'active'
  LOOP
    DELETE FROM public.saas_invoices WHERE billing_order_id = v_rec.order_id;

    UPDATE public.saas_billing_orders
    SET provider_payment_id = NULL,
        paid_at = NULL,
        period_start = v_rec.first_charge_at,
        period_end = v_rec.first_charge_at + interval '1 month',
        metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('auth_payment_id', v_rec.provider_payment_id),
        updated_at = now()
    WHERE id = v_rec.order_id;

    UPDATE public.entitlements
    SET status = 'trialing',
        trial_ends_at = v_rec.first_charge_at,
        current_period_end = v_rec.first_charge_at,
        grace_ends_at = v_rec.first_charge_at + interval '3 days',
        voice_minutes_quota_override = 15,
        conversations_quota = 100,
        max_workspaces = greatest(1, least(5, v_rec.branch_count)),
        mandate_status = 'authorized',
        mandate_subscription_id = v_rec.provider_order_id,
        updated_at = now()
    WHERE organization_id = v_rec.organization_id;

    PERFORM private.sync_onboarding_foundation(v_rec.organization_id);
  END LOOP;
END;
$repair_trials$;
