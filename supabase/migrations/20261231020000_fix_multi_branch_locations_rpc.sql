-- Fix upsert_onboarding_state lowercase location_type check constraint ('clinic'/'branch' instead of 'Clinic')
-- and persist per-branch address + scoped Google Review / Maps URL directly to business_locations.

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

  -- Structured multi-branch sync (name, address jsonb, scoped https Google URL)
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
          )
          ON CONFLICT (organization_id, name) DO UPDATE
          SET active = true,
              phone = coalesce(EXCLUDED.phone, public.business_locations.phone),
              address = CASE WHEN EXCLUDED.address <> '{}'::jsonb THEN EXCLUDED.address ELSE public.business_locations.address END,
              google_review_url = coalesce(EXCLUDED.google_review_url, public.business_locations.google_review_url),
              google_maps_url = coalesce(EXCLUDED.google_maps_url, public.business_locations.google_maps_url),
              updated_at = now();
        END IF;
      END IF;
    END LOOP;
  ELSIF p_branch_names IS NOT NULL AND jsonb_typeof(p_branch_names) = 'array' THEN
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
            p_organization_id, v_branch, CASE WHEN v_idx = 1 THEN 'clinic' ELSE 'branch' END, 'Asia/Kolkata', v_user_id
          )
          ON CONFLICT (organization_id, name) DO UPDATE SET active = true, updated_at = now();
        END IF;
      END IF;
    END LOOP;
  END IF;

  RETURN coalesce(v_next_state, '{}'::jsonb);
END;
$$;
