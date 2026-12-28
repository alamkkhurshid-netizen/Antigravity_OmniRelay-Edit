-- ============================================================================
-- Universal Express Booking v2:
--   1. p_target_date filtering on express_booking_snapshot (Today/Tomorrow/Week)
--   2. Solo clinic detection + per-doctor department_ids + date_options
--   3. Branch-aware filtering when doctors are explicitly mapped to branches
--   4. Persists patient_age back onto patient_profiles during book_express_slot
-- ============================================================================

DROP FUNCTION IF EXISTS public.express_booking_snapshot(uuid, uuid, uuid, text);

CREATE OR REPLACE FUNCTION public.express_booking_snapshot(
  p_organization_id uuid,
  p_branch_id uuid DEFAULT NULL,
  p_department_id uuid DEFAULT NULL,
  p_patient_phone text DEFAULT NULL,
  p_target_date date DEFAULT NULL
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
  v_norm_phone text;
  v_patient_rec record;
  v_wa_profile_name text;
  v_recent_doctor_ids uuid[] := ARRAY[]::uuid[];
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
  v_deposit_paise integer;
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
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING errcode = '42501';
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
        AND coalesce(bl.location_type, 'clinic') <> 'chamber'
        AND pla.location_id = p_branch_id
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

  v_norm_phone := private.normalize_phone_identity(p_patient_phone);
  IF v_norm_phone IS NOT NULL THEN
    SELECT id, full_name, age INTO v_patient_rec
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

    IF v_followup_days > 0 THEN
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

  -- Active physical clinic branches (never expose internal OPD 'chamber' rows as branches)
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
    LIMIT 20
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

  -- Departments list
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

  -- Active doctors with live earliest slot on p_target_date (or next 9 days when NULL)
  FOR v_doc IN
    SELECT DISTINCT ON (br.id)
      br.id AS resource_id,
      br.name AS doctor_name,
      coalesce(br.timezone, v_default_tz, 'Asia/Kolkata') AS tz,
      pp.qualifications,
      pp.specialization,
      pp.consultation_fee_paise,
      pp.follow_up_fee_paise,
      pla.id AS assignment_id,
      pla.location_id,
      bl.name AS location_name,
      bl.location_type,
      pls.service_id,
      os.name AS service_name,
      coalesce(pls.duration_minutes, os.duration_minutes, 30) AS duration_minutes,
      coalesce(pls.buffer_minutes, os.buffer_minutes, 0) AS buffer_minutes,
      coalesce(pls.price_paise, os.price_paise, pp.consultation_fee_paise, 0) AS price_paise,
      pls.deposit_paise,
      coalesce(pls.allowed_payment_modes, ARRAY[coalesce(pls.payment_mode, 'pay_at_location')]::text[]) AS allowed_payment_modes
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
      CASE WHEN p_branch_id IS NOT NULL AND pla.location_id = p_branch_id THEN 0 ELSE 1 END,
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

    SELECT coalesce(array_agg(pd.department_id), ARRAY[]::uuid[])
    INTO v_dept_ids
    FROM public.provider_departments pd
    WHERE pd.organization_id = p_organization_id
      AND pd.resource_id = v_res_id;

    v_is_followup := (v_res_id = ANY(v_recent_doctor_ids));
    IF v_is_followup AND v_doc.follow_up_fee_paise IS NOT NULL THEN
      v_effective_fee := v_doc.follow_up_fee_paise;
    ELSIF v_is_followup AND v_followup_discount_pct > 0 THEN
      v_effective_fee := greatest(0, round(v_fee_paise * (100 - v_followup_discount_pct)::numeric / 100.0)::integer);
    ELSE
      v_effective_fee := v_fee_paise;
    END IF;

    SELECT exists(
      SELECT 1 FROM public.doctor_clinic_links dcl
      WHERE dcl.organization_id = p_organization_id
        AND dcl.resource_id = v_res_id
        AND dcl.status = 'active'
        AND dcl.payment_mode = 'pay_at_clinic'
    ) INTO v_visiting_clinic_only;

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
                 AND (a.status IN ('pending', 'confirmed') OR (a.status = 'payment_pending' AND a.hold_expires_at > now()))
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

    IF v_next_slot IS NOT NULL AND v_svc_id IS NOT NULL THEN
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
        'qualifications', coalesce(nullif(trim(coalesce(v_doc.qualifications, '')), ''), v_doc.specialization, 'Consultant'),
        'specialization', v_doc.specialization,
        'department_ids', to_jsonb(v_dept_ids),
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
      WHEN v_patient_rec.id IS NOT NULL THEN jsonb_build_object(
        'id', v_patient_rec.id,
        'full_name', v_patient_rec.full_name,
        'age', v_patient_rec.age,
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

REVOKE ALL ON FUNCTION public.express_booking_snapshot(uuid, uuid, uuid, text, date) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.express_booking_snapshot(uuid, uuid, uuid, text, date) TO service_role;

-- Update book_express_slot so Option B captured age persists back to patient_profiles
CREATE OR REPLACE FUNCTION private.sync_express_patient_age() RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_norm text;
BEGIN
  IF NEW.patient_age IS NOT NULL AND NEW.organization_id IS NOT NULL THEN
    v_norm := private.normalize_phone_identity(coalesce(NEW.customer_phone, NEW.booking_contact_phone));
    IF v_norm IS NOT NULL THEN
      UPDATE public.patient_profiles
      SET age = NEW.patient_age,
          full_name = coalesce(nullif(trim(full_name), ''), NEW.customer_name),
          last_seen_at = now()
      WHERE organization_id = NEW.organization_id
        AND normalized_phone = v_norm
        AND (age IS NULL OR NEW.patient_relationship = 'self');
    END IF;
  END IF;
  RETURN NEW;
END;
$fn$;

DROP TRIGGER IF EXISTS trg_sync_express_patient_age ON public.appointments;
CREATE TRIGGER trg_sync_express_patient_age
  AFTER INSERT ON public.appointments
  FOR EACH ROW
  WHEN (NEW.patient_age IS NOT NULL)
  EXECUTE FUNCTION private.sync_express_patient_age();
