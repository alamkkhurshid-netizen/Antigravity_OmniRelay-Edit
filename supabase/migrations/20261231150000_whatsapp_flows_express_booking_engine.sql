-- ============================================================================
-- WhatsApp Flows (data_exchange) + Express Booking Atomic Lock +
-- Symptom/QR Pre-Selection + Follow-Up Fee & Late-Webhook Safety
-- ============================================================================

ALTER TABLE public.whatsapp_booking_settings
  ADD COLUMN IF NOT EXISTS express_lead_minutes integer NOT NULL DEFAULT 30 CHECK (express_lead_minutes BETWEEN 0 AND 240),
  ADD COLUMN IF NOT EXISTS token_mode_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS followup_window_days integer NOT NULL DEFAULT 7 CHECK (followup_window_days BETWEEN 0 AND 90),
  ADD COLUMN IF NOT EXISTS followup_fee_discount_pct integer NOT NULL DEFAULT 0 CHECK (followup_fee_discount_pct BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS whatsapp_flow_id text,
  ADD COLUMN IF NOT EXISTS whatsapp_flow_status text NOT NULL DEFAULT 'not_configured',
  ADD COLUMN IF NOT EXISTS whatsapp_flow_endpoint_version text DEFAULT 'v1',
  ADD COLUMN IF NOT EXISTS walkin_every_nth_slot integer NOT NULL DEFAULT 0 CHECK (walkin_every_nth_slot >= 0);

ALTER TABLE public.provider_profiles
  ADD COLUMN IF NOT EXISTS follow_up_fee_paise integer CHECK (follow_up_fee_paise IS NULL OR follow_up_fee_paise >= 0);

-- 1. Live snapshot for WhatsApp Flows Screen 1 (Branches, Specialities, Doctors, Lead-Time Slots, Returning Patient)
CREATE OR REPLACE FUNCTION public.express_booking_snapshot(
  p_organization_id uuid,
  p_branch_id uuid DEFAULT NULL,
  p_department_id uuid DEFAULT NULL,
  p_patient_phone text DEFAULT NULL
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
  v_norm_phone text;
  v_patient_rec record;
  v_recent_doctor_ids uuid[] := ARRAY[]::uuid[];
  v_branches jsonb := '[]'::jsonb;
  v_departments jsonb := '[]'::jsonb;
  v_doctors jsonb := '[]'::jsonb;
  v_doc record;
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

  v_norm_phone := private.normalize_phone_identity(p_patient_phone);
  IF v_norm_phone IS NOT NULL THEN
    SELECT id, full_name, age INTO v_patient_rec
    FROM public.patient_profiles
    WHERE organization_id = p_organization_id
      AND normalized_phone = v_norm_phone
    ORDER BY last_seen_at DESC NULLS LAST, created_at DESC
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

  -- Active branches (never expose internal OPD 'chamber' rows as branches)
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

  -- Active doctors with live next slot >= now() + express_lead_minutes
  FOR v_doc IN
    SELECT DISTINCT ON (br.id)
      br.id AS resource_id,
      br.name AS doctor_name,
      coalesce(br.timezone, 'Asia/Kolkata') AS tz,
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

    -- Find earliest free slot across next 7 calendar days respecting express_lead_minutes & exceptions
    v_next_slot := NULL;
    FOR i IN 0..6 LOOP
      v_day := ((now() AT TIME ZONE v_tz)::date + i);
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
        'next_slot_label', v_next_label
      ));
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'ok', true,
    'organization_id', p_organization_id,
    'clinic_name', coalesce(nullif(trim(coalesce(v_profile.business_name, v_org.name, '')), ''), 'Clinic'),
    'express_lead_minutes', v_lead_minutes,
    'token_mode_enabled', v_token_mode,
    'has_online_gateway', v_has_gateway,
    'patient', CASE
      WHEN v_patient_rec.id IS NOT NULL THEN jsonb_build_object(
        'id', v_patient_rec.id,
        'full_name', v_patient_rec.full_name,
        'age', v_patient_rec.age
      )
      ELSE NULL
    END,
    'branches', v_branches,
    'departments', v_departments,
    'doctors', v_doctors
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.express_booking_snapshot(uuid, uuid, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.express_booking_snapshot(uuid, uuid, uuid, text) TO service_role;

-- 2. Atomic express slot booking with daily caps, lead time, collision fall-forward, Token Mode & CarePass/Google Maps payload
CREATE OR REPLACE FUNCTION public.book_express_slot(
  p_organization_id uuid,
  p_branch_id uuid DEFAULT NULL,
  p_resource_id uuid DEFAULT NULL,
  p_location_id uuid DEFAULT NULL,
  p_service_id uuid DEFAULT NULL,
  p_starts_at timestamptz DEFAULT NULL,
  p_customer_name text DEFAULT NULL,
  p_customer_phone text DEFAULT NULL,
  p_customer_age integer DEFAULT NULL,
  p_patient_relationship text DEFAULT 'self',
  p_payment_mode text DEFAULT 'pay_at_location',
  p_conversation_id uuid DEFAULT NULL,
  p_allow_fall_forward boolean DEFAULT true,
  p_source text DEFAULT 'whatsapp'
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_settings public.whatsapp_booking_settings%rowtype;
  v_org public.organizations%rowtype;
  v_profile public.onboarding_profiles%rowtype;
  v_gw public.payment_gateway_connections%rowtype;
  v_branch public.business_locations%rowtype;
  v_chamber public.business_locations%rowtype;
  v_doc public.booking_resources%rowtype;
  v_assign_id uuid;
  v_dur integer := 30;
  v_buf integer := 0;
  v_fee_paise integer := 0;
  v_deposit_paise integer := 0;
  v_amount_paise integer := 0;
  v_allowed_modes text[];
  v_norm_phone text;
  v_tz text := 'Asia/Kolkata';
  v_lead_minutes integer := 30;
  v_held_count integer := 0;
  v_day_confirmed integer := 0;
  v_target_date date;
  v_candidates timestamptz[] := ARRAY[]::timestamptz[];
  v_cand timestamptz;
  v_rule record;
  v_cur timestamp;
  v_end_local timestamp;
  v_slot_ts timestamptz;
  v_booked_start timestamptz;
  v_booked_end timestamptz;
  v_fell_forward boolean := false;
  v_appt_status text;
  v_pay_status text;
  v_hold_expires timestamptz;
  v_new_id uuid;
  v_pay_id uuid;
  v_token text;
  v_ref text;
  v_care_res jsonb;
  v_care_token text;
  v_token_num integer := NULL;
  v_mode text := lower(trim(coalesce(p_payment_mode, 'pay_at_location')));
  v_clean_name text := trim(coalesce(p_customer_name, ''));
  v_rel text := lower(trim(coalesce(p_patient_relationship, 'self')));
  v_notes text;
  v_branch_addr text;
  v_maps_url text;
  v_safe_source text := CASE WHEN lower(trim(coalesce(p_source, 'whatsapp'))) IN ('whatsapp','web','voice') THEN lower(trim(p_source)) ELSE 'whatsapp' END;
  v_followup_days integer := 7;
  v_followup_discount_pct integer := 0;
  v_doc_followup_paise integer;
  v_is_followup boolean := false;
  v_effective_fee integer := 0;
  v_walkin_nth integer := 0;
  v_slot_idx integer := 0;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING errcode = '42501';
  END IF;

  IF length(v_clean_name) < 2 THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_NAME', 'message', 'Patient full name is required.');
  END IF;

  v_norm_phone := private.normalize_phone_identity(p_customer_phone);
  IF v_norm_phone IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_PHONE', 'message', 'Valid phone number is required.');
  END IF;

  IF v_rel NOT IN ('self', 'child', 'parent', 'spouse', 'relative', 'other') THEN
    v_rel := 'other';
  END IF;

  PERFORM private.expire_stale_payment_holds(p_resource_id);

  SELECT * INTO v_org FROM public.organizations WHERE id = p_organization_id;
  SELECT * INTO v_profile FROM public.onboarding_profiles WHERE organization_id = p_organization_id;
  SELECT * INTO v_settings FROM public.whatsapp_booking_settings WHERE organization_id = p_organization_id;
  v_lead_minutes := coalesce(v_settings.express_lead_minutes, 30);
  v_followup_days := coalesce(v_settings.followup_window_days, 7);
  v_followup_discount_pct := coalesce(v_settings.followup_fee_discount_pct, 0);
  v_walkin_nth := greatest(0, coalesce(v_settings.walkin_every_nth_slot, 0));

  SELECT * INTO v_doc FROM public.booking_resources WHERE id = p_resource_id AND organization_id = p_organization_id AND active = true;
  IF v_doc.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'DOCTOR_UNAVAILABLE', 'message', 'Selected doctor is not active.');
  END IF;
  v_tz := coalesce(v_doc.timezone, 'Asia/Kolkata');

  -- Daily caps: max 1 active HELD + max 2 CONFIRMED/PENDING per patient per day
  SELECT count(*) INTO v_held_count
  FROM public.appointments a
  WHERE a.organization_id = p_organization_id
    AND a.status = 'payment_pending'
    AND a.hold_expires_at > now()
    AND private.normalize_phone_identity(coalesce(a.booking_contact_phone, a.customer_phone)) = v_norm_phone;

  IF v_held_count >= 1 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error_code', 'ACTIVE_HOLD_EXISTS',
      'message', 'You already have a slot reserved awaiting payment. Complete that payment or wait 15 minutes for it to expire before holding another slot.'
    );
  END IF;

  v_target_date := (coalesce(p_starts_at, now() + make_interval(mins => v_lead_minutes)) AT TIME ZONE v_tz)::date;
  SELECT count(*) INTO v_day_confirmed
  FROM public.appointments a
  WHERE a.organization_id = p_organization_id
    AND a.status IN ('confirmed', 'pending')
    AND (a.starts_at AT TIME ZONE v_tz)::date = v_target_date
    AND private.normalize_phone_identity(coalesce(a.booking_contact_phone, a.customer_phone)) = v_norm_phone;

  IF v_day_confirmed >= 2 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error_code', 'DAILY_BOOKING_CAP',
      'message', 'Daily limit of 2 confirmed bookings per phone number has been reached for this date. Use My Bookings to manage existing visits.'
    );
  END IF;

  SELECT a.id INTO v_assign_id
  FROM public.provider_location_assignments a
  WHERE a.organization_id = p_organization_id
    AND a.resource_id = p_resource_id
    AND a.location_id = p_location_id
    AND a.active = true
  ORDER BY a.created_at ASC
  LIMIT 1;

  IF v_assign_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_ASSIGNMENT', 'message', 'Selected doctor location assignment is inactive.');
  END IF;

  SELECT
    coalesce(x.duration_minutes, s.duration_minutes, 30),
    coalesce(x.buffer_minutes, s.buffer_minutes, 0),
    coalesce(x.price_paise, s.price_paise, 0),
    coalesce(x.deposit_paise, 0),
    coalesce(x.allowed_payment_modes, ARRAY[coalesce(x.payment_mode, 'pay_at_location')]::text[])
  INTO v_dur, v_buf, v_fee_paise, v_deposit_paise, v_allowed_modes
  FROM public.provider_location_services x
  JOIN public.organization_services s ON s.id = x.service_id
  WHERE x.assignment_id = v_assign_id
    AND x.service_id = p_service_id
    AND x.active = true
    AND s.active = true
    AND s.booking_enabled = true
  LIMIT 1;

  IF v_dur IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'INVALID_SERVICE', 'message', 'Consultation service is not enabled for this doctor.');
  END IF;

  -- Apply returning-patient follow-up fee discount identically to preview
  IF v_followup_days > 0 THEN
    SELECT pp.follow_up_fee_paise INTO v_doc_followup_paise
    FROM public.provider_profiles pp
    WHERE pp.resource_id = p_resource_id;

    SELECT EXISTS (
      SELECT 1 FROM public.appointments a
      WHERE a.organization_id = p_organization_id
        AND a.resource_id = p_resource_id
        AND a.status IN ('confirmed', 'completed')
        AND a.starts_at >= now() - make_interval(days => v_followup_days)
        AND a.starts_at <= now()
        AND private.normalize_phone_identity(coalesce(a.customer_phone, a.booking_contact_phone)) = v_norm_phone
    ) INTO v_is_followup;
  END IF;

  IF v_is_followup AND v_doc_followup_paise IS NOT NULL THEN
    v_effective_fee := v_doc_followup_paise;
  ELSIF v_is_followup AND v_followup_discount_pct > 0 THEN
    v_effective_fee := greatest(0, round(v_fee_paise * (100 - v_followup_discount_pct)::numeric / 100.0)::integer);
  ELSE
    v_effective_fee := v_fee_paise;
  END IF;

  -- Check online payment eligibility if requested
  IF v_mode IN ('full_online', 'deposit_online') THEN
    SELECT * INTO v_gw FROM public.payment_gateway_connections
    WHERE organization_id = p_organization_id
      AND provider IN ('razorpay', 'cashfree', 'upi_direct')
      AND status IN ('live', 'test', 'connected')
    ORDER BY CASE status WHEN 'live' THEN 0 WHEN 'test' THEN 1 ELSE 2 END, updated_at DESC
    LIMIT 1;

    IF v_gw.id IS NULL OR EXISTS (
      SELECT 1 FROM public.doctor_clinic_links dcl
      WHERE dcl.organization_id = p_organization_id
        AND dcl.resource_id = p_resource_id
        AND dcl.status = 'active'
        AND dcl.payment_mode = 'pay_at_clinic'
    ) THEN
      v_mode := 'pay_at_location';
    ELSE
      v_amount_paise := CASE WHEN v_mode = 'deposit_online' AND v_deposit_paise > 0 THEN v_deposit_paise ELSE v_effective_fee END;
      IF v_amount_paise <= 0 THEN
        v_mode := 'pay_at_location';
      END IF;
    END IF;
  END IF;

  -- Candidate slot list: requested starts_at first, plus up to 3 fall-forward slots if collision occurs
  IF p_starts_at IS NOT NULL AND p_starts_at >= now() + make_interval(mins => v_lead_minutes) THEN
    v_candidates := array_append(v_candidates, p_starts_at);
  END IF;

  IF p_allow_fall_forward OR array_length(v_candidates, 1) IS NULL THEN
    FOR i IN 0..3 LOOP
      FOR v_rule IN
        SELECT * FROM public.availability_rules r
        WHERE r.organization_id = p_organization_id
          AND r.resource_id = p_resource_id
          AND r.active = true
          AND r.weekday = extract(dow FROM (v_target_date + i))::integer
          AND (r.location_id = p_location_id OR r.location_id IS NULL)
          AND (r.effective_from IS NULL OR (v_target_date + i) >= r.effective_from)
          AND (r.effective_to IS NULL OR (v_target_date + i) <= r.effective_to)
        ORDER BY CASE WHEN r.location_id = p_location_id THEN 0 ELSE 1 END, r.start_time ASC
      LOOP
        v_cur := (v_target_date + i) + v_rule.start_time;
        v_end_local := (v_target_date + i) + v_rule.end_time;
        v_slot_idx := 0;
        WHILE v_cur + make_interval(mins => v_dur + v_buf) <= v_end_local LOOP
          v_slot_idx := v_slot_idx + 1;
          v_slot_ts := v_cur AT TIME ZONE v_tz;
          IF (v_walkin_nth = 0 OR mod(v_slot_idx, v_walkin_nth) <> 0)
             AND v_slot_ts >= greatest(coalesce(p_starts_at, now()), now() + make_interval(mins => v_lead_minutes))
             AND NOT (v_slot_ts = ANY(v_candidates))
             AND NOT EXISTS (
               SELECT 1 FROM public.appointments a
               WHERE a.resource_id = p_resource_id
                 AND (a.status IN ('pending', 'confirmed') OR (a.status = 'payment_pending' AND a.hold_expires_at > now()))
                 AND tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(v_slot_ts, v_slot_ts + make_interval(mins => v_dur + v_buf), '[)')
             )
             AND NOT EXISTS (
               SELECT 1 FROM public.schedule_exceptions e
               WHERE e.organization_id = p_organization_id
                 AND e.status = 'active'
                 AND (e.resource_id IS NULL OR e.resource_id = p_resource_id)
                 AND (e.location_id IS NULL OR e.location_id = p_location_id)
                 AND tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(v_slot_ts, v_slot_ts + make_interval(mins => v_dur + v_buf), '[)')
             )
          THEN
            v_candidates := array_append(v_candidates, v_slot_ts);
            EXIT WHEN array_length(v_candidates, 1) >= 4;
          END IF;
          v_cur := v_cur + make_interval(mins => greatest(5, coalesce(v_rule.slot_interval_minutes, 15)));
        END LOOP;
        EXIT WHEN array_length(v_candidates, 1) >= 4;
      END LOOP;
      EXIT WHEN array_length(v_candidates, 1) >= 4;
    END LOOP;
  END IF;

  IF array_length(v_candidates, 1) IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'NO_SLOTS', 'message', 'No available slots remain with this doctor today.');
  END IF;

  v_appt_status := CASE WHEN v_mode IN ('full_online', 'deposit_online') THEN 'payment_pending' ELSE 'confirmed' END;
  v_pay_status := CASE WHEN v_mode IN ('full_online', 'deposit_online') THEN 'pending' ELSE 'not_required' END;
  v_hold_expires := CASE WHEN v_mode IN ('full_online', 'deposit_online') THEN now() + interval '15 minutes' ELSE NULL END;

  v_notes := CASE WHEN v_mode IN ('full_online', 'deposit_online')
    THEN 'WhatsApp Express Flow (Online Payment Hold)'
    ELSE 'WhatsApp Express Flow (Pay at Clinic)'
  END;

  -- Try each candidate atomically (catching millisecond collision -> fall forward)
  FOREACH v_cand IN ARRAY v_candidates LOOP
    BEGIN
      PERFORM pg_advisory_xact_lock(hashtext(p_resource_id::text || ':' || to_char(v_cand, 'YYYYMMDDHH24MI')));
      v_booked_start := v_cand;
      v_booked_end := v_cand + make_interval(mins => v_dur + v_buf);

      IF coalesce(v_settings.token_mode_enabled, false) THEN
        SELECT coalesce(count(*), 0)::integer + 1 INTO v_token_num
        FROM public.appointments
        WHERE organization_id = p_organization_id
          AND resource_id = p_resource_id
          AND (starts_at AT TIME ZONE v_tz)::date = (v_booked_start AT TIME ZONE v_tz)::date
          AND (status IN ('pending', 'confirmed') OR (status = 'payment_pending' AND hold_expires_at > now()));
      END IF;

      INSERT INTO public.appointments (
        organization_id, resource_id, location_id, service_id,
        customer_name, customer_phone, starts_at, ends_at,
        status, source, notes, hold_expires_at, payment_status,
        booking_contact_name, booking_contact_phone, patient_relationship,
        booking_phone_verified_at, patient_age, care_communications_consent,
        metadata
      ) VALUES (
        p_organization_id, p_resource_id, p_location_id, p_service_id,
        v_clean_name, v_norm_phone, v_booked_start, v_booked_end,
        v_appt_status, v_safe_source, v_notes, v_hold_expires, v_pay_status,
        v_clean_name, v_norm_phone, v_rel,
        now(), p_customer_age, true,
        jsonb_strip_nulls(jsonb_build_object(
          'express_flow', true,
          'branch_id', p_branch_id,
          'payment_mode', v_mode,
          'token_number', v_token_num
        ))
      )
      RETURNING id INTO v_new_id;

      v_fell_forward := (p_starts_at IS NOT NULL AND v_booked_start > p_starts_at);
      EXIT;
    EXCEPTION WHEN exclusion_violation THEN
      v_new_id := NULL;
      CONTINUE;
    END;
  END LOOP;

  IF v_new_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error_code', 'SLOT_COLLISION', 'message', 'Those express slots were just taken. Please pick another time.');
  END IF;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  v_ref := 'OMNI-' || upper(substr(replace(v_new_id::text, '-', ''), 1, 8));
  INSERT INTO private.customer_booking_access (appointment_id, booking_reference, token_hash)
  VALUES (v_new_id, v_ref, extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'));

  IF v_mode IN ('full_online', 'deposit_online') THEN
    INSERT INTO public.booking_payments (
      organization_id, appointment_id, provider, settlement_mode, settled_to_account,
      payment_mode, amount_paise, status, expires_at
    ) VALUES (
      p_organization_id, v_new_id, v_gw.provider, v_gw.settlement_mode,
      coalesce(v_gw.split_account_id, v_gw.upi_vpa, 'clinic_direct'),
      v_mode, v_amount_paise, 'created', v_hold_expires
    ) RETURNING id INTO v_pay_id;

    INSERT INTO public.appointment_events (organization_id, appointment_id, event_type, actor_type, details)
    VALUES (p_organization_id, v_new_id, 'payment_hold_created', 'customer',
      jsonb_build_object('source', v_safe_source, 'amount_paise', v_amount_paise, 'payment_mode', v_mode, 'expires_at', v_hold_expires));
  ELSE
    INSERT INTO public.appointment_events (organization_id, appointment_id, event_type, actor_type, details)
    VALUES (p_organization_id, v_new_id, 'created', 'customer',
      jsonb_build_object('source', v_safe_source, 'payment_mode', 'pay_at_location', 'express_flow', true));
    PERFORM private.queue_appointment_reminders(v_new_id);
  END IF;

  v_care_res := public.create_patient_portal_session(p_organization_id, v_norm_phone, p_conversation_id, 'all');
  v_care_token := v_care_res->>'token';

  -- Resolve Campus/Branch address & Google Maps URL
  SELECT * INTO v_chamber FROM public.business_locations WHERE id = p_location_id;
  IF p_branch_id IS NOT NULL THEN
    SELECT * INTO v_branch FROM public.business_locations WHERE id = p_branch_id AND organization_id = p_organization_id;
  END IF;
  IF v_branch.id IS NULL THEN
    IF v_chamber.id IS NOT NULL AND coalesce(v_chamber.location_type, '') <> 'chamber' THEN
      v_branch := v_chamber;
    ELSE
      SELECT * INTO v_branch FROM public.business_locations
      WHERE organization_id = p_organization_id AND active = true AND coalesce(location_type, 'clinic') <> 'chamber'
      ORDER BY CASE WHEN nullif(trim(coalesce(google_maps_url, google_review_url, '')), '') IS NOT NULL THEN 0 ELSE 1 END, created_at ASC
      LIMIT 1;
    END IF;
  END IF;

  v_branch_addr := concat_ws(', ',
    nullif(trim(coalesce(v_branch.address->>'line1', '')), ''),
    nullif(trim(coalesce(v_branch.address->>'city', '')), ''),
    nullif(trim(coalesce(v_branch.address->>'state', '')), ''),
    nullif(trim(coalesce(v_branch.address->>'postal_code', '')), '')
  );
  v_maps_url := coalesce(
    nullif(trim(coalesce(v_branch.google_maps_url, '')), ''),
    nullif(trim(coalesce(v_branch.google_review_url, '')), '')
  );

  RETURN jsonb_build_object(
    'ok', true,
    'organization_id', p_organization_id,
    'clinic_name', coalesce(nullif(trim(coalesce(v_profile.business_name, v_org.name, '')), ''), 'Clinic'),
    'appointment_id', v_new_id,
    'payment_id', v_pay_id,
    'booking_reference', v_ref,
    'manage_token', v_token,
    'care_pass_token', v_care_token,
    'status', v_appt_status,
    'payment_mode', v_mode,
    'amount_paise', CASE WHEN v_mode IN ('full_online', 'deposit_online') THEN v_amount_paise ELSE v_effective_fee END,
    'fee_paise', v_effective_fee,
    'is_followup', v_is_followup,
    'starts_at', v_booked_start,
    'ends_at', v_booked_end,
    'hold_expires_at', v_hold_expires,
    'fell_forward', v_fell_forward,
    'token_number', v_token_num,
    'doctor_name', v_doc.doctor_name,
    'chamber_name', v_chamber.name,
    'branch_name', coalesce(v_branch.name, v_chamber.name),
    'branch_address', nullif(v_branch_addr, ''),
    'google_maps_url', v_maps_url,
    'timezone', v_tz
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.book_express_slot(uuid, uuid, uuid, uuid, uuid, timestamptz, text, text, integer, text, text, uuid, boolean, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_express_slot(uuid, uuid, uuid, uuid, uuid, timestamptz, text, text, integer, text, text, uuid, boolean, text) TO service_role;

-- 3. Upgrade confirm_public_payment_by_webhook: late-webhook same-doctor fall-forward or refund signal + CarePass/Maps metadata
CREATE OR REPLACE FUNCTION public.confirm_public_payment_by_webhook(
  p_provider_order_id text,
  p_provider_payment_id text,
  p_provider text DEFAULT 'cashfree'
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_pay public.booking_payments%rowtype;
  v_appt public.appointments%rowtype;
  v_doc public.booking_resources%rowtype;
  v_branch public.business_locations%rowtype;
  v_ref text;
  v_manage_token text;
  v_care_res jsonb;
  v_care_token text;
  v_reassigned boolean := false;
  v_old_start timestamptz;
  v_tz text := 'Asia/Kolkata';
  v_dur integer := 30;
  v_buf integer := 0;
  v_slot_ts timestamptz;
  v_new_start timestamptz := NULL;
  v_new_end timestamptz := NULL;
  v_rule record;
  v_cur timestamp;
  v_end_local timestamp;
  v_day date;
  v_branch_addr text;
  v_maps_url text;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING errcode = '42501';
  END IF;

  SELECT * INTO v_pay
  FROM public.booking_payments
  WHERE provider_order_id = trim(coalesce(p_provider_order_id, ''))
  FOR UPDATE;

  IF v_pay.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF v_pay.status = 'paid' THEN
    RETURN jsonb_build_object(
      'found', true,
      'already_paid', true,
      'appointment_id', v_pay.appointment_id,
      'organization_id', v_pay.organization_id
    );
  END IF;

  SELECT * INTO v_appt
  FROM public.appointments
  WHERE id = v_pay.appointment_id
  FOR UPDATE;

  IF v_appt.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  v_old_start := v_appt.starts_at;
  SELECT * INTO v_doc FROM public.booking_resources WHERE id = v_appt.resource_id;
  v_tz := coalesce(v_doc.timezone, 'Asia/Kolkata');

  IF v_appt.status = 'cancelled' THEN
    IF EXISTS (
      SELECT 1 FROM public.appointments dup
      WHERE dup.resource_id = v_appt.resource_id
        AND dup.id <> v_appt.id
        AND (dup.status IN ('confirmed', 'pending') OR (dup.status = 'payment_pending' AND dup.hold_expires_at > now()))
        AND tstzrange(dup.starts_at, dup.ends_at, '[)') && tstzrange(v_appt.starts_at, v_appt.ends_at, '[)')
    ) THEN
      -- Original expired hold was rebooked: try finding next free slot for the SAME doctor in next 2 days
      SELECT greatest(10, coalesce(pls.duration_minutes, os.duration_minutes, 30)),
             greatest(0, coalesce(pls.buffer_minutes, os.buffer_minutes, 0))
      INTO v_dur, v_buf
      FROM public.provider_location_assignments pla
      JOIN public.provider_location_services pls ON pls.assignment_id = pla.id AND pls.service_id = v_appt.service_id AND pls.active = true
      JOIN public.organization_services os ON os.id = pls.service_id
      WHERE pla.organization_id = v_appt.organization_id
        AND pla.resource_id = v_appt.resource_id
        AND pla.location_id = v_appt.location_id
        AND pla.active = true
      LIMIT 1;

      FOR i IN 0..2 LOOP
        v_day := ((greatest(v_appt.starts_at, now()) AT TIME ZONE v_tz)::date + i);
        FOR v_rule IN
          SELECT * FROM public.availability_rules r
          WHERE r.organization_id = v_appt.organization_id
            AND r.resource_id = v_appt.resource_id
            AND r.active = true
            AND r.weekday = extract(dow FROM v_day)::integer
            AND (r.location_id = v_appt.location_id OR r.location_id IS NULL)
          ORDER BY CASE WHEN r.location_id = v_appt.location_id THEN 0 ELSE 1 END, r.start_time ASC
        LOOP
          v_cur := v_day + v_rule.start_time;
          v_end_local := v_day + v_rule.end_time;
          WHILE v_cur + make_interval(mins => v_dur + v_buf) <= v_end_local LOOP
            v_slot_ts := v_cur AT TIME ZONE v_tz;
            IF v_slot_ts >= greatest(v_appt.starts_at, now() + interval '15 minutes')
               AND NOT EXISTS (
                 SELECT 1 FROM public.appointments a
                 WHERE a.resource_id = v_appt.resource_id
                   AND a.id <> v_appt.id
                   AND (a.status IN ('pending', 'confirmed') OR (a.status = 'payment_pending' AND a.hold_expires_at > now()))
                   AND tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(v_slot_ts, v_slot_ts + make_interval(mins => v_dur + v_buf), '[)')
               )
               AND NOT EXISTS (
                 SELECT 1 FROM public.schedule_exceptions e
                 WHERE e.organization_id = v_appt.organization_id
                   AND e.status = 'active'
                   AND (e.resource_id IS NULL OR e.resource_id = v_appt.resource_id)
                   AND tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(v_slot_ts, v_slot_ts + make_interval(mins => v_dur + v_buf), '[)')
               )
            THEN
              v_new_start := v_slot_ts;
              v_new_end := v_slot_ts + make_interval(mins => v_dur + v_buf);
              EXIT;
            END IF;
            v_cur := v_cur + make_interval(mins => greatest(5, coalesce(v_rule.slot_interval_minutes, 15)));
          END LOOP;
          EXIT WHEN v_new_start IS NOT NULL;
        END LOOP;
        EXIT WHEN v_new_start IS NOT NULL;
      END LOOP;

      IF v_new_start IS NULL THEN
        UPDATE public.booking_payments
        SET status = 'paid',
            provider_payment_id = trim(p_provider_payment_id),
            paid_at = now(),
            metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('late_slot_conflict', true),
            updated_at = now()
        WHERE id = v_pay.id;

        SELECT booking_reference INTO v_ref
        FROM private.customer_booking_access WHERE appointment_id = v_appt.id LIMIT 1;

        RETURN jsonb_build_object(
          'found', true,
          'slot_conflict', true,
          'refund_required', true,
          'appointment_id', v_appt.id,
          'organization_id', v_pay.organization_id,
          'provider', v_pay.provider,
          'provider_order_id', v_pay.provider_order_id,
          'provider_payment_id', trim(p_provider_payment_id),
          'amount_paise', v_pay.amount_paise,
          'booking_reference', v_ref,
          'customer_phone', coalesce(v_appt.booking_contact_phone, v_appt.customer_phone),
          'customer_name', v_appt.customer_name,
          'doctor_name', v_doc.name
        );
      END IF;

      v_reassigned := true;
    END IF;
  END IF;

  UPDATE public.booking_payments
  SET status = 'paid',
      provider_payment_id = trim(p_provider_payment_id),
      paid_at = now(),
      updated_at = now()
  WHERE id = v_pay.id;

  UPDATE public.appointments
  SET status = 'confirmed',
      payment_status = CASE WHEN v_pay.payment_mode = 'deposit_online' THEN 'deposit_paid' ELSE 'paid' END,
      starts_at = coalesce(v_new_start, starts_at),
      ends_at = coalesce(v_new_end, ends_at),
      hold_expires_at = NULL,
      metadata = coalesce(metadata, '{}'::jsonb) || CASE
        WHEN v_reassigned THEN jsonb_build_object('late_payment_reassigned', true, 'previous_starts_at', v_old_start)
        ELSE '{}'::jsonb
      END,
      updated_at = now()
  WHERE id = v_appt.id
  RETURNING * INTO v_appt;

  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
  VALUES (
    v_pay.organization_id, v_appt.id, 'payment_confirmed', 'system',
    jsonb_build_object('provider', p_provider, 'provider_payment_id', p_provider_payment_id, 'via', 'webhook', 'reassigned', v_reassigned)
  );

  PERFORM private.queue_appointment_reminders(v_appt.id);

  SELECT booking_reference INTO v_ref
  FROM private.customer_booking_access
  WHERE appointment_id = v_appt.id LIMIT 1;

  v_care_res := public.create_patient_portal_session(
    v_pay.organization_id,
    coalesce(v_appt.booking_contact_phone, v_appt.customer_phone),
    NULL,
    'all'
  );
  v_care_token := v_care_res->>'token';

  -- Resolve campus/branch Maps link & address
  IF (v_appt.metadata->>'branch_id') IS NOT NULL THEN
    SELECT * INTO v_branch FROM public.business_locations
    WHERE id = (v_appt.metadata->>'branch_id')::uuid AND organization_id = v_pay.organization_id;
  END IF;
  IF v_branch.id IS NULL THEN
    SELECT * INTO v_branch FROM public.business_locations
    WHERE id = v_appt.location_id AND coalesce(location_type, '') <> 'chamber';
  END IF;
  IF v_branch.id IS NULL THEN
    SELECT * INTO v_branch FROM public.business_locations
    WHERE organization_id = v_pay.organization_id AND active = true AND coalesce(location_type, 'clinic') <> 'chamber'
    ORDER BY CASE WHEN nullif(trim(coalesce(google_maps_url, google_review_url, '')), '') IS NOT NULL THEN 0 ELSE 1 END, created_at ASC
    LIMIT 1;
  END IF;

  v_branch_addr := concat_ws(', ',
    nullif(trim(coalesce(v_branch.address->>'line1', '')), ''),
    nullif(trim(coalesce(v_branch.address->>'city', '')), ''),
    nullif(trim(coalesce(v_branch.address->>'state', '')), ''),
    nullif(trim(coalesce(v_branch.address->>'postal_code', '')), '')
  );
  v_maps_url := coalesce(
    nullif(trim(coalesce(v_branch.google_maps_url, '')), ''),
    nullif(trim(coalesce(v_branch.google_review_url, '')), '')
  );

  RETURN jsonb_build_object(
    'found', true,
    'already_paid', false,
    'reassigned', v_reassigned,
    'appointment_id', v_appt.id,
    'organization_id', v_pay.organization_id,
    'booking_reference', v_ref,
    'amount_paise', v_pay.amount_paise,
    'payment_mode', v_pay.payment_mode,
    'customer_phone', coalesce(v_appt.booking_contact_phone, v_appt.customer_phone),
    'customer_name', v_appt.customer_name,
    'doctor_name', v_doc.name,
    'starts_at', v_appt.starts_at,
    'timezone', v_tz,
    'branch_name', v_branch.name,
    'branch_address', nullif(v_branch_addr, ''),
    'google_maps_url', v_maps_url,
    'care_pass_token', v_care_token
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.confirm_public_payment_by_webhook(text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_public_payment_by_webhook(text, text, text) TO service_role;

-- 4. Platform/Tenant RSA key storage in private schema for Meta WhatsApp Flows encryption
CREATE TABLE IF NOT EXISTS private.whatsapp_flow_encryption_keys (
  id text PRIMARY KEY DEFAULT 'platform_default',
  public_key_pem text NOT NULL,
  private_key_pem text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE private.whatsapp_flow_encryption_keys FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_or_set_whatsapp_flow_keys(
  p_public_key_pem text DEFAULT NULL,
  p_private_key_pem text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  v_row private.whatsapp_flow_encryption_keys%rowtype;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING errcode = '42501';
  END IF;

  SELECT * INTO v_row FROM private.whatsapp_flow_encryption_keys WHERE id = 'platform_default';
  IF v_row.id IS NOT NULL THEN
    RETURN jsonb_build_object('public_key_pem', v_row.public_key_pem, 'private_key_pem', v_row.private_key_pem);
  END IF;

  IF nullif(trim(coalesce(p_public_key_pem, '')), '') IS NOT NULL
     AND nullif(trim(coalesce(p_private_key_pem, '')), '') IS NOT NULL THEN
    INSERT INTO private.whatsapp_flow_encryption_keys (id, public_key_pem, private_key_pem, updated_at)
    VALUES ('platform_default', trim(p_public_key_pem), trim(p_private_key_pem), now())
    ON CONFLICT (id) DO NOTHING;
    SELECT * INTO v_row FROM private.whatsapp_flow_encryption_keys WHERE id = 'platform_default';
    RETURN jsonb_build_object('public_key_pem', v_row.public_key_pem, 'private_key_pem', v_row.private_key_pem);
  END IF;

  RETURN NULL;
END;
$fn$;

REVOKE ALL ON FUNCTION public.get_or_set_whatsapp_flow_keys(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_or_set_whatsapp_flow_keys(text, text) TO service_role;
