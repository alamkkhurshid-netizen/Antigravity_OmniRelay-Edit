-- ============================================================================
-- Unified Booking Payment Holds, Permanent Care Pass PWA, Day+1 Hybrid Reach
-- & MoM Off-Day Snapping
-- ============================================================================

-- 1. Extend WhatsApp template event types for Voice Payment Options & Day+1 Experience Check
ALTER TABLE public.channel_message_templates
  DROP CONSTRAINT IF EXISTS channel_message_templates_event_type_check;

ALTER TABLE public.channel_message_templates
  ADD CONSTRAINT channel_message_templates_event_type_check
  CHECK (event_type IN (
    'confirmation', 'reminder_24h', 'reminder_2h', 'follow_up', 'cancellation', 'reschedule',
    'care_campaign', 'marketing_campaign', 'emergency_notice', 'booking_otp', 'doctor_queue',
    'care_reminder', 'payment_action', 'payment_confirmation',
    'care_pass_invite', 'express_followup_reminder', 'doctor_doc_id_welcome',
    'doctor_daily_roster_summary', 'doctor_patient_message_alert', 'booking_resume',
    'payment_options_voice', 'day1_experience_check'
  ));

-- 2. Care Pass Trusted Device + Unknown-Device OTP & PWA Tracking
ALTER TABLE private.patient_portal_sessions
  ADD COLUMN IF NOT EXISTS pwa_installed_at timestamptz;

CREATE TABLE IF NOT EXISTS private.patient_portal_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patient_profiles(id) ON DELETE CASCADE,
  device_token_hash bytea NOT NULL UNIQUE,
  trusted_until timestamptz NOT NULL DEFAULT (now() + interval '365 days'),
  last_used_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_portal_devices_patient
  ON private.patient_portal_devices (organization_id, patient_id, trusted_until DESC);

ALTER TABLE private.patient_portal_devices ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.patient_portal_devices FROM public, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.patient_portal_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES private.patient_portal_sessions(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patient_profiles(id) ON DELETE CASCADE,
  otp_hash bytea NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '10 minutes'),
  verified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_portal_otp_session
  ON private.patient_portal_otp_challenges (session_id, created_at DESC);

ALTER TABLE private.patient_portal_otp_challenges ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON private.patient_portal_otp_challenges FROM public, anon, authenticated;

-- 3. Non-expiring Care Pass sessions (do not revoke previous WhatsApp links)
CREATE OR REPLACE FUNCTION public.create_patient_portal_session(
  p_organization_id uuid,
  p_phone text,
  p_conversation_id uuid DEFAULT NULL,
  p_scope text DEFAULT 'all'
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_patient public.patient_profiles%rowtype;
  v_token text;
  v_expires_at timestamptz := now() + interval '50 years';
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_last10 text;
BEGIN
  IF p_scope NOT IN ('bookings', 'records', 'all') THEN
    RAISE EXCEPTION 'Invalid portal scope';
  END IF;
  IF length(v_phone) < 10 THEN
    RETURN jsonb_build_object('found', false);
  END IF;
  v_last10 := right(v_phone, 10);

  SELECT p.* INTO v_patient
  FROM public.patient_profiles p
  WHERE p.organization_id = p_organization_id
    AND (
      right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10) = v_last10
      OR right(regexp_replace(coalesce(p.primary_contact_phone, ''), '\D', '', 'g'), 10) = v_last10
    )
  ORDER BY CASE
    WHEN right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10) = v_last10 THEN 0
    ELSE 1
  END, p.updated_at DESC
  LIMIT 1;

  IF v_patient.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  -- Generate permanent URL token without revoking previously shared Care Pass bookmarks
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  INSERT INTO private.patient_portal_sessions(
    organization_id, patient_id, conversation_id, token_hash, scope, expires_at
  ) VALUES (
    p_organization_id, v_patient.id, p_conversation_id,
    extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'), p_scope, v_expires_at
  );

  RETURN jsonb_build_object(
    'found', true,
    'token', v_token,
    'expires_at', v_expires_at,
    'patient_id', v_patient.id,
    'patient_name', v_patient.full_name
  );
END;
$$;

