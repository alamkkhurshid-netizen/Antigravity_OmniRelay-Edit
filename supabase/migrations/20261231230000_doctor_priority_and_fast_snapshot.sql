-- ============================================================================
-- Doctor OPD Priority Ranking (`display_priority`) + Fast `express_booking_snapshot`
-- ============================================================================

-- 1. Add display_priority to booking_resources (1 = highest priority/featured, 100 = standard, 999 = overflow)
ALTER TABLE public.booking_resources
  ADD COLUMN IF NOT EXISTS display_priority integer NOT NULL DEFAULT 100;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'booking_resources_display_priority_range'
  ) THEN
    ALTER TABLE public.booking_resources
      ADD CONSTRAINT booking_resources_display_priority_range
      CHECK (display_priority BETWEEN 1 AND 999);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS booking_resources_org_priority_idx
  ON public.booking_resources (organization_id, active, display_priority, name);

-- 2. Upgrade import_doctor_roster_v2 to support optional `display_priority` cleanly
CREATE OR REPLACE FUNCTION public.import_doctor_roster_v2(
  p_organization_id uuid,
  p_rows jsonb,
  p_commit boolean DEFAULT true,
  p_source_format text DEFAULT 'csv'
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row jsonb;
  v_item jsonb;
  v_row_number integer := 0;
  v_errors jsonb := '[]'::jsonb;
  v_normalized jsonb := '[]'::jsonb;
  v_doctor_name text;
  v_specialization text;
  v_qualifications text;
  v_department_name text;
  v_branch_name text;
  v_branch_id uuid;
  v_chamber_name text;
  v_contact_phone text;
  v_contact_email text;
  v_start_text text;
  v_end_text text;
  v_slot_minutes integer;
  v_fee_inr numeric;
  v_fee_paise integer;
  v_priority_raw text;
  v_priority integer;
  v_weekdays jsonb;
  v_weekday_val jsonb;
  v_wd integer;
  v_location_id uuid;
  v_resource_id uuid;
  v_assignment_id uuid;
  v_department_id uuid;
  v_imported integer := 0;
  v_primary_branch_id uuid;
  v_conflict_branch text;
  v_batch_item jsonb;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role'
     AND NOT private.is_organization_member(p_organization_id, 'admin') THEN
    RAISE EXCEPTION 'Only clinic administrators can import doctor rosters';
  END IF;

  IF p_rows IS NULL OR jsonb_typeof(p_rows) <> 'array' OR jsonb_array_length(p_rows) = 0 THEN
    RETURN jsonb_build_object(
      'valid', false,
      'committed', false,
      'errors', jsonb_build_array(jsonb_build_object('row', 0, 'field', 'rows', 'message', 'Provide at least one doctor schedule row.'))
    );
  END IF;

  IF jsonb_array_length(p_rows) > 1000 THEN
    RETURN jsonb_build_object(
      'valid', false,
      'committed', false,
      'errors', jsonb_build_array(jsonb_build_object('row', 0, 'field', 'rows', 'message', 'Chunk rosters above 1000 rows per batch.'))
    );
  END IF;

  SELECT b.id INTO v_primary_branch_id
  FROM public.business_locations b
  WHERE b.organization_id = p_organization_id
    AND b.active = true
    AND coalesce(b.location_type, 'clinic') <> 'chamber'
  ORDER BY b.created_at ASC
  LIMIT 1;

  FOR v_row IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    v_row_number := v_row_number + 1;
    v_doctor_name := trim(coalesce(v_row->>'doctor_name', ''));
    v_specialization := trim(coalesce(v_row->>'specialization', ''));
    v_qualifications := nullif(trim(coalesce(v_row->>'qualifications', '')), '');
    v_department_name := nullif(trim(coalesce(v_row->>'department', v_specialization, '')), '');
    v_branch_name := nullif(trim(coalesce(v_row->>'branch_name', v_row->>'branch', '')), '');
    v_chamber_name := coalesce(nullif(trim(coalesce(v_row->>'chamber', '')), ''), 'OPD Chamber 1');
    v_contact_phone := nullif(trim(coalesce(v_row->>'contact_phone', '')), '');
    v_contact_email := nullif(trim(coalesce(v_row->>'contact_email', '')), '');
    v_start_text := left(trim(coalesce(v_row->>'start_time', '')), 5);
    v_end_text := left(trim(coalesce(v_row->>'end_time', '')), 5);
    v_slot_minutes := coalesce(nullif(v_row->>'slot_duration_minutes', '')::integer, 15);
    v_fee_inr := coalesce(nullif(regexp_replace(coalesce(v_row->>'consultation_fee', v_row->>'consultation_fee_inr', '0'), '[^0-9.]', '', 'g'), '')::numeric, 0);
    v_fee_paise := greatest(0, round(v_fee_inr * 100)::integer);
    v_weekdays := coalesce(v_row->'weekdays', '[]'::jsonb);

    v_priority_raw := lower(trim(coalesce(v_row->>'display_priority', v_row->>'priority', '')));
    v_priority := CASE
      WHEN v_priority_raw = '' THEN NULL
      WHEN v_priority_raw IN ('top', 'featured', 'p1') THEN 10
      WHEN v_priority_raw IN ('high', 'promoted', 'p2') THEN 25
      WHEN v_priority_raw IN ('standard', 'normal', 'default') THEN 100
      WHEN v_priority_raw IN ('low', 'overflow', 'last') THEN 500
      WHEN v_priority_raw ~ '^\d{1,3}$' THEN least(999, greatest(1, v_priority_raw::integer))
      ELSE NULL
    END;

    IF length(v_doctor_name) < 2 OR length(v_doctor_name) > 120 THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'doctor_name', 'message', 'Enter a doctor name between 2 and 120 characters.'));
    END IF;
    IF v_specialization = '' THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'specialization', 'message', 'Specialization is required.'));
    END IF;

    v_branch_id := v_primary_branch_id;
    IF v_branch_name IS NOT NULL THEN
      SELECT b.id INTO v_branch_id
      FROM public.business_locations b
      WHERE b.organization_id = p_organization_id
        AND b.active = true
        AND coalesce(b.location_type, 'clinic') <> 'chamber'
        AND lower(trim(b.name)) = lower(v_branch_name)
      LIMIT 1;

      IF v_branch_id IS NULL THEN
        SELECT b.id INTO v_branch_id
        FROM public.business_locations b
        WHERE b.organization_id = p_organization_id
          AND b.active = true
          AND coalesce(b.location_type, 'clinic') <> 'chamber'
          AND lower(trim(b.name)) LIKE '%' || lower(v_branch_name) || '%'
        ORDER BY b.created_at ASC
        LIMIT 1;
      END IF;

      IF v_branch_id IS NULL THEN
        v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'branch_name', 'message', format('Branch "%s" does not match any active branch in Business Setup.', v_branch_name)));
      END IF;
    END IF;

    IF v_start_text !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR v_end_text !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' OR v_start_text >= v_end_text THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'time', 'message', 'Use HH:MM values and ensure end time is later.'));
    END IF;
    IF v_slot_minutes NOT BETWEEN 5 AND 240 THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'slot_duration_minutes', 'message', 'Slot duration must be between 5 and 240 minutes.'));
    END IF;
    IF jsonb_typeof(v_weekdays) <> 'array' OR jsonb_array_length(v_weekdays) = 0 OR EXISTS (
      SELECT 1 FROM jsonb_array_elements_text(v_weekdays) d WHERE d !~ '^[0-6]$'
    ) THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'weekdays', 'message', 'Choose weekdays using 0 to 6.'));
    END IF;
    IF v_department_name IS NOT NULL AND char_length(v_department_name) > 80 THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'department', 'message', 'Department must be 80 characters or fewer.'));
    END IF;
    IF v_contact_email IS NOT NULL AND v_contact_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'contact_email', 'message', 'Enter a valid email address.'));
    END IF;
    IF v_contact_phone IS NOT NULL AND private.normalize_phone_identity(v_contact_phone) IS NULL THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'contact_phone', 'message', 'Enter a valid mobile number.'));
    END IF;

    IF v_start_text ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND v_end_text ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND v_start_text < v_end_text THEN
      FOR v_batch_item IN SELECT value FROM jsonb_array_elements(v_normalized) LOOP
        IF lower(trim(v_batch_item->>'doctor_name')) = lower(v_doctor_name)
           AND (v_batch_item->>'branch_id')::uuid IS DISTINCT FROM v_branch_id
           AND (v_batch_item->>'start_time')::time < v_end_text::time
           AND (v_batch_item->>'end_time')::time > v_start_text::time
           AND EXISTS (
             SELECT 1
             FROM jsonb_array_elements_text(v_weekdays) w1
             JOIN jsonb_array_elements_text(v_batch_item->'weekdays') w2 ON w1 = w2
           )
        THEN
          v_errors := v_errors || jsonb_build_array(jsonb_build_object(
            'row', v_row_number,
            'field', 'time',
            'message', format('%s has overlapping OPD timings across branches (%s vs row %s).', v_doctor_name, coalesce(v_branch_name, 'Main Branch'), v_batch_item->>'row')
          ));
          EXIT;
        END IF;
      END LOOP;

      SELECT br.id INTO v_resource_id
      FROM public.booking_resources br
      WHERE br.organization_id = p_organization_id
        AND br.active = true
        AND lower(trim(br.name)) = lower(v_doctor_name)
      LIMIT 1;

      IF v_resource_id IS NOT NULL AND v_branch_id IS NOT NULL THEN
        SELECT coalesce(pb.name, bl.name) INTO v_conflict_branch
        FROM public.availability_rules ar
        JOIN public.business_locations bl ON bl.id = ar.location_id
        LEFT JOIN public.business_locations pb ON pb.id = bl.parent_branch_id
        WHERE ar.organization_id = p_organization_id
          AND ar.resource_id = v_resource_id
          AND ar.active = true
          AND coalesce(bl.parent_branch_id, bl.id) IS DISTINCT FROM v_branch_id
          AND ar.weekday IN (SELECT d::integer FROM jsonb_array_elements_text(v_weekdays) d)
          AND ar.start_time < v_end_text::time
          AND ar.end_time > v_start_text::time
        LIMIT 1;

        IF v_conflict_branch IS NOT NULL THEN
          v_errors := v_errors || jsonb_build_array(jsonb_build_object(
            'row', v_row_number,
            'field', 'time',
            'message', format('%s already sits at "%s" during overlapping hours.', v_doctor_name, v_conflict_branch)
          ));
        END IF;
      END IF;
    END IF;

    v_normalized := v_normalized || jsonb_build_array(jsonb_build_object(
      'row', v_row_number,
      'doctor_name', v_doctor_name,
      'specialization', v_specialization,
      'qualifications', v_qualifications,
      'department', v_department_name,
      'branch_id', v_branch_id,
      'branch_name', v_branch_name,
      'chamber', v_chamber_name,
      'contact_phone', v_contact_phone,
      'contact_email', v_contact_email,
      'fee_paise', v_fee_paise,
      'display_priority', v_priority,
      'weekdays', v_weekdays,
      'start_time', v_start_text,
      'end_time', v_end_text,
      'slot_duration_minutes', v_slot_minutes
    ));
  END LOOP;

  IF jsonb_array_length(v_errors) > 0 OR NOT p_commit THEN
    RETURN jsonb_build_object(
      'valid', jsonb_array_length(v_errors) = 0,
      'committed', false,
      'row_count', jsonb_array_length(p_rows),
      'rows', v_normalized,
      'errors', v_errors
    );
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(v_normalized) LOOP
    v_doctor_name := v_item->>'doctor_name';
    v_branch_id := (v_item->>'branch_id')::uuid;
    v_chamber_name := v_item->>'chamber';
    v_fee_paise := coalesce((v_item->>'fee_paise')::integer, 0);
    v_priority := nullif(v_item->>'display_priority', '')::integer;

    SELECT bl.id INTO v_location_id
    FROM public.business_locations bl
    WHERE bl.organization_id = p_organization_id
      AND bl.active = true
      AND bl.location_type = 'chamber'
      AND (
        bl.parent_branch_id IS NOT DISTINCT FROM v_branch_id
        OR (nullif(trim(coalesce(v_item->>'branch_name', '')), '') IS NULL AND bl.parent_branch_id IS NULL)
      )
      AND lower(trim(bl.name)) = lower(v_chamber_name)
    ORDER BY CASE WHEN bl.parent_branch_id IS NOT DISTINCT FROM v_branch_id THEN 0 ELSE 1 END
    LIMIT 1;

    IF v_location_id IS NOT NULL AND v_branch_id IS NOT NULL THEN
      UPDATE public.business_locations
      SET parent_branch_id = v_branch_id
      WHERE id = v_location_id AND parent_branch_id IS NULL;
    END IF;

    IF v_location_id IS NULL AND v_branch_id IS NOT NULL THEN
      IF lower(v_chamber_name) = coalesce((SELECT lower(trim(name)) FROM public.business_locations WHERE id = v_branch_id), '') THEN
        v_location_id := v_branch_id;
      ELSE
        INSERT INTO public.business_locations (
          organization_id, name, location_type, parent_branch_id, timezone, active, created_by
        ) VALUES (
          p_organization_id,
          v_chamber_name,
          'chamber',
          v_branch_id,
          'Asia/Kolkata',
          true,
          coalesce(
            auth.uid(),
            (SELECT bl.created_by FROM public.business_locations bl WHERE bl.id = v_branch_id),
            (SELECT a.user_id FROM public.agents a WHERE a.organization_id = p_organization_id AND a.ai = false AND a.user_id IS NOT NULL ORDER BY a.created_at ASC LIMIT 1)
          )
        )
        RETURNING id INTO v_location_id;
      END IF;
    END IF;

    IF v_location_id IS NULL THEN
      v_location_id := v_primary_branch_id;
    END IF;

    SELECT br.id INTO v_resource_id
    FROM public.booking_resources br
    WHERE br.organization_id = p_organization_id
      AND lower(trim(br.name)) = lower(v_doctor_name)
    LIMIT 1;

    IF v_resource_id IS NULL THEN
      INSERT INTO public.booking_resources(organization_id, location_id, name, resource_type, timezone, active, display_priority)
      SELECT p_organization_id, v_location_id, v_doctor_name, 'doctor', coalesce(bl.timezone, 'Asia/Kolkata'), true, coalesce(v_priority, 100)
      FROM public.business_locations bl
      WHERE bl.id = v_location_id
      RETURNING id INTO v_resource_id;

      INSERT INTO public.provider_profiles(
        resource_id, organization_id, specialization, qualifications, consultation_fee_paise, contact_phone, contact_email, languages
      ) VALUES (
        v_resource_id, p_organization_id, v_item->>'specialization', v_item->>'qualifications',
        CASE WHEN v_fee_paise > 0 THEN v_fee_paise ELSE NULL END,
        v_item->>'contact_phone', v_item->>'contact_email', '{}'::text[]
      ) ON CONFLICT (resource_id) DO UPDATE SET
        specialization = coalesce(excluded.specialization, public.provider_profiles.specialization),
        qualifications = coalesce(excluded.qualifications, public.provider_profiles.qualifications),
        contact_phone = coalesce(excluded.contact_phone, public.provider_profiles.contact_phone),
        contact_email = coalesce(excluded.contact_email, public.provider_profiles.contact_email);
    ELSE
      UPDATE public.booking_resources
      SET active = true,
          display_priority = coalesce(v_priority, display_priority),
          updated_at = now()
      WHERE id = v_resource_id;
      UPDATE public.provider_profiles
      SET specialization = coalesce(nullif(v_item->>'specialization', ''), specialization),
          qualifications = coalesce(nullif(v_item->>'qualifications', ''), qualifications),
          contact_phone = coalesce(nullif(v_item->>'contact_phone', ''), contact_phone),
          contact_email = coalesce(nullif(v_item->>'contact_email', ''), contact_email)
      WHERE resource_id = v_resource_id;
    END IF;

    SELECT pla.id INTO v_assignment_id
    FROM public.provider_location_assignments pla
    WHERE pla.organization_id = p_organization_id
      AND pla.resource_id = v_resource_id
      AND pla.location_id = v_location_id
    LIMIT 1;

    IF v_assignment_id IS NULL THEN
      INSERT INTO public.provider_location_assignments(organization_id, resource_id, location_id, active, effective_from, booking_window_days)
      VALUES (p_organization_id, v_resource_id, v_location_id, true, current_date, 60)
      RETURNING id INTO v_assignment_id;
    ELSE
      UPDATE public.provider_location_assignments SET active = true WHERE id = v_assignment_id;
    END IF;

    INSERT INTO public.provider_location_services(organization_id, assignment_id, service_id, price_paise, active)
    SELECT
      p_organization_id,
      v_assignment_id,
      os.id,
      CASE WHEN v_fee_paise > 0 THEN v_fee_paise ELSE os.price_paise END,
      true
    FROM public.organization_services os
    WHERE os.organization_id = p_organization_id AND os.active AND os.booking_enabled
    ON CONFLICT (assignment_id, service_id) DO UPDATE
    SET price_paise = CASE WHEN v_fee_paise > 0 THEN v_fee_paise ELSE public.provider_location_services.price_paise END,
        active = true,
        updated_at = now();

    FOR v_weekday_val IN SELECT value FROM jsonb_array_elements(v_item->'weekdays') LOOP
      v_wd := (v_weekday_val#>>'{}')::integer;
      INSERT INTO public.availability_rules(
        organization_id, resource_id, location_id, weekday, start_time, end_time, slot_interval_minutes, active, effective_from
      ) VALUES (
        p_organization_id,
        v_resource_id,
        v_location_id,
        v_wd,
        (v_item->>'start_time')::time,
        (v_item->>'end_time')::time,
        (v_item->>'slot_duration_minutes')::integer,
        true,
        current_date
      )
      ON CONFLICT (resource_id, location_id, weekday, start_time, end_time) DO UPDATE
      SET slot_interval_minutes = excluded.slot_interval_minutes,
          active = true,
          effective_from = current_date,
          effective_to = null,
          updated_at = now();
    END LOOP;

    v_department_name := v_item->>'department';
    IF v_department_name IS NOT NULL THEN
      SELECT cd.id INTO v_department_id
      FROM public.clinic_departments cd
      WHERE cd.organization_id = p_organization_id
        AND lower(trim(cd.name)) = lower(v_department_name)
      LIMIT 1;

      IF v_department_id IS NULL THEN
        INSERT INTO public.clinic_departments(organization_id, name, active, sort_order)
        VALUES (p_organization_id, v_department_name, true, 999)
        RETURNING id INTO v_department_id;
      END IF;

      INSERT INTO public.provider_departments(organization_id, resource_id, department_id, primary_department)
      VALUES (
        p_organization_id,
        v_resource_id,
        v_department_id,
        NOT EXISTS (
          SELECT 1 FROM public.provider_departments pd
          WHERE pd.organization_id = p_organization_id AND pd.resource_id = v_resource_id
        )
      )
      ON CONFLICT (department_id, resource_id) DO NOTHING;
    END IF;

    v_imported := v_imported + 1;
  END LOOP;

  INSERT INTO public.doctor_import_jobs(organization_id, source_format, row_count, imported_count, status, payload_hash, created_by)
  VALUES (
    p_organization_id,
    p_source_format,
    jsonb_array_length(p_rows),
    v_imported,
    'completed',
    encode(extensions.digest(convert_to(p_rows::text, 'UTF8'), 'sha256'), 'hex'),
    coalesce(
      auth.uid(),
      (SELECT a.user_id FROM public.agents a WHERE a.organization_id = p_organization_id AND a.ai = false AND a.user_id IS NOT NULL ORDER BY a.created_at ASC LIMIT 1)
    )
  );

  RETURN jsonb_build_object(
    'valid', true,
    'committed', true,
    'row_count', jsonb_array_length(p_rows),
    'imported_count', v_imported,
    'errors', '[]'::jsonb
  );
END;
$$;

REVOKE ALL ON FUNCTION public.import_doctor_roster_v2(uuid, jsonb, boolean, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.import_doctor_roster_v2(uuid, jsonb, boolean, text) TO authenticated, service_role;

-- 3. Drop old 5-arg express_booking_snapshot and replace with priority-aware + fast p_include_slots mode
DROP FUNCTION IF EXISTS public.express_booking_snapshot(uuid, uuid, uuid, text, date);

CREATE OR REPLACE FUNCTION public.express_booking_snapshot(
  p_organization_id uuid,
  p_branch_id uuid DEFAULT NULL,
  p_department_id uuid DEFAULT NULL,
  p_patient_phone text DEFAULT NULL,
  p_target_date date DEFAULT NULL,
  p_include_slots boolean DEFAULT true
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_settings public.whatsapp_booking_settings%rowtype;
  v_profile public.onboarding_profiles%rowtype;
  v_org public.organizations%rowtype;
  v_lead_minutes integer := 30;
  v_followup_days integer := 7;
  v_followup_discount_pct integer := 0;
  v_token_mode boolean := false;
  v_has_gateway boolean := false;
  v_has_branch_mappings boolean := false;
  v_total_active_doctors integer := 0;
  v_compute_slots boolean := true;
  v_norm_phone text;
  v_patient_id uuid;
  v_patient_name text;
  v_patient_age integer;
  v_wa_profile_name text;
  v_recent_doctor_ids uuid[] := ARRAY[]::uuid[];
  v_visiting_only_ids uuid[] := ARRAY[]::uuid[];
  v_branches jsonb := '[]'::jsonb;
  v_departments jsonb := '[]'::jsonb;
  v_doctors jsonb := '[]'::jsonb;
  v_date_options jsonb := '[]'::jsonb;
  v_default_tz text := 'Asia/Kolkata';
  v_today_local date;
  v_doc record;
  v_dept_ids uuid[];
  v_res_id uuid;
  v_loc_id uuid;
  v_loc_name text;
  v_svc_id uuid;
  v_svc_name text;
  v_dur integer;
  v_buf integer;
  v_fee_paise integer;
  v_effective_fee integer;
  v_is_followup boolean := false;
  v_allowed_modes text[];
  v_visiting_clinic_only boolean := false;
  v_pay_mode text;
  v_tz text;
  v_day date;
  v_start_offset integer := 0;
  v_end_offset integer := 8;
  v_rule record;
  v_cur timestamp;
  v_end_local timestamp;
  v_slot_ts timestamptz;
  v_next_slot timestamptz;
  v_next_label text;
  v_min_ts timestamptz;
  v_slot_idx integer := 0;
  v_walkin_nth integer := 0;
  v_has_rule boolean := false;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_org FROM public.organizations WHERE id = p_organization_id;
  IF v_org.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Organization not found');
  END IF;

  SELECT * INTO v_profile FROM public.onboarding_profiles WHERE organization_id = p_organization_id;
  SELECT * INTO v_settings FROM public.whatsapp_booking_settings WHERE organization_id = p_organization_id;

  v_lead_minutes := coalesce(v_settings.express_lead_minutes, 30);
  v_followup_days := coalesce(v_settings.followup_window_days, 7);
  v_followup_discount_pct := coalesce(v_settings.followup_fee_discount_pct, 0);
  v_token_mode := coalesce(v_settings.token_mode_enabled, false);
  v_walkin_nth := greatest(0, coalesce(v_settings.walkin_every_nth_slot, 0));
  v_min_ts := now() + make_interval(mins => v_lead_minutes);

  SELECT exists(
    SELECT 1 FROM public.payment_gateway_connections pgc
    WHERE pgc.organization_id = p_organization_id
      AND pgc.provider IN ('razorpay', 'cashfree', 'upi_direct')
      AND pgc.status IN ('live', 'test', 'connected')
  ) INTO v_has_gateway;

  IF p_branch_id IS NOT NULL THEN
    SELECT exists(
      SELECT 1
      FROM public.provider_location_assignments pla
      JOIN public.business_locations bl ON bl.id = pla.location_id
      WHERE pla.organization_id = p_organization_id
        AND pla.active = true
        AND bl.active = true
        AND (pla.location_id = p_branch_id OR bl.parent_branch_id = p_branch_id)
    ) INTO v_has_branch_mappings;
  END IF;

  SELECT count(DISTINCT br.id)
  INTO v_total_active_doctors
  FROM public.booking_resources br
  JOIN public.provider_location_assignments pla
    ON pla.resource_id = br.id
   AND pla.organization_id = p_organization_id
   AND pla.active = true
  WHERE br.organization_id = p_organization_id
    AND br.active = true;

  -- Compute live slots whenever caller requested them, a specific department is chosen, or solo clinic
  v_compute_slots := coalesce(p_include_slots, true) OR p_department_id IS NOT NULL OR v_total_active_doctors <= 1;

  v_norm_phone := private.normalize_phone_identity(p_patient_phone);
  IF v_norm_phone IS NOT NULL THEN
    SELECT id, full_name, age INTO v_patient_id, v_patient_name, v_patient_age
    FROM public.patient_profiles
    WHERE organization_id = p_organization_id
      AND normalized_phone = v_norm_phone
    ORDER BY last_seen_at DESC NULLS LAST, created_at DESC
    LIMIT 1;

    SELECT nullif(trim(c.name), '') INTO v_wa_profile_name
    FROM public.conversations c
    WHERE c.organization_id = p_organization_id
      AND c.service = 'whatsapp'
      AND private.normalize_phone_identity(c.contact_address) = v_norm_phone
      AND nullif(trim(c.name), '') IS NOT NULL
      AND trim(c.name) !~ '^\+?[0-9\s\-]{6,}$'
    ORDER BY c.updated_at DESC NULLS LAST
    LIMIT 1;

    IF v_followup_days > 0 AND v_compute_slots THEN
      SELECT coalesce(array_agg(DISTINCT a.resource_id), ARRAY[]::uuid[])
      INTO v_recent_doctor_ids
      FROM public.appointments a
      WHERE a.organization_id = p_organization_id
        AND a.resource_id IS NOT NULL
        AND a.status IN ('confirmed', 'completed')
        AND a.starts_at >= now() - make_interval(days => v_followup_days)
        AND a.starts_at <= now()
        AND private.normalize_phone_identity(coalesce(a.customer_phone, a.booking_contact_phone)) = v_norm_phone;
    END IF;
  END IF;

  SELECT coalesce(array_agg(DISTINCT dcl.resource_id), ARRAY[]::uuid[])
  INTO v_visiting_only_ids
  FROM public.doctor_clinic_links dcl
  WHERE dcl.organization_id = p_organization_id
    AND dcl.status = 'active'
    AND dcl.payment_mode = 'pay_at_clinic';

  SELECT coalesce(jsonb_agg(b ORDER BY b_sort), '[]'::jsonb)
  INTO v_branches
  FROM (
    SELECT jsonb_build_object(
      'id', bl.id,
      'name', bl.name,
      'location_type', bl.location_type,
      'address', bl.address,
      'google_maps_url', coalesce(nullif(trim(coalesce(bl.google_maps_url, '')), ''), nullif(trim(coalesce(bl.google_review_url, '')), '')),
      'timezone', coalesce(bl.timezone, 'Asia/Kolkata')
    ) AS b,
    bl.created_at AS b_sort
    FROM public.business_locations bl
    WHERE bl.organization_id = p_organization_id
      AND bl.active = true
      AND coalesce(bl.location_type, 'clinic') <> 'chamber'
    ORDER BY bl.created_at ASC
    LIMIT 30
  ) sub;

  SELECT coalesce(
    (SELECT bl.timezone FROM public.business_locations bl WHERE bl.organization_id = p_organization_id AND bl.active = true ORDER BY bl.created_at ASC LIMIT 1),
    'Asia/Kolkata'
  ) INTO v_default_tz;

  v_today_local := (now() AT TIME ZONE v_default_tz)::date;
  FOR i IN 0..8 LOOP
    v_day := v_today_local + i;
    v_date_options := v_date_options || jsonb_build_array(jsonb_build_object(
      'date', to_char(v_day, 'YYYY-MM-DD'),
      'label', CASE
        WHEN i = 0 THEN 'Today (' || to_char(v_day, 'DD Mon') || ')'
        WHEN i = 1 THEN 'Tomorrow (' || to_char(v_day, 'DD Mon') || ')'
        ELSE to_char(v_day, 'Dy DD Mon')
      END,
      'short_label', CASE
        WHEN i = 0 THEN 'Today'
        WHEN i = 1 THEN 'Tomorrow'
        ELSE to_char(v_day, 'Dy DD Mon')
      END
    ));
  END LOOP;

  SELECT coalesce(jsonb_agg(d ORDER BY d_sort, d_name), '[]'::jsonb)
  INTO v_departments
  FROM (
    SELECT jsonb_build_object(
      'id', cd.id,
      'name', cd.name,
      'description', cd.description
    ) AS d,
    coalesce(cd.sort_order, 0) AS d_sort,
    cd.name AS d_name
    FROM public.clinic_departments cd
    WHERE cd.organization_id = p_organization_id
    ORDER BY coalesce(cd.sort_order, 0) ASC, cd.name ASC
    LIMIT 50
  ) dep;

  FOR v_doc IN
    SELECT DISTINCT ON (br.id, coalesce(bl.parent_branch_id, bl.id))
      br.id AS resource_id,
      br.name AS doctor_name,
      coalesce(br.display_priority, 100) AS display_priority,
      coalesce(br.timezone, v_default_tz, 'Asia/Kolkata') AS tz,
      pp.qualifications,
      pp.specialization,
      pp.consultation_fee_paise,
      pp.follow_up_fee_paise,
      pla.id AS assignment_id,
      pla.location_id,
      coalesce(bl.parent_branch_id, bl.id) AS resolved_branch_id,
      bl.name AS location_name,
      bl.location_type,
      pls.service_id,
      os.name AS service_name,
      coalesce(pls.duration_minutes, os.duration_minutes, 30) AS duration_minutes,
      coalesce(pls.buffer_minutes, os.buffer_minutes, 0) AS buffer_minutes,
      coalesce(pls.price_paise, os.price_paise, pp.consultation_fee_paise, 0) AS price_paise,
      pls.deposit_paise,
      coalesce(pls.allowed_payment_modes, ARRAY[coalesce(pls.payment_mode, 'pay_at_location')]::text[]) AS allowed_payment_modes,
      coalesce((
        SELECT array_agg(pd.department_id)
        FROM public.provider_departments pd
        WHERE pd.organization_id = p_organization_id
          AND pd.resource_id = br.id
      ), ARRAY[]::uuid[]) AS department_ids
    FROM public.booking_resources br
    JOIN public.provider_location_assignments pla
      ON pla.resource_id = br.id
     AND pla.organization_id = p_organization_id
     AND pla.active = true
     AND current_date >= pla.effective_from
     AND (pla.effective_to IS NULL OR current_date <= pla.effective_to)
    JOIN public.business_locations bl
      ON bl.id = pla.location_id
     AND bl.active = true
    LEFT JOIN public.provider_profiles pp
      ON pp.resource_id = br.id
    LEFT JOIN public.provider_location_services pls
      ON pls.assignment_id = pla.id
     AND pls.active = true
    LEFT JOIN public.organization_services os
      ON os.id = pls.service_id
     AND os.active = true
     AND os.booking_enabled = true
    WHERE br.organization_id = p_organization_id
      AND br.active = true
      AND (
        NOT v_has_branch_mappings
        OR p_branch_id IS NULL
        OR pla.location_id = p_branch_id
        OR bl.parent_branch_id = p_branch_id
      )
      AND (
        p_department_id IS NULL
        OR EXISTS (
          SELECT 1 FROM public.provider_departments pd
          WHERE pd.organization_id = p_organization_id
            AND pd.resource_id = br.id
            AND pd.department_id = p_department_id
        )
      )
    ORDER BY
      br.id,
      coalesce(bl.parent_branch_id, bl.id),
      CASE WHEN pls.service_id IS NOT NULL THEN 0 ELSE 1 END,
      pla.created_at ASC
  LOOP
    v_res_id := v_doc.resource_id;
    v_loc_id := v_doc.location_id;
    v_loc_name := v_doc.location_name;
    v_svc_id := v_doc.service_id;
    v_svc_name := coalesce(v_doc.service_name, 'Doctor Consultation');
    v_dur := greatest(5, coalesce(v_doc.duration_minutes, 30));
    v_buf := greatest(0, coalesce(v_doc.buffer_minutes, 0));
    v_tz := v_doc.tz;
    v_fee_paise := greatest(0, coalesce(v_doc.price_paise, 0));
    v_dept_ids := v_doc.department_ids;

    IF v_svc_id IS NULL THEN
      CONTINUE;
    END IF;

    v_is_followup := (v_res_id = ANY(v_recent_doctor_ids));
    IF v_is_followup AND v_doc.follow_up_fee_paise IS NOT NULL THEN
      v_effective_fee := v_doc.follow_up_fee_paise;
    ELSIF v_is_followup AND v_followup_discount_pct > 0 THEN
      v_effective_fee := greatest(0, round(v_fee_paise * (100 - v_followup_discount_pct)::numeric / 100.0)::integer);
    ELSE
      v_effective_fee := v_fee_paise;
    END IF;

    v_visiting_clinic_only := (v_res_id = ANY(v_visiting_only_ids));
    v_allowed_modes := coalesce(v_doc.allowed_payment_modes, ARRAY['pay_at_location']::text[]);
    IF NOT v_has_gateway OR v_visiting_clinic_only OR v_effective_fee <= 0 THEN
      v_pay_mode := 'PAY_AT_CLINIC';
    ELSIF ('full_online' = ANY(v_allowed_modes) OR 'deposit_online' = ANY(v_allowed_modes))
      AND ('pay_at_location' = ANY(v_allowed_modes)) THEN
      v_pay_mode := 'HYBRID';
    ELSIF ('full_online' = ANY(v_allowed_modes) OR 'deposit_online' = ANY(v_allowed_modes)) THEN
      v_pay_mode := 'PAY_ONLINE';
    ELSE
      v_pay_mode := 'PAY_AT_CLINIC';
    END IF;

    IF NOT v_compute_slots THEN
      -- Fast directory/branch mode: verify an active weekday shift exists in the target date or 9-day window
      SELECT exists(
        SELECT 1 FROM public.availability_rules r
        WHERE r.organization_id = p_organization_id
          AND r.resource_id = v_res_id
          AND r.active = true
          AND (r.location_id = v_loc_id OR r.location_id IS NULL)
          AND (p_target_date IS NULL OR r.weekday = extract(dow FROM p_target_date)::integer)
          AND (r.effective_from IS NULL OR coalesce(p_target_date, v_today_local) >= r.effective_from)
          AND (r.effective_to IS NULL OR coalesce(p_target_date, v_today_local) <= r.effective_to)
      ) INTO v_has_rule;

      IF v_has_rule THEN
        v_doctors := v_doctors || jsonb_build_array(jsonb_build_object(
          'resource_id', v_res_id,
          'doctor_name', v_doc.doctor_name,
          'display_priority', v_doc.display_priority,
          'qualifications', coalesce(nullif(trim(coalesce(v_doc.qualifications, '')), ''), v_doc.specialization, 'Consultant'),
          'specialization', v_doc.specialization,
          'department_ids', to_jsonb(v_dept_ids),
          'branch_id', v_doc.resolved_branch_id,
          'location_id', v_loc_id,
          'location_name', v_loc_name,
          'service_id', v_svc_id,
          'service_name', v_svc_name,
          'fee_paise', v_fee_paise,
          'effective_fee_paise', v_effective_fee,
          'is_followup', v_is_followup,
          'deposit_paise', coalesce(v_doc.deposit_paise, 0),
          'payment_mode', v_pay_mode,
          'allowed_payment_modes', to_jsonb(v_allowed_modes),
          'next_slot_starts_at', NULL,
          'next_slot_label', NULL,
          'timezone', v_tz
        ));
      END IF;
      CONTINUE;
    END IF;

    IF p_target_date IS NOT NULL THEN
      v_start_offset := 0;
      v_end_offset := 0;
    ELSE
      v_start_offset := 0;
      v_end_offset := 8;
    END IF;

    v_next_slot := NULL;
    FOR i IN v_start_offset..v_end_offset LOOP
      v_day := coalesce(p_target_date, ((now() AT TIME ZONE v_tz)::date + i));
      FOR v_rule IN
        SELECT * FROM public.availability_rules r
        WHERE r.organization_id = p_organization_id
          AND r.resource_id = v_res_id
          AND r.active = true
          AND r.weekday = extract(dow FROM v_day)::integer
          AND (r.location_id = v_loc_id OR r.location_id IS NULL)
          AND (r.effective_from IS NULL OR v_day >= r.effective_from)
          AND (r.effective_to IS NULL OR v_day <= r.effective_to)
        ORDER BY CASE WHEN r.location_id = v_loc_id THEN 0 ELSE 1 END, r.start_time ASC
      LOOP
        v_cur := v_day + v_rule.start_time;
        v_end_local := v_day + v_rule.end_time;
        v_slot_idx := 0;
        WHILE v_cur + make_interval(mins => v_dur + v_buf) <= v_end_local LOOP
          v_slot_idx := v_slot_idx + 1;
          v_slot_ts := v_cur AT TIME ZONE v_tz;
          IF (v_walkin_nth = 0 OR mod(v_slot_idx, v_walkin_nth) <> 0)
             AND v_slot_ts >= v_min_ts
             AND NOT EXISTS (
               SELECT 1 FROM public.appointments a
               WHERE a.resource_id = v_res_id
                 AND (a.status IN ('pending', 'confirmed', 'arrived', 'in_consultation') OR (a.status = 'payment_pending' AND a.hold_expires_at > now()))
                 AND tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(v_slot_ts, v_slot_ts + make_interval(mins => v_dur + v_buf), '[)')
             )
             AND NOT EXISTS (
               SELECT 1 FROM public.schedule_exceptions e
               WHERE e.organization_id = p_organization_id
                 AND e.status = 'active'
                 AND (e.resource_id IS NULL OR e.resource_id = v_res_id)
                 AND (e.location_id IS NULL OR e.location_id = v_loc_id)
                 AND tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(v_slot_ts, v_slot_ts + make_interval(mins => v_dur + v_buf), '[)')
             )
          THEN
            v_next_slot := v_slot_ts;
            EXIT;
          END IF;
          v_cur := v_cur + make_interval(mins => greatest(5, coalesce(v_rule.slot_interval_minutes, 15)));
        END LOOP;
        EXIT WHEN v_next_slot IS NOT NULL;
      END LOOP;
      EXIT WHEN v_next_slot IS NOT NULL;
    END LOOP;

    IF v_next_slot IS NOT NULL THEN
      v_next_label := CASE
        WHEN (v_next_slot AT TIME ZONE v_tz)::date = (now() AT TIME ZONE v_tz)::date
          THEN 'Today ' || to_char(v_next_slot AT TIME ZONE v_tz, 'FMHH12:MI AM')
        WHEN (v_next_slot AT TIME ZONE v_tz)::date = (now() AT TIME ZONE v_tz)::date + 1
          THEN 'Tomorrow ' || to_char(v_next_slot AT TIME ZONE v_tz, 'FMHH12:MI AM')
        ELSE to_char(v_next_slot AT TIME ZONE v_tz, 'Dy DD Mon FMHH12:MI AM')
      END;

      v_doctors := v_doctors || jsonb_build_array(jsonb_build_object(
        'resource_id', v_res_id,
        'doctor_name', v_doc.doctor_name,
        'display_priority', v_doc.display_priority,
        'qualifications', coalesce(nullif(trim(coalesce(v_doc.qualifications, '')), ''), v_doc.specialization, 'Consultant'),
        'specialization', v_doc.specialization,
        'department_ids', to_jsonb(v_dept_ids),
        'branch_id', v_doc.resolved_branch_id,
        'location_id', v_loc_id,
        'location_name', v_loc_name,
        'service_id', v_svc_id,
        'service_name', v_svc_name,
        'fee_paise', v_fee_paise,
        'effective_fee_paise', v_effective_fee,
        'is_followup', v_is_followup,
        'deposit_paise', coalesce(v_doc.deposit_paise, 0),
        'payment_mode', v_pay_mode,
        'allowed_payment_modes', to_jsonb(v_allowed_modes),
        'next_slot_starts_at', v_next_slot,
        'next_slot_label', v_next_label,
        'timezone', v_tz
      ));
    END IF;
  END LOOP;

  -- Sort doctors by Clinic Priority (display_priority ASC), then earliest slot, then name
  SELECT coalesce(
    jsonb_agg(
      elem ORDER BY
        coalesce((elem->>'display_priority')::integer, 100) ASC,
        elem->>'next_slot_starts_at' ASC NULLS LAST,
        elem->>'doctor_name' ASC
    ),
    '[]'::jsonb
  )
  INTO v_doctors
  FROM jsonb_array_elements(v_doctors) AS elem;

  RETURN jsonb_build_object(
    'ok', true,
    'organization_id', p_organization_id,
    'clinic_name', coalesce(nullif(trim(coalesce(v_profile.business_name, v_org.name, '')), ''), 'Clinic'),
    'timezone', v_default_tz,
    'express_lead_minutes', v_lead_minutes,
    'token_mode_enabled', v_token_mode,
    'has_online_gateway', v_has_gateway,
    'is_solo_clinic', (jsonb_array_length(v_branches) <= 1 AND v_total_active_doctors <= 1),
    'total_active_doctors', v_total_active_doctors,
    'target_date', CASE WHEN p_target_date IS NOT NULL THEN to_char(p_target_date, 'YYYY-MM-DD') ELSE NULL END,
    'patient', CASE
      WHEN v_patient_id IS NOT NULL THEN jsonb_build_object(
        'id', v_patient_id,
        'full_name', v_patient_name,
        'age', v_patient_age,
        'whatsapp_name', v_wa_profile_name
      )
      WHEN v_wa_profile_name IS NOT NULL THEN jsonb_build_object(
        'id', NULL,
        'full_name', NULL,
        'age', NULL,
        'whatsapp_name', v_wa_profile_name
      )
      ELSE NULL
    END,
    'date_options', v_date_options,
    'branches', v_branches,
    'departments', v_departments,
    'doctors', v_doctors
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.express_booking_snapshot(uuid, uuid, uuid, text, date, boolean) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.express_booking_snapshot(uuid, uuid, uuid, text, date, boolean) TO service_role;
