-- ============================================================================
-- Plan-Scoped Templates, AI Knowledge Concierge Auto-Activation &
-- Stale Dispatch Recovery Cleanup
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

    -- 3. Ensure Voice AI config has shared Plivo DID ('08031008500') & onboarding completion metadata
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

-- Mark pre-fix stale pending dispatches older than 2 minutes as superseded so operational health starts clean
UPDATE public.whatsapp_concierge_dispatches
SET status = 'exhausted',
    last_error = coalesce(last_error, 'Superseded by direct webhook concierge dispatch upgrade'),
    updated_at = now()
WHERE status = 'pending'
  AND created_at < now() - interval '2 minutes';

-- Clean up unentitled marketing templates on non-campaign plans if still in draft/submitted
DELETE FROM public.channel_message_templates cmt
USING public.entitlements e
WHERE cmt.organization_id = e.organization_id
  AND cmt.channel = 'whatsapp'
  AND cmt.event_type = 'marketing_campaign'
  AND e.plan_id IN ('free', 'starter', 'payg', 'voice_starter', 'geo_standalone')
  AND coalesce((e.features->>'campaigns_broadcast')::boolean, false) = false
  AND cmt.status IN ('draft', 'submitted');

-- Backfill AI Appointment Concierge, FAQs & foundations across active/trialing workspaces
DO $backfill$
DECLARE
  v_org_id uuid;
BEGIN
  FOR v_org_id IN
    SELECT o.id
    FROM public.organizations o
    JOIN public.entitlements e ON e.organization_id = o.id
    WHERE e.status IN ('trialing', 'active')
  LOOP
    PERFORM private.sync_onboarding_foundation(v_org_id);
  END LOOP;
END;
$backfill$;