-- Re-usable permanent link exchange with trusted-device check + OTP trigger on unknown device
CREATE OR REPLACE FUNCTION public.exchange_patient_portal_link_v2(
  p_token text,
  p_device_token text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  v_access_token text;
  v_new_device_token text;
  v_device_trusted boolean := false;
  v_phone text;
  v_masked_phone text := '';
  v_slug text;
  v_clinic_name text;
  v_expires_at timestamptz := now() + interval '365 days';
BEGIN
  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL
    AND s.expires_at > now()
  FOR UPDATE;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'This Care Pass link is invalid or has been revoked';
  END IF;

  -- Extend far-future session so existing links never silently die
  IF v_session.expires_at < now() + interval '30 days' THEN
    UPDATE private.patient_portal_sessions
    SET expires_at = now() + interval '50 years'
    WHERE id = v_session.id;
  END IF;

  IF nullif(trim(coalesce(p_device_token, '')), '') IS NOT NULL THEN
    SELECT true INTO v_device_trusted
    FROM private.patient_portal_devices d
    WHERE d.organization_id = v_session.organization_id
      AND d.patient_id = v_session.patient_id
      AND d.device_token_hash = extensions.digest(convert_to(p_device_token, 'UTF8'), 'sha256')
      AND d.trusted_until > now()
    LIMIT 1;
  END IF;

  -- Already accessed before on another phone/browser -> require quick OTP unless trusted device
  IF v_session.consumed_at IS NOT NULL AND NOT coalesce(v_device_trusted, false) THEN
    SELECT p.phone INTO v_phone
    FROM public.patient_profiles p
    WHERE p.id = v_session.patient_id;

    SELECT bp.slug, coalesce(op.business_name, o.name)
    INTO v_slug, v_clinic_name
    FROM public.organizations o
    LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
    LEFT JOIN public.booking_pages bp ON bp.organization_id = o.id AND bp.active
    WHERE o.id = v_session.organization_id
    LIMIT 1;

    v_phone := regexp_replace(coalesce(v_phone, ''), '\D', '', 'g');
    IF length(v_phone) >= 4 THEN
      v_masked_phone := '••••••' || right(v_phone, 4);
    END IF;

    RETURN jsonb_build_object(
      'requires_otp', true,
      'session_id', v_session.id,
      'organization_id', v_session.organization_id,
      'masked_phone', v_masked_phone,
      'clinic_name', coalesce(v_clinic_name, 'Clinic'),
      'booking_slug', v_slug
    );
  END IF;

  -- First-time open (or already trusted device): issue long-lived session + device trust token
  v_access_token := encode(extensions.gen_random_bytes(32), 'hex');
  IF NOT coalesce(v_device_trusted, false) THEN
    v_new_device_token := encode(extensions.gen_random_bytes(32), 'hex');
    INSERT INTO private.patient_portal_devices (organization_id, patient_id, device_token_hash, trusted_until)
    VALUES (
      v_session.organization_id,
      v_session.patient_id,
      extensions.digest(convert_to(v_new_device_token, 'UTF8'), 'sha256'),
      v_expires_at
    );
  ELSE
    UPDATE private.patient_portal_devices
    SET trusted_until = v_expires_at, last_used_at = now()
    WHERE organization_id = v_session.organization_id
      AND patient_id = v_session.patient_id
      AND device_token_hash = extensions.digest(convert_to(p_device_token, 'UTF8'), 'sha256');
  END IF;

  UPDATE private.patient_portal_sessions
  SET consumed_at = coalesce(consumed_at, now()),
      last_accessed_at = now(),
      access_token_hash = extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256')
  WHERE id = v_session.id;

  RETURN jsonb_build_object(
    'requires_otp', false,
    'access_token', v_access_token,
    'device_token', v_new_device_token,
    'expires_at', v_expires_at
  );
END;
$$;

-- Preserve 1-arg wrapper for any legacy callers
CREATE OR REPLACE FUNCTION public.exchange_patient_portal_link(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_res jsonb;
BEGIN
  v_res := public.exchange_patient_portal_link_v2(p_token, NULL);
  IF coalesce((v_res->>'requires_otp')::boolean, false) THEN
    RAISE EXCEPTION 'DEVICE_OTP_REQUIRED';
  END IF;
  RETURN v_res;
END;
$$;

CREATE OR REPLACE FUNCTION public.request_care_pass_device_otp(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  v_patient public.patient_profiles%rowtype;
  v_otp text;
  v_phone text;
  v_clinic_name text;
BEGIN
  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL AND s.expires_at > now();

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Care Pass link not found';
  END IF;

  SELECT * INTO v_patient FROM public.patient_profiles WHERE id = v_session.patient_id;
  v_phone := regexp_replace(coalesce(v_patient.phone, v_patient.primary_contact_phone, ''), '\D', '', 'g');
  IF length(v_phone) < 10 THEN
    RAISE EXCEPTION 'No verified mobile number on profile';
  END IF;

  SELECT coalesce(op.business_name, o.name) INTO v_clinic_name
  FROM public.organizations o
  LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
  WHERE o.id = v_session.organization_id;

  v_otp := lpad((floor(random() * 10000))::int::text, 4, '0');

  INSERT INTO private.patient_portal_otp_challenges(session_id, organization_id, patient_id, otp_hash, expires_at)
  VALUES (
    v_session.id, v_session.organization_id, v_session.patient_id,
    extensions.digest(convert_to(v_otp, 'UTF8'), 'sha256'),
    now() + interval '10 minutes'
  );

  RETURN jsonb_build_object(
    'ok', true,
    'otp', v_otp,
    'phone', v_phone,
    'patient_name', coalesce(v_patient.full_name, 'Patient'),
    'organization_id', v_session.organization_id,
    'clinic_name', coalesce(v_clinic_name, 'Clinic')
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_care_pass_device_otp(p_token text, p_otp text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  v_challenge private.patient_portal_otp_challenges%rowtype;
  v_access_token text;
  v_device_token text;
  v_expires_at timestamptz := now() + interval '365 days';
BEGIN
  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL AND s.expires_at > now()
  FOR UPDATE;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'Care Pass link not found';
  END IF;

  SELECT * INTO v_challenge
  FROM private.patient_portal_otp_challenges c
  WHERE c.session_id = v_session.id
    AND c.verified_at IS NULL
    AND c.expires_at > now()
  ORDER BY c.created_at DESC
  LIMIT 1
  FOR UPDATE;

  IF v_challenge.id IS NULL THEN
    RAISE EXCEPTION 'OTP expired. Request a fresh code.';
  END IF;
  IF v_challenge.attempts >= 5 THEN
    RAISE EXCEPTION 'Too many incorrect OTP attempts. Request a new code.';
  END IF;

  IF v_challenge.otp_hash <> extensions.digest(convert_to(trim(coalesce(p_otp, '')), 'UTF8'), 'sha256') THEN
    UPDATE private.patient_portal_otp_challenges SET attempts = attempts + 1 WHERE id = v_challenge.id;
    RAISE EXCEPTION 'Incorrect 4-digit OTP.';
  END IF;

  UPDATE private.patient_portal_otp_challenges SET verified_at = now() WHERE id = v_challenge.id;

  v_access_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_device_token := encode(extensions.gen_random_bytes(32), 'hex');

  INSERT INTO private.patient_portal_devices (organization_id, patient_id, device_token_hash, trusted_until)
  VALUES (
    v_session.organization_id, v_session.patient_id,
    extensions.digest(convert_to(v_device_token, 'UTF8'), 'sha256'),
    v_expires_at
  );

  UPDATE private.patient_portal_sessions
  SET consumed_at = coalesce(consumed_at, now()),
      last_accessed_at = now(),
      access_token_hash = extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256')
  WHERE id = v_session.id;

  RETURN jsonb_build_object(
    'ok', true,
    'access_token', v_access_token,
    'device_token', v_device_token,
    'expires_at', v_expires_at
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_care_pass_pwa_installed(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
BEGIN
  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.access_token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL AND s.expires_at > now();

  IF v_session.id IS NULL THEN
    RETURN jsonb_build_object('ok', false);
  END IF;

  UPDATE private.patient_portal_sessions
  SET pwa_installed_at = coalesce(pwa_installed_at, now())
  WHERE organization_id = v_session.organization_id
    AND patient_id = v_session.patient_id;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 4. Upgrade get_patient_portal with Pre-Visit vs. Post-Consultation Care Pass mode & booking info
CREATE OR REPLACE FUNCTION public.get_patient_portal(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  v_result jsonb;
  v_primary_doctor text;
  v_has_post_visit boolean := false;
  v_booking_slug text;
BEGIN
  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.access_token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL AND s.consumed_at IS NOT NULL AND s.expires_at > now();

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'This secure session is invalid or has expired';
  END IF;

  UPDATE private.patient_portal_sessions SET last_accessed_at = now() WHERE id = v_session.id;

  SELECT r.name INTO v_primary_doctor
  FROM public.appointments a
  JOIN public.booking_resources r ON r.id = a.resource_id
  WHERE a.organization_id = v_session.organization_id AND a.patient_id = v_session.patient_id
  ORDER BY a.starts_at DESC
  LIMIT 1;

  SELECT slug INTO v_booking_slug
  FROM public.booking_pages
  WHERE organization_id = v_session.organization_id AND active
  LIMIT 1;

  SELECT (
    EXISTS(
      SELECT 1 FROM public.appointments a
      WHERE a.organization_id = v_session.organization_id
        AND a.patient_id = v_session.patient_id
        AND a.status = 'completed'
    )
    OR EXISTS(
      SELECT 1 FROM public.patient_encounters e
      WHERE e.organization_id = v_session.organization_id
        AND e.patient_id = v_session.patient_id
    )
    OR EXISTS(
      SELECT 1 FROM public.prescriptions rx
      WHERE rx.organization_id = v_session.organization_id
        AND rx.patient_id = v_session.patient_id
        AND rx.status = 'issued'
    )
  ) INTO v_has_post_visit;

  SELECT jsonb_build_object(
    'scope', v_session.scope,
    'expires_at', v_session.expires_at,
    'care_pass_stage', CASE WHEN v_has_post_visit THEN 'active_care_pass' ELSE 'pre_visit' END,
    'pwa_installed_at', v_session.pwa_installed_at,
    'booking_slug', v_booking_slug,
    'patient', jsonb_build_object(
      'id', p.id,
      'full_name', p.full_name,
      'age', p.age,
      'locality', p.locality,
      'pincode', p.pincode,
      'phone', p.phone
    ),
    'primary_doctor', coalesce(v_primary_doctor, 'Attending Physician'),
    'business', coalesce(op.business_name, o.name),
    'organization', jsonb_build_object(
      'id', o.id,
      'name', coalesce(op.business_name, o.name),
      'slug', v_booking_slug
    ),
    'appointments', CASE WHEN v_session.scope IN ('bookings', 'all') THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id,
        'booking_reference', ca.booking_reference,
        'starts_at', a.starts_at,
        'ends_at', a.ends_at,
        'status', a.status,
        'payment_status', a.payment_status,
        'service_id', a.service_id,
        'location_id', a.location_id,
        'resource_id', a.resource_id,
        'service', sv.name,
        'price_paise', coalesce(pls.price_paise, sv.price_paise),
        'location', l.name,
        'provider', r.name,
        'slug', v_booking_slug,
        'payment', CASE WHEN pay.id IS NULL THEN null ELSE jsonb_build_object(
          'mode', pay.payment_mode,
          'amount_paise', pay.amount_paise,
          'currency', pay.currency,
          'status', pay.status,
          'paid_at', pay.paid_at
        ) END
      ) ORDER BY a.starts_at DESC)
      FROM public.appointments a
      JOIN public.organization_services sv ON sv.id = a.service_id
      JOIN public.business_locations l ON l.id = a.location_id
      JOIN public.booking_resources r ON r.id = a.resource_id
      LEFT JOIN private.customer_booking_access ca ON ca.appointment_id = a.id
      LEFT JOIN public.provider_location_assignments pla
        ON pla.organization_id = a.organization_id AND pla.resource_id = a.resource_id AND pla.location_id = a.location_id AND pla.active
      LEFT JOIN public.provider_location_services pls
        ON pls.assignment_id = pla.id AND pls.service_id = a.service_id AND pls.active
      LEFT JOIN public.booking_payments pay ON pay.appointment_id = a.id
      WHERE a.organization_id = v_session.organization_id AND a.patient_id = v_session.patient_id
        AND a.starts_at > now() - interval '2 years'
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'visits', CASE WHEN v_session.scope IN ('records', 'all') AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', e.id,
        'occurred_at', e.occurred_at,
        'encounter_type', e.encounter_type,
        'follow_up_at', e.follow_up_at,
        'follow_up_status', e.follow_up_status
      ) ORDER BY e.occurred_at DESC)
      FROM (
        SELECT * FROM public.patient_encounters
        WHERE organization_id = v_session.organization_id AND patient_id = v_session.patient_id
        ORDER BY occurred_at DESC LIMIT 20
      ) e
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'prescriptions', CASE WHEN v_session.scope IN ('records', 'all') AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', rx.id,
        'prescription_number', rx.prescription_number,
        'issued_at', rx.issued_at,
        'diagnosis', rx.diagnosis,
        'advice', rx.advice,
        'tests_requested', rx.tests_requested,
        'follow_up_at', rx.follow_up_at,
        'items', coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'medicine_name', i.medicine_name,
            'dosage', i.dosage,
            'frequency', i.frequency,
            'duration', i.duration,
            'instructions', i.instructions
          ) ORDER BY i.sort_order)
          FROM public.prescription_items i WHERE i.prescription_id = rx.id
        ), '[]'::jsonb)
      ) ORDER BY rx.issued_at DESC)
      FROM (
        SELECT * FROM public.prescriptions
        WHERE organization_id = v_session.organization_id AND patient_id = v_session.patient_id AND status = 'issued'
        ORDER BY issued_at DESC LIMIT 20
      ) rx
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'care_plans', CASE WHEN v_session.scope IN ('records', 'all') AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', cp.id,
        'title', cp.title,
        'plan_type', cp.plan_type,
        'status', cp.status,
        'starts_on', cp.starts_on,
        'target_date', cp.target_date,
        'next_review_at', cp.next_review_at,
        'reminder_status', cr.status,
        'reminder_scheduled_for', cr.scheduled_for
      ) ORDER BY cp.created_at DESC)
      FROM (
        SELECT * FROM public.patient_care_plans
        WHERE organization_id = v_session.organization_id AND patient_id = v_session.patient_id AND status IN ('active', 'paused', 'completed')
        ORDER BY created_at DESC LIMIT 20
      ) cp
      LEFT JOIN public.care_reminders cr ON cr.care_plan_id = cp.id
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'documents', CASE WHEN v_session.scope IN ('records', 'all') AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', d.id,
        'title', d.title,
        'document_type', d.document_type,
        'storage_path', d.storage_path,
        'file_url', d.file_url,
        'mime_type', d.mime_type,
        'file_size_bytes', d.file_size_bytes,
        'uploaded_by_patient', coalesce(d.uploaded_by_patient, false),
        'created_at', d.created_at
      ) ORDER BY d.created_at DESC)
      FROM public.patient_documents d
      WHERE d.organization_id = v_session.organization_id AND d.patient_id = v_session.patient_id
      LIMIT 50
    ), '[]'::jsonb) ELSE '[]'::jsonb END
  ) INTO v_result
  FROM public.patient_profiles p
  JOIN public.organizations o ON o.id = p.organization_id
  LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
  WHERE p.id = v_session.patient_id AND p.organization_id = v_session.organization_id;

  RETURN v_result;
