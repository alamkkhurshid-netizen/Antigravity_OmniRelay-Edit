-- Ticket #18a: Daily 2-booking cap & schedule_exceptions on create_public_appointment
-- and fall-forward date cap re-check inside book_express_slot (A-#3).
-- Expand-only migration preserving both RPC signatures verbatim.

CREATE OR REPLACE FUNCTION public.create_public_appointment(
  p_slug text,
  p_resource_id uuid,
  p_location_id uuid,
  p_service_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_starts_at timestamp with time zone,
  p_notes text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  org_id uuid;
  duration_mins int;
  buffer_mins int;
  tz text;
  local_start timestamp;
  new_ends_at timestamptz;
  v_assignment_id uuid;
  valid_rule boolean;
  new_id uuid;
  token text;
  reference text;
  v_payment_mode text;
  v_norm_phone text;
  v_day_confirmed int := 0;
BEGIN
  PERFORM private.expire_stale_payment_holds(p_resource_id);
  SELECT organization_id INTO org_id FROM public.booking_pages WHERE slug = lower(trim(p_slug)) AND active;
  IF org_id IS NULL THEN RAISE EXCEPTION 'Booking page not found'; END IF;
  IF length(trim(p_customer_name)) < 2 THEN RAISE EXCEPTION 'Customer name is required'; END IF;
  IF nullif(trim(coalesce(p_customer_phone, '')), '') IS NULL AND nullif(trim(coalesce(p_customer_email, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Mobile number or email is required';
  END IF;
  IF p_starts_at IS NULL OR p_starts_at <= now() THEN RAISE EXCEPTION 'Appointment must be in the future'; END IF;

  SELECT a.id INTO v_assignment_id
  FROM public.provider_location_assignments a
  WHERE a.organization_id = org_id AND a.resource_id = p_resource_id AND a.location_id = p_location_id AND a.active
    AND (p_starts_at AT TIME ZONE 'Asia/Kolkata')::date >= a.effective_from
    AND (a.effective_to IS NULL OR (p_starts_at AT TIME ZONE 'Asia/Kolkata')::date <= a.effective_to);

  SELECT coalesce(x.duration_minutes, s.duration_minutes), coalesce(x.buffer_minutes, s.buffer_minutes), x.payment_mode
  INTO duration_mins, buffer_mins, v_payment_mode
  FROM public.provider_location_services x
  JOIN public.organization_services s ON s.id = x.service_id
  WHERE x.assignment_id = v_assignment_id AND x.service_id = p_service_id AND x.active AND s.active AND s.booking_enabled;

  SELECT timezone INTO tz FROM public.booking_resources WHERE id = p_resource_id AND organization_id = org_id AND active;
  IF duration_mins IS NULL OR buffer_mins IS NULL OR tz IS NULL THEN RAISE EXCEPTION 'Invalid booking selection'; END IF;
  IF v_payment_mode <> 'pay_at_location' THEN RAISE EXCEPTION 'Online payment is required for this appointment'; END IF;

  local_start := p_starts_at AT TIME ZONE tz;
  new_ends_at := p_starts_at + make_interval(mins => duration_mins + buffer_mins);

  -- Ticket #18a: enforce 2-booking/day cap per normalized phone number
  v_norm_phone := private.normalize_phone_identity(nullif(trim(coalesce(p_customer_phone, '')), ''));
  IF v_norm_phone IS NOT NULL AND v_norm_phone <> '' THEN
    SELECT count(*) INTO v_day_confirmed
    FROM public.appointments a
    WHERE a.organization_id = org_id
      AND a.status IN ('confirmed', 'pending', 'arrived', 'in_consultation')
      AND (a.starts_at AT TIME ZONE tz)::date = local_start::date
      AND private.normalize_phone_identity(coalesce(a.booking_contact_phone, a.customer_phone)) = v_norm_phone;
    IF v_day_confirmed >= 2 THEN
      RAISE EXCEPTION 'Daily limit of 2 confirmed bookings per phone number has been reached for this date.';
    END IF;
  END IF;

  SELECT exists(
    SELECT 1 FROM public.availability_rules r
    WHERE r.organization_id = org_id AND r.resource_id = p_resource_id AND r.active
      AND r.weekday = extract(dow FROM local_start)::int
      AND (r.effective_from IS NULL OR local_start::date >= r.effective_from)
      AND (r.effective_to IS NULL OR local_start::date <= r.effective_to)
      AND (r.location_id = p_location_id OR (r.location_id IS NULL AND NOT exists(
        SELECT 1 FROM public.availability_rules exact
        WHERE exact.organization_id = org_id AND exact.resource_id = p_resource_id AND exact.location_id = p_location_id
          AND exact.active AND exact.weekday = extract(dow FROM local_start)::int
          AND (exact.effective_from IS NULL OR local_start::date >= exact.effective_from)
          AND (exact.effective_to IS NULL OR local_start::date <= exact.effective_to)
      )))
      AND coalesce(r.slot_interval_minutes, 0) > 0
      AND local_start::time >= r.start_time
      AND local_start::time + make_interval(mins => duration_mins + buffer_mins) <= r.end_time
      AND mod((extract(epoch FROM (local_start::time - r.start_time)) / 60)::int, r.slot_interval_minutes) = 0
  ) INTO valid_rule;
  IF NOT valid_rule THEN RAISE EXCEPTION 'Selected time is not available'; END IF;

  -- Ticket #18a: check active doctor holidays/leave/emergency blocks
  IF exists(
    SELECT 1 FROM public.schedule_exceptions e
    WHERE e.organization_id = org_id
      AND e.status = 'active'
      AND (e.resource_id IS NULL OR e.resource_id = p_resource_id)
      AND (e.location_id IS NULL OR e.location_id = p_location_id)
      AND tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(p_starts_at, new_ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Selected time is not available due to doctor leave or holiday';
  END IF;

  INSERT INTO public.appointments(
    organization_id, resource_id, location_id, service_id,
    customer_name, customer_phone, customer_email,
    starts_at, ends_at, status, source, notes
  ) VALUES (
    org_id, p_resource_id, p_location_id, p_service_id,
    trim(p_customer_name), nullif(trim(coalesce(p_customer_phone, '')), ''), nullif(trim(coalesce(p_customer_email, '')), ''),
    p_starts_at, new_ends_at, 'confirmed', 'web', nullif(trim(coalesce(p_notes, '')), '')
  ) RETURNING id INTO new_id;

  token := encode(extensions.gen_random_bytes(24), 'hex');
  reference := 'OMNI-' || upper(substr(replace(new_id::text, '-', ''), 1, 8));
  INSERT INTO private.customer_booking_access(appointment_id, booking_reference, token_hash)
  VALUES (new_id, reference, extensions.digest(convert_to(token, 'UTF8'), 'sha256'));
  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
  VALUES (org_id, new_id, 'created', 'customer', jsonb_build_object('source', 'web'));
  PERFORM private.queue_appointment_reminders(new_id);

  RETURN jsonb_build_object(
    'appointment_id', new_id,
    'booking_reference', reference,
    'manage_token', token,
    'starts_at', p_starts_at,
    'ends_at', new_ends_at
  );
EXCEPTION WHEN exclusion_violation THEN
  RAISE EXCEPTION 'That time was just booked. Please choose another slot';
END;
$function$;

﻿CREATE OR REPLACE FUNCTION public.book_express_slot(p_organization_id uuid, p_branch_id uuid DEFAULT NULL::uuid, p_resource_id uuid DEFAULT NULL::uuid, p_location_id uuid DEFAULT NULL::uuid, p_service_id uuid DEFAULT NULL::uuid, p_starts_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_customer_name text DEFAULT NULL::text, p_customer_phone text DEFAULT NULL::text, p_customer_age integer DEFAULT NULL::integer, p_patient_relationship text DEFAULT 'self'::text, p_payment_mode text DEFAULT 'pay_at_location'::text, p_conversation_id uuid DEFAULT NULL::uuid, p_allow_fall_forward boolean DEFAULT true, p_source text DEFAULT 'whatsapp'::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_care_short_code text;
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

  FOREACH v_cand IN ARRAY v_candidates LOOP
    BEGIN
      PERFORM pg_advisory_xact_lock(hashtext(p_resource_id::text || ':' || to_char(v_cand, 'YYYYMMDDHH24MI')));
      -- Ticket #18a: re-check daily 2-booking cap on candidate's actual local date (covers fall-forward dates)
      IF (v_cand AT TIME ZONE v_tz)::date <> v_target_date THEN
        DECLARE
          v_cand_day_cnt integer := 0;
        BEGIN
          SELECT count(*) INTO v_cand_day_cnt
          FROM public.appointments a
          WHERE a.organization_id = p_organization_id
            AND a.status IN ('confirmed', 'pending', 'arrived', 'in_consultation')
            AND (a.starts_at AT TIME ZONE v_tz)::date = (v_cand AT TIME ZONE v_tz)::date
            AND private.normalize_phone_identity(coalesce(a.booking_contact_phone, a.customer_phone)) = v_norm_phone;
          IF v_cand_day_cnt >= 2 THEN
            CONTINUE;
          END IF;
        END;
      END IF;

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

  v_care_res := public.create_patient_portal_session(p_organization_id, v_norm_phone, p_conversation_id, 'bookings');
  v_care_token := v_care_res->>'token';
  v_care_short_code := v_care_res->>'short_code';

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
    'care_pass_short_code', v_care_short_code,
    'branch_id', coalesce(v_branch.id, v_chamber.id),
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
    'doctor_name', v_doc.name,
    'chamber_name', v_chamber.name,
    'branch_name', coalesce(v_branch.name, v_chamber.name),
    'branch_address', nullif(v_branch_addr, ''),
    'google_maps_url', v_maps_url,
    'timezone', v_tz
  );
END;
$function$;
