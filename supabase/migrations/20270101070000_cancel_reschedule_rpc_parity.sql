-- Ticket #14a: Cancel & Reschedule RPC Parity (C-#2, C-#3, C-#8, C-NEW-3, C-NEW-4)
-- Expand-only migration: preserves all existing RPC signatures and adds two
-- service_role-only atomic Care Pass RPCs.
-- Every reschedule path now locks FOR UPDATE, requires starts_at > now(),
-- fails closed on inactive/NULL service or resource metadata, checks active
-- public.schedule_exceptions, preserves 'pending' status, resets
-- reschedule_status from 'awaiting_patient_choice' to 'rescheduled', and
-- cancels both 'scheduled' and 'processing' reminder_events.
-- Every cancel path locks FOR UPDATE, allows cancelling 'payment_pending',
-- sets omnirelay.cancel_actor, cancels 'processing' reminder_events, and
-- releases linked immunization_records and patient_followups.

CREATE OR REPLACE FUNCTION public.manage_whatsapp_appointment(
  p_organization_id uuid,
  p_conversation_id uuid,
  p_contact_address text,
  p_appointment_id uuid,
  p_action text,
  p_starts_at timestamp with time zone DEFAULT NULL::timestamp with time zone
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  a public.appointments%rowtype;
  contact_norm text := private.normalize_phone_identity(p_contact_address);
  contact_last10 text;
  duration_mins integer;
  buffer_mins integer;
  tz text;
  local_start timestamp;
  new_ends_at timestamptz;
  availability record;
  old_starts_at timestamptz;
  v_refund public.booking_refunds%rowtype;
BEGIN
  IF p_action NOT IN ('cancel', 'reschedule') THEN
    RAISE EXCEPTION 'Unsupported appointment action';
  END IF;

  IF contact_norm IS NULL THEN
    RAISE EXCEPTION 'WhatsApp identity could not be verified';
  END IF;
  contact_last10 := right(regexp_replace(contact_norm, '\D', '', 'g'), 10);

  IF NOT EXISTS (
    SELECT 1 FROM public.conversations c
    WHERE c.id = p_conversation_id
      AND c.organization_id = p_organization_id
      AND c.service::text = 'whatsapp'
      AND (
        private.normalize_phone_identity(c.contact_address) = contact_norm
        OR right(regexp_replace(coalesce(c.contact_address, ''), '\D', '', 'g'), 10) = contact_last10
      )
  ) THEN
    RAISE EXCEPTION 'WhatsApp identity could not be verified';
  END IF;

  SELECT * INTO a FROM public.appointments
  WHERE id = p_appointment_id
    AND organization_id = p_organization_id
    AND starts_at > now()
    AND status IN ('pending', 'payment_pending', 'confirmed', 'rescheduling_required')
    AND (
      private.normalize_phone_identity(coalesce(booking_contact_phone, customer_phone)) = contact_norm
      OR right(regexp_replace(coalesce(booking_contact_phone, ''), '\D', '', 'g'), 10) = contact_last10
      OR right(regexp_replace(coalesce(customer_phone, ''), '\D', '', 'g'), 10) = contact_last10
    )
  FOR UPDATE;

  IF a.id IS NULL THEN
    RAISE EXCEPTION 'Appointment cannot be managed from this WhatsApp identity';
  END IF;

  IF p_action = 'cancel' THEN
    PERFORM set_config('omnirelay.cancel_actor', 'patient', true);

    UPDATE public.appointments
    SET status = 'cancelled', updated_at = now()
    WHERE id = a.id;

    UPDATE public.reminder_events
    SET status = 'cancelled', updated_at = now()
    WHERE appointment_id = a.id AND status IN ('scheduled', 'processing');

    UPDATE public.immunization_records
    SET status = 'due', booking_appointment_id = NULL, updated_at = now()
    WHERE booking_appointment_id = a.id AND status = 'scheduled';

    UPDATE public.patient_followups
    SET status = 'pending', appointment_id = NULL, updated_at = now()
    WHERE appointment_id = a.id AND status = 'booked';

    INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
    VALUES (
      a.organization_id, a.id, 'cancelled', 'customer',
      jsonb_build_object('source', 'whatsapp', 'conversation_id', p_conversation_id)
    );

    SELECT * INTO v_refund FROM public.booking_refunds WHERE appointment_id = a.id LIMIT 1;

    RETURN jsonb_build_object(
      'ok', true,
      'action', 'cancelled',
      'appointment_id', a.id,
      'resource_id', a.resource_id,
      'location_id', a.location_id,
      'starts_at', a.starts_at,
      'refund_required', v_refund.id IS NOT NULL,
      'refund_id', v_refund.id,
      'refund_amount_paise', v_refund.amount_paise
    );
  END IF;

  IF a.status NOT IN ('pending', 'confirmed', 'rescheduling_required') THEN
    RAISE EXCEPTION 'This appointment cannot be rescheduled';
  END IF;

  IF p_starts_at IS NULL OR p_starts_at <= now() THEN
    RAISE EXCEPTION 'Choose a future appointment time';
  END IF;

  SELECT duration_minutes, buffer_minutes INTO duration_mins, buffer_mins
  FROM public.organization_services WHERE id = a.service_id AND active AND booking_enabled;
  SELECT timezone INTO tz FROM public.booking_resources WHERE id = a.resource_id AND active;

  IF duration_mins IS NULL OR buffer_mins IS NULL OR tz IS NULL THEN
    RAISE EXCEPTION 'Selected time is not available';
  END IF;

  local_start := p_starts_at AT TIME ZONE tz;
  new_ends_at := p_starts_at + make_interval(mins => duration_mins + buffer_mins);

  SELECT * INTO availability FROM public.availability_rules
  WHERE organization_id = a.organization_id
    AND resource_id = a.resource_id
    AND active
    AND weekday = extract(dow FROM local_start)::integer
    AND (location_id = a.location_id OR location_id IS NULL)
  ORDER BY location_id NULLS LAST
  LIMIT 1;

  IF availability.id IS NULL
     OR coalesce(availability.slot_interval_minutes, 0) <= 0
     OR local_start::time < availability.start_time
     OR local_start::time + make_interval(mins => duration_mins + buffer_mins) > availability.end_time
     OR mod(extract(epoch FROM (local_start::time - availability.start_time))::integer / 60, availability.slot_interval_minutes) <> 0
  THEN
    RAISE EXCEPTION 'Selected time is not available';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.schedule_exceptions e
    WHERE e.organization_id = a.organization_id
      AND e.status = 'active'
      AND (e.resource_id IS NULL OR e.resource_id = a.resource_id)
      AND (e.location_id IS NULL OR e.location_id = a.location_id)
      AND tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(p_starts_at, new_ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Selected time is not available due to doctor leave or holiday';
  END IF;

  old_starts_at := a.starts_at;
  UPDATE public.appointments
  SET starts_at = p_starts_at,
      ends_at = new_ends_at,
      status = CASE WHEN a.status = 'pending' THEN 'pending' ELSE 'confirmed' END,
      reschedule_status = CASE WHEN a.reschedule_status = 'awaiting_patient_choice' THEN 'rescheduled' ELSE a.reschedule_status END,
      updated_at = now()
  WHERE id = a.id;

  UPDATE public.reminder_events
  SET status = 'cancelled', updated_at = now()
  WHERE appointment_id = a.id AND status IN ('scheduled', 'processing');

  PERFORM private.queue_appointment_reminders(a.id);

  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
  VALUES (
    a.organization_id, a.id, 'rescheduled', 'customer',
    jsonb_build_object(
      'source', 'whatsapp',
      'conversation_id', p_conversation_id,
      'old_starts_at', old_starts_at,
      'new_starts_at', p_starts_at
    )
  );

  RETURN jsonb_build_object('ok', true, 'action', 'rescheduled', 'starts_at', p_starts_at);
EXCEPTION WHEN exclusion_violation THEN
  RAISE EXCEPTION 'That time was just booked. Please choose another slot';
END;
$function$;

CREATE OR REPLACE FUNCTION public.patient_portal_cancel(p_token text, p_appointment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  v_org uuid;
BEGIN
  SELECT * INTO v_session FROM private.patient_portal_sessions s
  WHERE s.access_token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL AND s.consumed_at IS NOT NULL AND s.expires_at > now() AND s.scope IN ('bookings', 'all');

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'This secure session is invalid or has expired';
  END IF;

  SELECT organization_id INTO v_org FROM public.appointments
  WHERE id = p_appointment_id
    AND organization_id = v_session.organization_id
    AND patient_id = v_session.patient_id
    AND starts_at > now()
    AND status IN ('pending', 'payment_pending', 'confirmed', 'rescheduling_required')
  FOR UPDATE;

  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Appointment cannot be cancelled';
  END IF;

  PERFORM set_config('omnirelay.cancel_actor', 'patient', true);

  UPDATE public.appointments SET status = 'cancelled', updated_at = now() WHERE id = p_appointment_id;
  UPDATE public.reminder_events SET status = 'cancelled', updated_at = now()
  WHERE appointment_id = p_appointment_id AND status IN ('scheduled', 'processing');
  UPDATE public.immunization_records
  SET status = 'due', booking_appointment_id = NULL, updated_at = now()
  WHERE booking_appointment_id = p_appointment_id AND status = 'scheduled';
  UPDATE public.patient_followups
  SET status = 'pending', appointment_id = NULL, updated_at = now()
  WHERE appointment_id = p_appointment_id AND status = 'booked';

  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type)
  VALUES (v_org, p_appointment_id, 'cancelled', 'patient_portal');
END;
$function$;

CREATE OR REPLACE FUNCTION public.patient_portal_reschedule(
  p_token text,
  p_appointment_id uuid,
  p_starts_at timestamp with time zone
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  a public.appointments%rowtype;
  duration_mins integer;
  buffer_mins integer;
  tz text;
  local_start timestamp;
  new_ends_at timestamptz;
  rule record;
BEGIN
  SELECT * INTO v_session FROM private.patient_portal_sessions s
  WHERE s.access_token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL AND s.consumed_at IS NOT NULL AND s.expires_at > now() AND s.scope IN ('bookings', 'all');

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'This secure session is invalid or has expired';
  END IF;

  SELECT * INTO a FROM public.appointments
  WHERE id = p_appointment_id
    AND organization_id = v_session.organization_id
    AND patient_id = v_session.patient_id
    AND starts_at > now()
    AND status IN ('pending', 'confirmed', 'rescheduling_required')
  FOR UPDATE;

  IF a.id IS NULL OR p_starts_at IS NULL OR p_starts_at <= now() THEN
    RAISE EXCEPTION 'Appointment cannot be rescheduled';
  END IF;

  SELECT duration_minutes, buffer_minutes INTO duration_mins, buffer_mins
  FROM public.organization_services WHERE id = a.service_id AND active AND booking_enabled;
  SELECT timezone INTO tz FROM public.booking_resources WHERE id = a.resource_id AND active;

  IF duration_mins IS NULL OR buffer_mins IS NULL OR tz IS NULL THEN
    RAISE EXCEPTION 'Selected time is not available';
  END IF;

  local_start := p_starts_at AT TIME ZONE tz;
  new_ends_at := p_starts_at + make_interval(mins => duration_mins + buffer_mins);

  SELECT * INTO rule FROM public.availability_rules
  WHERE organization_id = a.organization_id
    AND resource_id = a.resource_id
    AND active
    AND weekday = extract(dow FROM local_start)::integer
    AND (location_id = a.location_id OR location_id IS NULL)
  ORDER BY location_id NULLS LAST
  LIMIT 1;

  IF rule.id IS NULL
     OR coalesce(rule.slot_interval_minutes, 0) <= 0
     OR local_start::time < rule.start_time
     OR local_start::time + make_interval(mins => duration_mins + buffer_mins) > rule.end_time
     OR mod(extract(epoch FROM (local_start::time - rule.start_time))::integer / 60, rule.slot_interval_minutes) <> 0
  THEN
    RAISE EXCEPTION 'Selected time is not available';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.schedule_exceptions e
    WHERE e.organization_id = a.organization_id
      AND e.status = 'active'
      AND (e.resource_id IS NULL OR e.resource_id = a.resource_id)
      AND (e.location_id IS NULL OR e.location_id = a.location_id)
      AND tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(p_starts_at, new_ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Selected time is not available due to doctor leave or holiday';
  END IF;

  UPDATE public.appointments
  SET starts_at = p_starts_at,
      ends_at = new_ends_at,
      status = CASE WHEN a.status = 'pending' THEN 'pending' ELSE 'confirmed' END,
      reschedule_status = CASE WHEN a.reschedule_status = 'awaiting_patient_choice' THEN 'rescheduled' ELSE a.reschedule_status END,
      updated_at = now()
  WHERE id = a.id;

  UPDATE public.reminder_events
  SET status = 'cancelled', updated_at = now()
  WHERE appointment_id = a.id AND status IN ('scheduled', 'processing');

  PERFORM private.queue_appointment_reminders(a.id);

  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
  VALUES (
    a.organization_id, a.id, 'rescheduled', 'patient_portal',
    jsonb_build_object('old_starts_at', a.starts_at, 'new_starts_at', p_starts_at)
  );
EXCEPTION WHEN exclusion_violation THEN
  RAISE EXCEPTION 'That time was just booked. Please choose another slot';
END;
$function$;

CREATE OR REPLACE FUNCTION private.cancel_customer_booking_core(p_booking_reference text, p_manage_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  appointment_uuid uuid;
  org_id uuid;
BEGIN
  SELECT ca.appointment_id, a.organization_id INTO appointment_uuid, org_id
  FROM private.customer_booking_access ca
  JOIN public.appointments a ON a.id = ca.appointment_id
  WHERE ca.booking_reference = upper(trim(p_booking_reference))
    AND ca.token_hash = extensions.digest(convert_to(p_manage_token, 'UTF8'), 'sha256')
    AND a.starts_at > now()
    AND a.status IN ('pending', 'payment_pending', 'confirmed', 'rescheduling_required')
  FOR UPDATE OF a;

  IF appointment_uuid IS NULL THEN
    RAISE EXCEPTION 'Booking cannot be cancelled';
  END IF;

  PERFORM set_config('omnirelay.cancel_actor', 'patient', true);

  UPDATE public.appointments SET status = 'cancelled', updated_at = now() WHERE id = appointment_uuid;
  UPDATE public.reminder_events SET status = 'cancelled', updated_at = now()
  WHERE appointment_id = appointment_uuid AND status IN ('scheduled', 'processing');
  UPDATE public.immunization_records
  SET status = 'due', booking_appointment_id = NULL, updated_at = now()
  WHERE booking_appointment_id = appointment_uuid AND status = 'scheduled';
  UPDATE public.patient_followups
  SET status = 'pending', appointment_id = NULL, updated_at = now()
  WHERE appointment_id = appointment_uuid AND status = 'booked';

  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type)
  VALUES (org_id, appointment_uuid, 'cancelled', 'customer');
END;
$function$;

CREATE OR REPLACE FUNCTION private.reschedule_customer_booking_core(
  p_booking_reference text,
  p_manage_token text,
  p_starts_at timestamp with time zone
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  a public.appointments%rowtype;
  duration_mins integer;
  buffer_mins integer;
  tz text;
  local_start timestamp;
  new_ends_at timestamptz;
  rule record;
BEGIN
  SELECT ap.* INTO a
  FROM private.customer_booking_access ca
  JOIN public.appointments ap ON ap.id = ca.appointment_id
  WHERE ca.booking_reference = upper(trim(p_booking_reference))
    AND ca.token_hash = extensions.digest(convert_to(p_manage_token, 'UTF8'), 'sha256')
    AND ap.starts_at > now()
    AND ap.status IN ('pending', 'confirmed', 'rescheduling_required')
  FOR UPDATE OF ap;

  IF a.id IS NULL OR p_starts_at IS NULL OR p_starts_at <= now() THEN
    RAISE EXCEPTION 'Booking cannot be rescheduled';
  END IF;

  SELECT duration_minutes, buffer_minutes INTO duration_mins, buffer_mins
  FROM public.organization_services WHERE id = a.service_id AND active AND booking_enabled;
  SELECT timezone INTO tz FROM public.booking_resources WHERE id = a.resource_id AND active;

  IF duration_mins IS NULL OR buffer_mins IS NULL OR tz IS NULL THEN
    RAISE EXCEPTION 'Selected time is not available';
  END IF;

  local_start := p_starts_at AT TIME ZONE tz;
  new_ends_at := p_starts_at + make_interval(mins => duration_mins + buffer_mins);

  SELECT * INTO rule FROM public.availability_rules
  WHERE organization_id = a.organization_id
    AND resource_id = a.resource_id
    AND active
    AND weekday = extract(dow FROM local_start)::integer
    AND (location_id = a.location_id OR location_id IS NULL)
  ORDER BY location_id NULLS LAST
  LIMIT 1;

  IF rule.id IS NULL
     OR coalesce(rule.slot_interval_minutes, 0) <= 0
     OR local_start::time < rule.start_time
     OR local_start::time + make_interval(mins => duration_mins + buffer_mins) > rule.end_time
     OR mod(extract(epoch FROM (local_start::time - rule.start_time))::integer / 60, rule.slot_interval_minutes) <> 0
  THEN
    RAISE EXCEPTION 'Selected time is not available';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.schedule_exceptions e
    WHERE e.organization_id = a.organization_id
      AND e.status = 'active'
      AND (e.resource_id IS NULL OR e.resource_id = a.resource_id)
      AND (e.location_id IS NULL OR e.location_id = a.location_id)
      AND tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(p_starts_at, new_ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'Selected time is not available due to doctor leave or holiday';
  END IF;

  UPDATE public.appointments
  SET starts_at = p_starts_at,
      ends_at = new_ends_at,
      status = CASE WHEN a.status = 'pending' THEN 'pending' ELSE 'confirmed' END,
      reschedule_status = CASE WHEN a.reschedule_status = 'awaiting_patient_choice' THEN 'rescheduled' ELSE a.reschedule_status END,
      updated_at = now()
  WHERE id = a.id;

  UPDATE public.reminder_events
  SET status = 'cancelled', updated_at = now()
  WHERE appointment_id = a.id AND status IN ('scheduled', 'processing');

  PERFORM private.queue_appointment_reminders(a.id);

  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
  VALUES (
    a.organization_id, a.id, 'rescheduled', 'customer',
    jsonb_build_object('old_starts_at', a.starts_at, 'new_starts_at', p_starts_at)
  );
EXCEPTION WHEN exclusion_violation THEN
  RAISE EXCEPTION 'That time was just booked. Please choose another slot';
END;
$function$;

CREATE OR REPLACE FUNCTION public.patient_reschedule_appointment_atomic(
  p_organization_id uuid,
  p_appointment_id uuid,
  p_starts_at timestamp with time zone,
  p_actor_type text DEFAULT 'patient_portal'::text,
  p_source text DEFAULT 'care_pass'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_appt public.appointments%rowtype;
  v_now timestamptz := now();
  duration_mins integer;
  buffer_mins integer;
  tz text;
  local_start timestamp;
  new_ends_at timestamptz;
  rule record;
  v_new_status text;
BEGIN
  IF p_starts_at IS NULL OR p_starts_at <= v_now THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'past_slot');
  END IF;

  SELECT * INTO v_appt
  FROM public.appointments
  WHERE id = p_appointment_id
    AND organization_id = p_organization_id
  FOR UPDATE;

  IF v_appt.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'not_found');
  END IF;

  IF v_appt.status NOT IN ('pending', 'confirmed', 'rescheduling_required') THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_status');
  END IF;

  IF v_appt.starts_at <= v_now THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'past_appointment');
  END IF;

  SELECT duration_minutes, buffer_minutes INTO duration_mins, buffer_mins
  FROM public.organization_services WHERE id = v_appt.service_id AND active AND booking_enabled;
  SELECT timezone INTO tz FROM public.booking_resources WHERE id = v_appt.resource_id AND active;

  IF duration_mins IS NULL OR buffer_mins IS NULL OR tz IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slot_unavailable');
  END IF;

  local_start := p_starts_at AT TIME ZONE tz;
  new_ends_at := p_starts_at + make_interval(mins => duration_mins + buffer_mins);

  SELECT * INTO rule FROM public.availability_rules
  WHERE organization_id = v_appt.organization_id
    AND resource_id = v_appt.resource_id
    AND active
    AND weekday = extract(dow FROM local_start)::integer
    AND (location_id = v_appt.location_id OR location_id IS NULL)
  ORDER BY location_id NULLS LAST
  LIMIT 1;

  IF rule.id IS NULL
     OR coalesce(rule.slot_interval_minutes, 0) <= 0
     OR local_start::time < rule.start_time
     OR local_start::time + make_interval(mins => duration_mins + buffer_mins) > rule.end_time
     OR mod(extract(epoch FROM (local_start::time - rule.start_time))::integer / 60, rule.slot_interval_minutes) <> 0
  THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'slot_unavailable');
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.schedule_exceptions e
    WHERE e.organization_id = v_appt.organization_id
      AND e.status = 'active'
      AND (e.resource_id IS NULL OR e.resource_id = v_appt.resource_id)
      AND (e.location_id IS NULL OR e.location_id = v_appt.location_id)
      AND tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(p_starts_at, new_ends_at, '[)')
  ) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'doctor_unavailable');
  END IF;

  v_new_status := CASE WHEN v_appt.status = 'pending' THEN 'pending' ELSE 'confirmed' END;

  UPDATE public.appointments
  SET starts_at = p_starts_at,
      ends_at = new_ends_at,
      status = v_new_status,
      reschedule_status = CASE WHEN v_appt.reschedule_status = 'awaiting_patient_choice' THEN 'rescheduled' ELSE v_appt.reschedule_status END,
      updated_at = v_now
  WHERE id = v_appt.id;

  UPDATE public.reminder_events
  SET status = 'cancelled', updated_at = v_now
  WHERE appointment_id = v_appt.id AND status IN ('scheduled', 'processing');

  PERFORM private.queue_appointment_reminders(v_appt.id);

  INSERT INTO public.appointment_events (
    organization_id, appointment_id, event_type, actor_type, details
  ) VALUES (
    v_appt.organization_id,
    v_appt.id,
    'rescheduled',
    coalesce(nullif(btrim(p_actor_type), ''), 'patient_portal'),
    jsonb_build_object(
      'source', coalesce(nullif(btrim(p_source), ''), 'care_pass'),
      'old_starts_at', v_appt.starts_at,
      'new_starts_at', p_starts_at
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'appointment_id', v_appt.id,
    'organization_id', v_appt.organization_id,
    'status', v_new_status,
    'starts_at', p_starts_at
  );
EXCEPTION WHEN exclusion_violation THEN
  RETURN jsonb_build_object('ok', false, 'reason', 'slot_taken');
END;
$function$;

CREATE OR REPLACE FUNCTION public.patient_request_holiday_refund_atomic(
  p_organization_id uuid,
  p_appointment_id uuid,
  p_actor_type text DEFAULT 'patient_portal'::text,
  p_source text DEFAULT 'care_pass'::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_appt public.appointments%rowtype;
  v_now timestamptz := now();
BEGIN
  SELECT * INTO v_appt
  FROM public.appointments
  WHERE id = p_appointment_id
    AND organization_id = p_organization_id
  FOR UPDATE;

  IF v_appt.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'cancelled', false, 'reason', 'not_found');
  END IF;

  IF v_appt.status = 'cancelled' THEN
    RETURN jsonb_build_object(
      'ok', true,
      'cancelled', false,
      'already_cancelled', true,
      'appointment_id', v_appt.id,
      'organization_id', v_appt.organization_id
    );
  END IF;

  IF v_appt.status NOT IN ('rescheduling_required', 'pending', 'confirmed') THEN
    RETURN jsonb_build_object('ok', false, 'cancelled', false, 'reason', 'invalid_status');
  END IF;

  IF v_appt.reschedule_status IS DISTINCT FROM 'awaiting_patient_choice' THEN
    RETURN jsonb_build_object('ok', false, 'cancelled', false, 'reason', 'not_holiday_affected');
  END IF;

  IF v_appt.starts_at <= v_now THEN
    RETURN jsonb_build_object('ok', false, 'cancelled', false, 'reason', 'past_appointment');
  END IF;

  -- Doctor holiday/leave initiated this disruption, so exempt from patient 4-hr self-cancel cutoff.
  PERFORM set_config('omnirelay.cancel_actor', 'clinic_holiday', true);

  UPDATE public.appointments
  SET status = 'cancelled',
      reschedule_status = 'refund_initiated',
      updated_at = v_now
  WHERE id = v_appt.id;

  UPDATE public.reminder_events
  SET status = 'cancelled', updated_at = v_now
  WHERE appointment_id = v_appt.id AND status IN ('scheduled', 'processing');

  UPDATE public.immunization_records
  SET status = 'due', booking_appointment_id = NULL, updated_at = v_now
  WHERE booking_appointment_id = v_appt.id AND status = 'scheduled';

  UPDATE public.patient_followups
  SET status = 'pending', appointment_id = NULL, updated_at = v_now
  WHERE appointment_id = v_appt.id AND status = 'booked';

  INSERT INTO public.appointment_events (
    organization_id, appointment_id, event_type, actor_type, details
  ) VALUES (
    v_appt.organization_id,
    v_appt.id,
    'cancelled',
    coalesce(nullif(btrim(p_actor_type), ''), 'patient_portal'),
    jsonb_build_object(
      'source', coalesce(nullif(btrim(p_source), ''), 'care_pass'),
      'reason', 'doctor_holiday_refund'
    )
  );

  RETURN jsonb_build_object(
    'ok', true,
    'cancelled', true,
    'appointment_id', v_appt.id,
    'organization_id', v_appt.organization_id
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.patient_reschedule_appointment_atomic(uuid, uuid, timestamptz, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.patient_reschedule_appointment_atomic(uuid, uuid, timestamptz, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.patient_request_holiday_refund_atomic(uuid, uuid, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.patient_request_holiday_refund_atomic(uuid, uuid, text, text) TO service_role;