END;
$$;

-- 5. Voice Booking 15-Min Hold & Fallback / Expiry RPCs
CREATE OR REPLACE FUNCTION public.create_voice_booking_hold(
  p_organization_id uuid,
  p_resource_id uuid,
  p_location_id uuid,
  p_service_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_call_sid text DEFAULT NULL,
  p_notes text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_patient_id uuid;
  v_assign_id uuid;
  v_allowed_modes text[] := ARRAY['pay_at_location'];
  v_fee_paise integer := 0;
  v_deposit_paise integer := 0;
  v_has_online boolean := false;
  v_has_gateway boolean := false;
  v_allows_clinic boolean := true;
  v_status text;
  v_pay_status text;
  v_expires timestamptz;
  v_appt_id uuid;
  v_token text;
  v_ref text;
  v_slug text;
  v_care_token text;
  v_care_res jsonb;
BEGIN
  IF p_starts_at <= now() THEN
    RAISE EXCEPTION 'Appointment must be in the future';
  END IF;

  -- Flush stale holds cleanly before checking slot availability
  PERFORM private.expire_stale_payment_holds(p_resource_id);

  SELECT slug INTO v_slug FROM public.booking_pages WHERE organization_id = p_organization_id AND active LIMIT 1;

  SELECT exists(
    SELECT 1 FROM public.payment_gateway_connections g
    WHERE g.organization_id = p_organization_id
      AND g.provider IN ('razorpay', 'cashfree', 'upi_direct')
      AND g.status IN ('test', 'live')
  ) INTO v_has_gateway;

  SELECT a.id INTO v_assign_id
  FROM public.provider_location_assignments a
  WHERE a.organization_id = p_organization_id
    AND a.resource_id = p_resource_id
    AND (p_location_id IS NULL OR a.location_id = p_location_id)
    AND a.active
  ORDER BY a.created_at ASC
  LIMIT 1;

  IF v_assign_id IS NOT NULL AND p_service_id IS NOT NULL THEN
    SELECT coalesce(x.price_paise, s.price_paise, 0),
           coalesce(x.deposit_paise, 0),
           coalesce(x.allowed_payment_modes, ARRAY['pay_at_location'])
    INTO v_fee_paise, v_deposit_paise, v_allowed_modes
    FROM public.provider_location_services x
    JOIN public.organization_services s ON s.id = x.service_id
    WHERE x.assignment_id = v_assign_id AND x.service_id = p_service_id AND x.active
    LIMIT 1;
  ELSIF p_service_id IS NOT NULL THEN
    SELECT coalesce(price_paise, 0) INTO v_fee_paise FROM public.organization_services WHERE id = p_service_id;
  END IF;

  -- Visiting doctor pay-at-clinic override check
  IF EXISTS (
    SELECT 1 FROM public.doctor_clinic_links dcl
    WHERE dcl.organization_id = p_organization_id
      AND dcl.resource_id = p_resource_id
      AND dcl.status = 'active'
      AND dcl.payment_mode = 'pay_at_clinic'
  ) THEN
    v_allowed_modes := ARRAY['pay_at_location'];
  END IF;

  v_allows_clinic := ('pay_at_location' = ANY(v_allowed_modes));
  v_has_online := v_has_gateway AND v_fee_paise > 0 AND (
    'full_online' = ANY(v_allowed_modes) OR 'deposit_online' = ANY(v_allowed_modes)
  );

  -- Find or create patient profile
  SELECT id INTO v_patient_id
  FROM public.patient_profiles
  WHERE organization_id = p_organization_id AND phone = p_customer_phone
  LIMIT 1;

  IF v_patient_id IS NULL THEN
    INSERT INTO public.patient_profiles (organization_id, full_name, phone, care_communications_consent)
    VALUES (p_organization_id, trim(p_customer_name), trim(p_customer_phone), true)
    RETURNING id INTO v_patient_id;
  END IF;

  IF v_has_online THEN
    v_status := 'payment_pending';
    v_pay_status := 'pending';
    v_expires := now() + interval '15 minutes';
  ELSE
    v_status := 'confirmed';
    v_pay_status := 'not_required';
    v_expires := NULL;
  END IF;

  INSERT INTO public.appointments (
    organization_id, patient_id, resource_id, location_id, service_id,
    customer_name, customer_phone, starts_at, ends_at,
    status, source, notes, hold_expires_at, payment_status,
    care_communications_consent,
    metadata
  ) VALUES (
    p_organization_id, v_patient_id, p_resource_id, p_location_id, p_service_id,
    trim(p_customer_name), trim(p_customer_phone), p_starts_at, p_ends_at,
    v_status, 'voice', coalesce(nullif(trim(coalesce(p_notes, '')), ''), 'Booked via Maya Voice AI'),
    v_expires, v_pay_status, true,
    jsonb_build_object(
      'voice_call_sid', p_call_sid,
      'voice_hold', v_has_online,
      'fallback_pay_at_clinic', v_allows_clinic,
      'fee_paise', v_fee_paise,
      'deposit_paise', v_deposit_paise,
      'allowed_payment_modes', to_jsonb(v_allowed_modes),
      'booked_at', now()
    )
  )
  RETURNING id INTO v_appt_id;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  v_ref := 'OMNI-' || upper(substr(replace(v_appt_id::text, '-', ''), 1, 8));
  INSERT INTO private.customer_booking_access (appointment_id, booking_reference, token_hash)
  VALUES (v_appt_id, v_ref, extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'));

  -- Issue permanent Care Pass URL token tied to this patient profile
  v_care_res := public.create_patient_portal_session(p_organization_id, p_customer_phone, NULL, 'all');
  v_care_token := v_care_res->>'token';

  IF v_status = 'confirmed' THEN
    PERFORM private.queue_appointment_reminders(v_appt_id);
  ELSE
    INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
    VALUES (
      p_organization_id, v_appt_id, 'payment_hold_created', 'system',
      jsonb_build_object('source', 'voice', 'expires_at', v_expires, 'fallback_pay_at_clinic', v_allows_clinic, 'fee_paise', v_fee_paise)
    );
  END IF;

  RETURN jsonb_build_object(
    'appointment_id', v_appt_id,
    'patient_id', v_patient_id,
    'booking_reference', v_ref,
    'manage_token', v_token,
    'care_pass_token', v_care_token,
    'slug', v_slug,
    'status', v_status,
    'payment_status', v_pay_status,
    'hold_expires_at', v_expires,
    'requires_payment_choice', v_has_online,
    'fallback_pay_at_clinic', v_allows_clinic,
    'allowed_payment_modes', to_jsonb(v_allowed_modes),
    'fee_paise', v_fee_paise,
    'deposit_paise', v_deposit_paise
  );
EXCEPTION WHEN exclusion_violation THEN
  RAISE EXCEPTION 'Slot conflict: That time window was just booked';
END;
$$;

CREATE OR REPLACE FUNCTION public.resolve_voice_booking_choice(
  p_booking_reference text,
  p_choice text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_appt public.appointments%rowtype;
  v_slug text;
  v_allowed text[];
  v_mode text := lower(trim(coalesce(p_choice, '')));
BEGIN
  SELECT a.* INTO v_appt
  FROM private.customer_booking_access c
  JOIN public.appointments a ON a.id = c.appointment_id
  WHERE c.booking_reference = upper(trim(p_booking_reference))
  FOR UPDATE;

  IF v_appt.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Booking reference not found');
  END IF;

  SELECT slug INTO v_slug FROM public.booking_pages WHERE organization_id = v_appt.organization_id AND active LIMIT 1;

  IF v_mode = 'pay_at_clinic' THEN
    IF v_appt.status = 'confirmed' THEN
      RETURN jsonb_build_object('ok', true, 'already_confirmed', true, 'appointment_id', v_appt.id);
    END IF;
    IF v_appt.status <> 'payment_pending' THEN
      RETURN jsonb_build_object('ok', false, 'error', 'This slot hold is no longer active');
    END IF;

    v_allowed := coalesce(
      ARRAY(SELECT jsonb_array_elements_text(coalesce(v_appt.metadata->'allowed_payment_modes', '["pay_at_location"]'::jsonb))),
      ARRAY['pay_at_location']
    );
    IF NOT ('pay_at_location' = ANY(v_allowed)) THEN
      RETURN jsonb_build_object('ok', false, 'error', 'Pay at clinic is not enabled for this doctor/service');
    END IF;

    UPDATE public.appointments
    SET status = 'confirmed',
        payment_status = 'not_required',
        hold_expires_at = NULL,
        metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('confirmed_payment_mode', 'pay_at_location', 'voice_hold_resolved_at', now()),
        updated_at = now()
    WHERE id = v_appt.id;

    INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
    VALUES (v_appt.organization_id, v_appt.id, 'confirmed', 'customer', jsonb_build_object('payment_mode', 'pay_at_location', 'source', 'whatsapp_voice_choice'));

    PERFORM private.queue_appointment_reminders(v_appt.id);

    RETURN jsonb_build_object('ok', true, 'confirmed', true, 'payment_mode', 'pay_at_location', 'appointment_id', v_appt.id);
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'payment_mode', 'online',
    'appointment_id', v_appt.id,
    'organization_id', v_appt.organization_id,
    'slug', v_slug,
    'service_id', v_appt.service_id,
    'location_id', v_appt.location_id,
    'resource_id', v_appt.resource_id,
    'starts_at', v_appt.starts_at,
    'status', v_appt.status,
    'hold_expires_at', v_appt.hold_expires_at
  );
END;
$$;

-- Update expire_stale_payment_holds so Pay-at-Clinic fallback voice holds never get blindly cancelled before cron sweep
CREATE OR REPLACE FUNCTION private.expire_stale_payment_holds(p_resource_id uuid DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_appt public.appointments%rowtype;
  v_affected integer := 0;
BEGIN
  -- 1. Auto-confirm expired voice holds whose service allows Pay at Clinic
  FOR v_appt IN
    SELECT * FROM public.appointments
    WHERE status = 'payment_pending'
      AND hold_expires_at <= now()
      AND (p_resource_id IS NULL OR resource_id = p_resource_id)
      AND coalesce(metadata->>'voice_hold', 'false') = 'true'
      AND coalesce(metadata->>'fallback_pay_at_clinic', 'false') = 'true'
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.appointments
    SET status = 'confirmed',
        payment_status = 'not_required',
        hold_expires_at = NULL,
        metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(
          'confirmed_payment_mode', 'pay_at_location',
          'auto_confirmed_pay_at_clinic', true,
          'voice_hold_resolved_at', now()
        ),
        updated_at = now()
    WHERE id = v_appt.id;

    INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
    VALUES (v_appt.organization_id, v_appt.id, 'voice_hold_auto_pay_at_clinic', 'system', jsonb_build_object('reason', '15_min_hold_auto_fallback'));

    PERFORM private.queue_appointment_reminders(v_appt.id);
    v_affected := v_affected + 1;
  END LOOP;

  -- 2. Cancel & release remaining expired online holds
  UPDATE public.booking_payments p
  SET status = 'expired', updated_at = now()
  FROM public.appointments a
  WHERE p.appointment_id = a.id
    AND p.status = 'created'
    AND a.status = 'payment_pending'
    AND a.hold_expires_at <= now()
    AND (p_resource_id IS NULL OR a.resource_id = p_resource_id);

  UPDATE public.appointments
  SET status = 'cancelled',
      payment_status = 'failed',
      hold_expires_at = NULL,
      metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('voice_hold_expired_at', now()),
      updated_at = now()
  WHERE status = 'payment_pending'
    AND hold_expires_at <= now()
    AND (p_resource_id IS NULL OR resource_id = p_resource_id);

  RETURN v_affected;
END;
$$;

CREATE OR REPLACE FUNCTION public.finalize_expired_voice_booking_holds()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_appt public.appointments%rowtype;
  v_auto_confirmed integer := 0;
  v_expired_released jsonb := '[]'::jsonb;
  v_slug text;
BEGIN
  -- Auto-confirm Pay-at-Clinic eligible holds first
  v_auto_confirmed := private.expire_stale_payment_holds(NULL);

  -- Find online-only voice holds cancelled in the last 10 minutes that still need WhatsApp expiry notice
  FOR v_appt IN
    SELECT a.* FROM public.appointments a
    WHERE a.status = 'cancelled'
      AND coalesce(a.metadata->>'voice_hold', 'false') = 'true'
      AND coalesce(a.metadata->>'fallback_pay_at_clinic', 'false') = 'false'
      AND coalesce(a.metadata->>'expiry_notice_sent', 'false') = 'false'
      AND a.updated_at > now() - interval '30 minutes'
    FOR UPDATE SKIP LOCKED
  LOOP
    SELECT slug INTO v_slug FROM public.booking_pages WHERE organization_id = v_appt.organization_id AND active LIMIT 1;

    UPDATE public.appointments
    SET metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('expiry_notice_sent', true)
    WHERE id = v_appt.id;

    v_expired_released := v_expired_released || jsonb_build_array(jsonb_build_object(
      'appointment_id', v_appt.id,
      'organization_id', v_appt.organization_id,
      'customer_name', v_appt.customer_name,
      'customer_phone', v_appt.customer_phone,
      'slug', v_slug
    ));
  END LOOP;

  RETURN jsonb_build_object(
    'auto_confirmed_pay_at_clinic', v_auto_confirmed,
    'expired_released', v_expired_released
  );
END;
$$;

-- 6. Extend patient_feedback & clinic Day+1 config for 100% hybrid reach & per-doctor analytics
ALTER TABLE public.patient_feedback
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'voice',
  ADD COLUMN IF NOT EXISTS doctor_id uuid REFERENCES public.booking_resources(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS care_pass_opened_at_call boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS experience_stage text NOT NULL DEFAULT 'day1';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_patient_feedback_channel') THEN
    ALTER TABLE public.patient_feedback
      ADD CONSTRAINT chk_patient_feedback_channel CHECK (channel IN ('voice', 'whatsapp'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_patient_feedback_org_doctor_created
  ON public.patient_feedback (organization_id, doctor_id, created_at DESC);

ALTER TABLE public.whatsapp_booking_settings
  ADD COLUMN IF NOT EXISTS day1_experience_mode text NOT NULL DEFAULT 'voice_with_wa_fallback',
  ADD COLUMN IF NOT EXISTS skip_blind_day0_reviews boolean NOT NULL DEFAULT true;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_wa_booking_day1_mode') THEN
    ALTER TABLE public.whatsapp_booking_settings
      ADD CONSTRAINT chk_wa_booking_day1_mode CHECK (day1_experience_mode IN ('voice_with_wa_fallback', 'whatsapp_only', 'off'));
  END IF;
END $$;

-- 7. Snap MoM target follow-up date past holidays/schedule exceptions and inactive weekdays
CREATE OR REPLACE FUNCTION public.snap_followup_to_working_day(
  p_organization_id uuid,
  p_resource_id uuid,
  p_target_date date
) RETURNS date
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_offset integer;
  v_cand date;
  v_has_rule boolean;
  v_is_blocked boolean;
BEGIN
  IF p_target_date IS NULL THEN
    RETURN (now() AT TIME ZONE 'Asia/Kolkata')::date + 1;
  END IF;

  FOR v_offset IN 0..30 LOOP
    v_cand := p_target_date + v_offset;

    IF p_resource_id IS NOT NULL THEN
      SELECT exists(
        SELECT 1 FROM public.availability_rules r
        WHERE r.organization_id = p_organization_id
          AND r.resource_id = p_resource_id
          AND r.active
          AND r.weekday = extract(dow FROM v_cand)::int
          AND (r.effective_from IS NULL OR v_cand >= r.effective_from)
          AND (r.effective_to IS NULL OR v_cand <= r.effective_to)
      ) INTO v_has_rule;

      SELECT exists(
        SELECT 1 FROM public.schedule_exceptions e
        WHERE e.organization_id = p_organization_id
          AND e.status = 'active'
          AND (e.resource_id IS NULL OR e.resource_id = p_resource_id)
          AND (e.starts_at AT TIME ZONE 'Asia/Kolkata')::date <= v_cand
          AND ((e.ends_at - interval '1 second') AT TIME ZONE 'Asia/Kolkata')::date >= v_cand
      ) INTO v_is_blocked;

      IF v_has_rule AND NOT v_is_blocked THEN
        RETURN v_cand;
      END IF;
    ELSE
      -- Without specific doctor: skip Sundays (0) and clinic-wide exceptions
      SELECT exists(
        SELECT 1 FROM public.schedule_exceptions e
        WHERE e.organization_id = p_organization_id
          AND e.status = 'active'
          AND e.resource_id IS NULL
          AND (e.starts_at AT TIME ZONE 'Asia/Kolkata')::date <= v_cand
          AND ((e.ends_at - interval '1 second') AT TIME ZONE 'Asia/Kolkata')::date >= v_cand
      ) INTO v_is_blocked;

      IF extract(dow FROM v_cand)::int <> 0 AND NOT v_is_blocked THEN
        RETURN v_cand;
      END IF;
    END IF;
  END LOOP;

  RETURN p_target_date;
END;
$$;

-- Tighten permissions strictly to service_role
REVOKE ALL ON FUNCTION public.create_patient_portal_session(uuid, text, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_patient_portal_session(uuid, text, uuid, text) TO service_role;

REVOKE ALL ON FUNCTION public.exchange_patient_portal_link_v2(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.exchange_patient_portal_link_v2(text, text) TO service_role;

REVOKE ALL ON FUNCTION public.exchange_patient_portal_link(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.exchange_patient_portal_link(text) TO service_role;

REVOKE ALL ON FUNCTION public.request_care_pass_device_otp(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_care_pass_device_otp(text) TO service_role;

REVOKE ALL ON FUNCTION public.verify_care_pass_device_otp(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_care_pass_device_otp(text, text) TO service_role;

REVOKE ALL ON FUNCTION public.mark_care_pass_pwa_installed(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_care_pass_pwa_installed(text) TO service_role;

REVOKE ALL ON FUNCTION public.get_patient_portal(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_patient_portal(text) TO service_role;

REVOKE ALL ON FUNCTION public.create_voice_booking_hold(uuid, uuid, uuid, uuid, text, text, timestamptz, timestamptz, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_voice_booking_hold(uuid, uuid, uuid, uuid, text, text, timestamptz, timestamptz, text, text) TO service_role;

REVOKE ALL ON FUNCTION public.resolve_voice_booking_choice(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_voice_booking_choice(text, text) TO service_role;

REVOKE ALL ON FUNCTION public.finalize_expired_voice_booking_holds() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_expired_voice_booking_holds() TO service_role;

REVOKE ALL ON FUNCTION public.snap_followup_to_working_day(uuid, uuid, date) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.snap_followup_to_working_day(uuid, uuid, date) TO service_role;
