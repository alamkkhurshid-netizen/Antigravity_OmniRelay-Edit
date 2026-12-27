-- Fix ambiguous PL/pgSQL variable names (resource_id, location_id, assignment_id, department_id)
-- inside public.import_doctor_roster_v2 that caused "column reference \"resource_id\" is ambiguous" on commit.

CREATE OR REPLACE FUNCTION public.import_doctor_roster_v2(
  p_organization_id uuid,
  p_rows jsonb,
  p_commit boolean DEFAULT false,
  p_source_format text DEFAULT 'csv'
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_item jsonb;
  v_row_number integer := 0;
  v_errors jsonb := '[]'::jsonb;
  v_normalized jsonb := '[]'::jsonb;
  v_weekdays jsonb;
  v_weekday_val jsonb;
  v_doctor_name text;
  v_specialization text;
  v_department_name text;
  v_chamber_name text;
  v_start_text text;
  v_end_text text;
  v_contact_phone text;
  v_contact_email text;
  v_slot_minutes integer;
  v_location_id uuid;
  v_resource_id uuid;
  v_assignment_id uuid;
  v_department_id uuid;
  v_imported integer := 0;
  v_is_new boolean;
BEGIN
  IF NOT private.is_organization_member(p_organization_id, 'admin') THEN
    RAISE EXCEPTION 'Administrator access required' USING ERRCODE = '42501';
  END IF;

  IF p_source_format NOT IN ('csv', 'json') OR jsonb_typeof(coalesce(p_rows, 'null'::jsonb)) <> 'array' THEN
    RAISE EXCEPTION 'Invalid roster import';
  END IF;

  IF jsonb_array_length(p_rows) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Import must contain between 1 and 200 rows';
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_rows) LOOP
    v_row_number := v_row_number + 1;
    v_doctor_name := trim(coalesce(v_item->>'doctor_name', ''));
    v_specialization := trim(coalesce(v_item->>'specialization', ''));
    v_department_name := nullif(trim(coalesce(v_item->>'department', '')), '');
    v_chamber_name := trim(coalesce(v_item->>'chamber', ''));
    v_start_text := trim(coalesce(v_item->>'start_time', ''));
    v_end_text := trim(coalesce(v_item->>'end_time', ''));
    v_contact_phone := nullif(trim(coalesce(v_item->>'contact_phone', '')), '');
    v_contact_email := lower(nullif(trim(coalesce(v_item->>'contact_email', '')), ''));
    v_weekdays := coalesce(v_item->'weekdays', '[]'::jsonb);

    BEGIN
      v_slot_minutes := (v_item->>'slot_duration_minutes')::integer;
    EXCEPTION WHEN OTHERS THEN
      v_slot_minutes := 0;
    END;

    SELECT bl.id INTO v_location_id
    FROM public.business_locations bl
    WHERE bl.organization_id = p_organization_id
      AND bl.active
      AND lower(trim(bl.name)) = lower(v_chamber_name)
    LIMIT 1;

    IF char_length(v_doctor_name) NOT BETWEEN 2 AND 120 THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'doctor_name', 'message', 'Enter a doctor name between 2 and 120 characters.'));
    END IF;
    IF v_specialization = '' THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'specialization', 'message', 'Specialization is required.'));
    END IF;
    IF v_location_id IS NULL THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'chamber', 'message', 'Chamber name does not match an active clinic location.'));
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
    IF EXISTS (
      SELECT 1 FROM public.booking_resources r
      WHERE r.organization_id = p_organization_id
        AND lower(trim(r.name)) = lower(v_doctor_name)
    ) THEN
      v_errors := v_errors || jsonb_build_array(jsonb_build_object('row', v_row_number, 'field', 'doctor_name', 'message', 'Doctor already exists; bulk import only creates new doctors.'));
    END IF;

    v_normalized := v_normalized || jsonb_build_array(jsonb_build_object(
      'row', v_row_number,
      'doctor_name', v_doctor_name,
      'specialization', v_specialization,
      'department', v_department_name,
      'contact_phone', v_contact_phone,
      'contact_email', v_contact_email,
      'chamber', v_chamber_name,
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
    v_chamber_name := v_item->>'chamber';

    SELECT bl.id INTO v_location_id
    FROM public.business_locations bl
    WHERE bl.organization_id = p_organization_id
      AND bl.active
      AND lower(trim(bl.name)) = lower(v_chamber_name)
    LIMIT 1;

    SELECT br.id INTO v_resource_id
    FROM public.booking_resources br
    WHERE br.organization_id = p_organization_id
      AND lower(trim(br.name)) = lower(v_doctor_name)
    LIMIT 1;

    v_is_new := v_resource_id IS NULL;
    IF v_is_new THEN
      INSERT INTO public.booking_resources(organization_id, location_id, name, resource_type, timezone)
      SELECT p_organization_id, v_location_id, v_doctor_name, 'doctor', bl.timezone
      FROM public.business_locations bl
      WHERE bl.id = v_location_id
      RETURNING id INTO v_resource_id;

      INSERT INTO public.provider_profiles(resource_id, organization_id, specialization, contact_phone, contact_email, languages)
      VALUES (v_resource_id, p_organization_id, v_item->>'specialization', v_item->>'contact_phone', v_item->>'contact_email', '{}'::text[]);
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

      INSERT INTO public.provider_location_services(organization_id, assignment_id, service_id, active)
      SELECT p_organization_id, v_assignment_id, os.id, true
      FROM public.organization_services os
      WHERE os.organization_id = p_organization_id AND os.active AND os.booking_enabled;
    END IF;

    FOR v_weekday_val IN SELECT value FROM jsonb_array_elements(v_item->'weekdays') LOOP
      INSERT INTO public.availability_rules(organization_id, resource_id, location_id, weekday, start_time, end_time, slot_interval_minutes, active, effective_from)
      VALUES (
        p_organization_id,
        v_resource_id,
        v_location_id,
        (v_weekday_val#>>'{}')::smallint,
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
    auth.uid()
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
GRANT EXECUTE ON FUNCTION public.import_doctor_roster_v2(uuid, jsonb, boolean, text) TO authenticated;
