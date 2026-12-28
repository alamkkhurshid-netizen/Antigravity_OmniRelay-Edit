-- ============================================================================
-- Build 1: Care Pass 30-day Booking Links, >=128-bit Short Links (/p/),
-- Direct-OTP Schema Fix, Atomic OTP Attempts, & Payment Status Constraint Fix
-- ============================================================================

-- 1. Allow 'deposit_paid' alongside existing payment statuses
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_payment_status_check;
ALTER TABLE public.appointments ADD CONSTRAINT appointments_payment_status_check
  CHECK (payment_status IN ('not_required', 'pending', 'paid', 'deposit_paid', 'failed', 'refunded', 'partial_refund'));

-- Ensure private OTP challenge table exists cleanly in all environments
CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS private.platform_whatsapp_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose text NOT NULL CHECK (purpose IN ('signup', 'forgot_password', 'patient_direct')),
  phone_digits text NOT NULL,
  email_lower text,
  ip_hash text NOT NULL,
  code_hash text NOT NULL,
  verification_token_hash text,
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0 AND attempt_count <= 5),
  expires_at timestamptz NOT NULL,
  verified_at timestamptz,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Short link hash table (stores only sha256(shortCode) mapped to session_id; zero raw tokens stored)
CREATE TABLE IF NOT EXISTS private.patient_short_links (
  code_hash bytea PRIMARY KEY,
  session_id uuid NOT NULL REFERENCES private.patient_portal_sessions(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patient_profiles(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_short_links_expires
  ON private.patient_short_links (expires_at);

ALTER TABLE private.patient_short_links ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.patient_short_links FROM public, anon, authenticated;
GRANT ALL ON TABLE private.patient_short_links TO service_role;

-- 3. Upgrade create_patient_portal_session:
--    * 30-day TTL (booking summary stays accessible cleanly without premature expiration)
--    * Never revokes older valid booking links when patient creates a new booking
--    * Issues >=128-bit URL-safe short_code stored as sha256(shortCode)
CREATE OR REPLACE FUNCTION public.create_patient_portal_session(
  p_organization_id uuid,
  p_phone text,
  p_conversation_id uuid DEFAULT NULL::uuid,
  p_scope text DEFAULT 'bookings'::text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_patient public.patient_profiles%rowtype;
  v_token text;
  v_short_code text;
  v_session_id uuid;
  v_expires_at timestamptz := now() + interval '30 days';
  v_phone text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_last10 text;
BEGIN
  IF p_scope NOT IN ('bookings', 'records', 'all') THEN
    RAISE EXCEPTION 'Invalid portal scope';
  END IF;
  IF length(v_phone) = 10 THEN
    v_phone := '91' || v_phone;
  ELSIF length(v_phone) = 11 AND left(v_phone, 1) = '0' THEN
    v_phone := '91' || substr(v_phone, 2);
  END IF;
  v_last10 := right(v_phone, 10);
  IF length(v_last10) < 10 THEN
    RETURN jsonb_build_object('found', false);
  END IF;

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
  END, p.updated_at DESC NULLS LAST
  LIMIT 1;

  IF v_patient.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  v_short_code := rtrim(replace(replace(encode(extensions.gen_random_bytes(16), 'base64'), '+', '-'), '/', '_'), '=');

  INSERT INTO private.patient_portal_sessions (
    organization_id, patient_id, conversation_id, token_hash, scope, expires_at
  ) VALUES (
    p_organization_id, v_patient.id, p_conversation_id,
    extensions.digest(convert_to(v_token, 'UTF8'), 'sha256'),
    p_scope, v_expires_at
  )
  RETURNING id INTO v_session_id;

  INSERT INTO private.patient_short_links (
    code_hash, session_id, organization_id, patient_id, expires_at
  ) VALUES (
    extensions.digest(convert_to(v_short_code, 'UTF8'), 'sha256'),
    v_session_id,
    p_organization_id,
    v_patient.id,
    v_expires_at
  );

  RETURN jsonb_build_object(
    'found', true,
    'session_id', v_session_id,
    'token', v_token,
    'short_code', v_short_code,
    'expires_at', v_expires_at,
    'patient_name', v_patient.full_name
  );
END;
$$;

REVOKE ALL ON FUNCTION public.create_patient_portal_session(uuid, text, uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_patient_portal_session(uuid, text, uuid, text) TO service_role;

-- 4. Exchange short_code -> portal access cookie on explicit user POST (never consumes on GET bots)
CREATE OR REPLACE FUNCTION public.exchange_patient_short_link(
  p_short_code text,
  p_device_token text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_link private.patient_short_links%rowtype;
  v_session private.patient_portal_sessions%rowtype;
  v_access_token text;
  v_new_device_token text;
  v_device_trusted boolean := false;
  v_phone text;
  v_masked_phone text := '';
  v_clinic_name text;
  v_slug text;
  v_expires_at timestamptz;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_link
  FROM private.patient_short_links l
  WHERE l.code_hash = extensions.digest(convert_to(coalesce(trim(p_short_code), ''), 'UTF8'), 'sha256')
    AND l.expires_at > now()
  LIMIT 1;

  IF v_link.session_id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This short link is invalid or has expired.');
  END IF;

  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.id = v_link.session_id
    AND s.revoked_at IS NULL
    AND s.expires_at > now()
  FOR UPDATE;

  IF v_session.id IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'This Care Pass session is no longer active.');
  END IF;

  v_expires_at := greatest(v_session.expires_at, now() + interval '30 days');

  IF nullif(trim(coalesce(p_device_token, '')), '') IS NOT NULL THEN
    SELECT true INTO v_device_trusted
    FROM private.patient_portal_devices d
    WHERE d.organization_id = v_session.organization_id
      AND d.patient_id = v_session.patient_id
      AND d.device_token_hash = extensions.digest(convert_to(p_device_token, 'UTF8'), 'sha256')
      AND d.trusted_until > now()
    LIMIT 1;
  END IF;

  -- Booking summary links open cleanly without OTP; PHI links on unverified subsequent devices require OTP
  IF v_session.scope <> 'bookings' AND v_session.consumed_at IS NOT NULL AND NOT coalesce(v_device_trusted, false) THEN
    SELECT p.phone INTO v_phone FROM public.patient_profiles p WHERE p.id = v_session.patient_id;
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
      'ok', true,
      'requires_otp', true,
      'masked_phone', v_masked_phone,
      'clinic_name', coalesce(v_clinic_name, 'Clinic'),
      'booking_slug', v_slug,
      'fallback_phone_last4', CASE WHEN length(v_phone) >= 4 THEN right(v_phone, 4) ELSE '' END
    );
  END IF;

  v_access_token := encode(extensions.gen_random_bytes(32), 'hex');
  IF v_session.scope <> 'bookings' AND NOT coalesce(v_device_trusted, false) THEN
    v_new_device_token := encode(extensions.gen_random_bytes(32), 'hex');
    INSERT INTO private.patient_portal_devices (organization_id, patient_id, device_token_hash, access_token_hash, trusted_until)
    VALUES (
      v_session.organization_id,
      v_session.patient_id,
      extensions.digest(convert_to(v_new_device_token, 'UTF8'), 'sha256'),
      extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256'),
      now() + interval '30 days'
    );
  ELSIF coalesce(v_device_trusted, false) THEN
    UPDATE private.patient_portal_devices
    SET trusted_until = now() + interval '30 days',
        last_used_at = now(),
        access_token_hash = extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256')
    WHERE organization_id = v_session.organization_id
      AND patient_id = v_session.patient_id
      AND device_token_hash = extensions.digest(convert_to(p_device_token, 'UTF8'), 'sha256');
  END IF;

  UPDATE private.patient_portal_sessions
  SET consumed_at = coalesce(consumed_at, now()),
      last_accessed_at = now(),
      expires_at = v_expires_at,
      access_token_hash = extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256')
  WHERE id = v_session.id;

  RETURN jsonb_build_object(
    'ok', true,
    'requires_otp', false,
    'scope', v_session.scope,
    'access_token', v_access_token,
    'device_token', v_new_device_token,
    'expires_at', v_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.exchange_patient_short_link(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.exchange_patient_short_link(text, text) TO service_role;

-- 5. Keep exchange_patient_portal_link_v2 aligned with 30-day policy + booking scope friendliness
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
  v_expires_at timestamptz := now() + interval '30 days';
BEGIN
  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.token_hash = extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256')
    AND s.revoked_at IS NULL
    AND s.expires_at > now()
  FOR UPDATE;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'This Care Pass link is invalid or has expired';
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

  IF v_session.scope <> 'bookings' AND v_session.consumed_at IS NOT NULL AND NOT coalesce(v_device_trusted, false) THEN
    SELECT p.phone INTO v_phone FROM public.patient_profiles p WHERE p.id = v_session.patient_id;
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

  v_access_token := encode(extensions.gen_random_bytes(32), 'hex');
  IF v_session.scope <> 'bookings' AND NOT coalesce(v_device_trusted, false) THEN
    v_new_device_token := encode(extensions.gen_random_bytes(32), 'hex');
    INSERT INTO private.patient_portal_devices (organization_id, patient_id, device_token_hash, access_token_hash, trusted_until)
    VALUES (
      v_session.organization_id,
      v_session.patient_id,
      extensions.digest(convert_to(v_new_device_token, 'UTF8'), 'sha256'),
      extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256'),
      v_expires_at
    );
  ELSIF coalesce(v_device_trusted, false) THEN
    UPDATE private.patient_portal_devices
    SET trusted_until = v_expires_at,
        last_used_at = now(),
        access_token_hash = extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256')
    WHERE organization_id = v_session.organization_id
      AND patient_id = v_session.patient_id
      AND device_token_hash = extensions.digest(convert_to(p_device_token, 'UTF8'), 'sha256');
  END IF;

  UPDATE private.patient_portal_sessions
  SET consumed_at = coalesce(consumed_at, now()),
      last_accessed_at = now(),
      expires_at = greatest(expires_at, v_expires_at),
      access_token_hash = extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256')
  WHERE id = v_session.id;

  RETURN jsonb_build_object(
    'requires_otp', false,
    'access_token', v_access_token,
    'device_token', v_new_device_token,
    'expires_at', greatest(v_session.expires_at, v_expires_at)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.exchange_patient_portal_link_v2(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.exchange_patient_portal_link_v2(text, text) TO service_role;

-- 6. Fix revoke_patient_portal_session to ALSO revoke device trust rows cleanly
CREATE OR REPLACE FUNCTION public.revoke_patient_portal_session(p_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tok_hash bytea := extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256');
  v_session private.patient_portal_sessions%rowtype;
BEGIN
  UPDATE private.patient_portal_sessions
  SET revoked_at = now()
  WHERE (access_token_hash = v_tok_hash OR token_hash = v_tok_hash)
    AND revoked_at IS NULL
  RETURNING * INTO v_session;

  IF v_session.id IS NOT NULL THEN
    DELETE FROM private.patient_portal_devices
    WHERE organization_id = v_session.organization_id
      AND patient_id = v_session.patient_id
      AND access_token_hash = v_tok_hash;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.revoke_patient_portal_session(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.revoke_patient_portal_session(text) TO service_role;

-- 7. Fix get_patient_portal: verify session matched directly by access_token_hash + return device_trusted
CREATE OR REPLACE FUNCTION public.get_patient_portal(p_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_session private.patient_portal_sessions%rowtype;
  v_device private.patient_portal_devices%rowtype;
  v_tok_hash bytea := extensions.digest(convert_to(coalesce(p_token, ''), 'UTF8'), 'sha256');
  v_result jsonb;
  v_primary_doctor text;
  v_has_post_visit boolean := false;
  v_booking_slug text;
  v_device_trusted boolean := false;
BEGIN
  -- 1. Check direct session match first (never bypass revoked sessions!)
  SELECT * INTO v_session
  FROM private.patient_portal_sessions s
  WHERE s.access_token_hash = v_tok_hash
    AND s.revoked_at IS NULL
    AND s.consumed_at IS NOT NULL
    AND s.expires_at > now()
  LIMIT 1;

  IF v_session.id IS NOT NULL THEN
    SELECT exists(
      SELECT 1 FROM private.patient_portal_devices d
      WHERE d.organization_id = v_session.organization_id
        AND d.patient_id = v_session.patient_id
        AND d.access_token_hash = v_tok_hash
        AND d.trusted_until > now()
    ) INTO v_device_trusted;
  ELSE
    SELECT * INTO v_device
    FROM private.patient_portal_devices d
    WHERE d.access_token_hash = v_tok_hash AND d.trusted_until > now()
    LIMIT 1;
    IF v_device.id IS NOT NULL THEN
      SELECT * INTO v_session
      FROM private.patient_portal_sessions s
      WHERE s.organization_id = v_device.organization_id
        AND s.patient_id = v_device.patient_id
        AND s.revoked_at IS NULL
        AND s.expires_at > now()
      ORDER BY s.last_accessed_at DESC NULLS LAST, s.created_at DESC
      LIMIT 1;
      v_device_trusted := (v_session.id IS NOT NULL);
    END IF;
  END IF;

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'This secure session is invalid or has expired';
  END IF;

  UPDATE private.patient_portal_sessions SET last_accessed_at = now() WHERE id = v_session.id;

  SELECT r.name INTO v_primary_doctor
  FROM public.appointments a
  JOIN public.booking_resources r ON r.id = a.resource_id
  WHERE a.organization_id = v_session.organization_id AND a.patient_id = v_session.patient_id
  ORDER BY a.starts_at DESC LIMIT 1;

  SELECT slug INTO v_booking_slug
  FROM public.booking_pages
  WHERE organization_id = v_session.organization_id AND active
  LIMIT 1;

  SELECT (
    EXISTS(SELECT 1 FROM public.appointments a WHERE a.organization_id = v_session.organization_id AND a.patient_id = v_session.patient_id AND a.status = 'completed')
    OR EXISTS(SELECT 1 FROM public.patient_encounters e WHERE e.organization_id = v_session.organization_id AND e.patient_id = v_session.patient_id)
    OR EXISTS(SELECT 1 FROM public.prescriptions rx WHERE rx.organization_id = v_session.organization_id AND rx.patient_id = v_session.patient_id AND rx.status = 'issued')
  ) INTO v_has_post_visit;

  SELECT jsonb_build_object(
    'scope', v_session.scope,
    'device_trusted', v_device_trusted,
    'expires_at', v_session.expires_at,
    'care_pass_stage', CASE WHEN v_has_post_visit THEN 'active_care_pass' ELSE 'pre_visit' END,
    'pwa_installed_at', v_session.pwa_installed_at,
    'booking_slug', v_booking_slug,
    'patient', jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'age', p.age, 'locality', p.locality, 'pincode', p.pincode, 'phone', p.phone,
      'primary_doctor_name', v_primary_doctor,
      'health_concern', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted THEN p.health_concern ELSE NULL END,
      'patient_summary', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted THEN p.patient_summary ELSE NULL END,
      'care_communications_consent', p.care_communications_consent,
      'marketing_consent', p.marketing_consent
    ),
    'organization', jsonb_build_object(
      'id', o.id, 'name', o.name, 'category', o.category, 'primary_phone', op.primary_phone,
      'whatsapp_number', coalesce(cc.display_address, op.primary_phone)
    ),
    'appointments', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id, 'starts_at', a.starts_at, 'ends_at', a.ends_at, 'status', a.status,
        'payment_status', a.payment_status, 'follow_up_at', a.follow_up_at,
        'follow_up_note', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted THEN a.follow_up_note ELSE NULL END,
        'service_name', s.name, 'location_name', l.name, 'location_address', l.address,
        'google_maps_url', coalesce(l.google_maps_url, l.google_review_url),
        'resource_name', r.name, 'token_number', q.token_number, 'queue_status', q.queue_status
      ) ORDER BY a.starts_at DESC)
      FROM public.appointments a
      LEFT JOIN public.organization_services s ON s.id = a.service_id
      LEFT JOIN public.business_locations l ON l.id = a.location_id
      LEFT JOIN public.booking_resources r ON r.id = a.resource_id
      LEFT JOIN public.appointment_queue_entries q ON q.appointment_id = a.id
      WHERE a.organization_id = v_session.organization_id AND a.patient_id = v_session.patient_id
    ), '[]'::jsonb),
    'care_tasks', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', t.id, 'title', t.title, 'instructions', t.instructions, 'task_type', t.task_type,
        'frequency_per_day', t.frequency_per_day, 'next_due_at', t.next_due_at, 'status', t.status
      ) ORDER BY t.next_due_at NULLS LAST, t.created_at DESC)
      FROM public.patient_care_tasks t
      WHERE t.organization_id = v_session.organization_id AND t.patient_id = v_session.patient_id AND t.status = 'active'
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'visits', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', e.id, 'visit_type', e.visit_type, 'patient_summary', e.patient_summary,
        'doctor_note_for_patient', e.doctor_note_for_patient, 'created_at', e.created_at
      ) ORDER BY e.created_at DESC)
      FROM public.patient_encounters e
      WHERE e.organization_id = v_session.organization_id AND e.patient_id = v_session.patient_id
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'documents', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', d.id, 'document_type', d.document_type, 'title', d.title, 'summary', d.summary,
        'approved_at', d.approved_at, 'created_at', d.created_at
      ) ORDER BY d.created_at DESC)
      FROM public.patient_documents d
      WHERE d.organization_id = v_session.organization_id AND d.patient_id = v_session.patient_id AND d.patient_visible
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'prescriptions', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', rx.id, 'rx_number', rx.rx_number, 'doctor_name', rx.doctor_name,
        'doctor_qualification', rx.doctor_qualification, 'diagnosis', rx.diagnosis,
        'patient_summary', rx.patient_summary, 'follow_up_notes', rx.follow_up_notes,
        'follow_up_days', rx.follow_up_days, 'issued_at', rx.issued_at,
        'items', coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'medicine_name', it.medicine_name, 'dosage_text', it.dosage_text,
            'frequency_text', it.frequency_text, 'duration_days', it.duration_days,
            'timing_instruction', it.timing_instruction
          ) ORDER BY it.sort_order)
          FROM public.prescription_items it WHERE it.prescription_id = rx.id
        ), '[]'::jsonb)
      ) ORDER BY rx.issued_at DESC NULLS LAST, rx.created_at DESC)
      FROM public.prescriptions rx
      WHERE rx.organization_id = v_session.organization_id AND rx.patient_id = v_session.patient_id AND rx.status = 'issued'
    ), '[]'::jsonb) ELSE '[]'::jsonb END
  ) INTO v_result
  FROM public.patient_profiles p
  JOIN public.organizations o ON o.id = v_session.organization_id
  LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
  LEFT JOIN public.channel_connections cc ON cc.organization_id = o.id AND cc.channel = 'whatsapp' AND cc.status IN ('live', 'connected')
  WHERE p.id = v_session.patient_id AND p.organization_id = v_session.organization_id;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_patient_portal(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_patient_portal(text) TO service_role;

-- 8. Fix find_patient_direct_care_pass: uses real schema columns & returns exchanged cookie tokens
CREATE OR REPLACE FUNCTION public.find_patient_direct_care_pass(p_phone_digits text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_digits text := regexp_replace(coalesce(p_phone_digits, ''), '\D', '', 'g');
  v_last10 text;
  v_org_id uuid;
  v_patient_id uuid;
  v_portal_session jsonb;
  v_raw_token text;
  v_session_id uuid;
  v_access_token text;
  v_device_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_expires_at timestamptz := now() + interval '30 days';
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

  IF length(v_digits) = 10 THEN
    v_digits := '91' || v_digits;
  ELSIF length(v_digits) = 11 AND left(v_digits, 1) = '0' THEN
    v_digits := '91' || substr(v_digits, 2);
  END IF;
  v_last10 := right(v_digits, 10);

  IF length(v_last10) < 10 THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  -- Prefer latest active portal session via patient_profiles join, then profiles, then appointments
  SELECT s.organization_id, s.patient_id INTO v_org_id, v_patient_id
  FROM private.patient_portal_sessions s
  JOIN public.patient_profiles pp ON pp.id = s.patient_id AND pp.organization_id = s.organization_id
  WHERE s.revoked_at IS NULL
    AND (
      right(regexp_replace(coalesce(pp.phone, ''), '\D', '', 'g'), 10) = v_last10
      OR right(regexp_replace(coalesce(pp.primary_contact_phone, ''), '\D', '', 'g'), 10) = v_last10
    )
  ORDER BY s.created_at DESC
  LIMIT 1;

  IF v_org_id IS NULL THEN
    SELECT pp.organization_id, pp.id INTO v_org_id, v_patient_id
    FROM public.patient_profiles pp
    WHERE right(regexp_replace(coalesce(pp.phone, ''), '\D', '', 'g'), 10) = v_last10
       OR right(regexp_replace(coalesce(pp.primary_contact_phone, ''), '\D', '', 'g'), 10) = v_last10
    ORDER BY pp.updated_at DESC NULLS LAST, pp.created_at DESC
    LIMIT 1;
  END IF;

  IF v_org_id IS NULL THEN
    SELECT a.organization_id, a.patient_id INTO v_org_id, v_patient_id
    FROM public.appointments a
    WHERE right(regexp_replace(coalesce(a.customer_phone, ''), '\D', '', 'g'), 10) = v_last10
    ORDER BY a.created_at DESC
    LIMIT 1;
  END IF;

  IF v_org_id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT public.create_patient_portal_session(v_org_id, v_digits, NULL, 'all')
  INTO v_portal_session;

  v_raw_token := v_portal_session ->> 'token';
  v_session_id := (v_portal_session ->> 'session_id')::uuid;
  IF coalesce(v_raw_token, '') = '' OR v_session_id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  v_access_token := encode(extensions.gen_random_bytes(32), 'hex');

  SELECT s.patient_id INTO v_patient_id
  FROM private.patient_portal_sessions s
  WHERE s.id = v_session_id;

  INSERT INTO private.patient_portal_devices (
    organization_id, patient_id, device_token_hash, access_token_hash, trusted_until
  ) VALUES (
    v_org_id,
    v_patient_id,
    extensions.digest(convert_to(v_device_token, 'UTF8'), 'sha256'),
    extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256'),
    v_expires_at
  );

  UPDATE private.patient_portal_sessions
  SET consumed_at = now(),
      last_accessed_at = now(),
      access_token_hash = extensions.digest(convert_to(v_access_token, 'UTF8'), 'sha256')
  WHERE id = v_session_id;

  RETURN jsonb_build_object(
    'found', true,
    'organization_id', v_org_id,
    'token', v_access_token,
    'device_token', v_device_token,
    'expires_at', v_expires_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.find_patient_direct_care_pass(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_patient_direct_care_pass(text) TO service_role;

-- 9. Atomic OTP failure attempt counter
CREATE OR REPLACE FUNCTION public.record_platform_otp_failed_attempt(p_challenge_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

  UPDATE private.platform_whatsapp_otp_challenges
  SET attempt_count = attempt_count + 1
  WHERE id = p_challenge_id
    AND attempt_count < 5
  RETURNING attempt_count INTO v_count;

  RETURN coalesce(v_count, 5);
END;
$$;

REVOKE ALL ON FUNCTION public.record_platform_otp_failed_attempt(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_platform_otp_failed_attempt(uuid) TO service_role;

-- 10. Update book_express_slot: use 'bookings' Care Pass scope (with 30d non-revoking session) + return branch_id & care_pass_short_code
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
$fn$;

REVOKE ALL ON FUNCTION public.book_express_slot(uuid, uuid, uuid, uuid, uuid, timestamptz, text, text, integer, text, text, uuid, boolean, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.book_express_slot(uuid, uuid, uuid, uuid, uuid, timestamptz, text, text, integer, text, text, uuid, boolean, text) TO service_role;

-- 11. Update confirm_public_payment_by_webhook: use 'bookings' Care Pass scope + return branch_id & care_pass_short_code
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
  v_care_res jsonb;
  v_care_token text;
  v_care_short_code text;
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
    'bookings'
  );
  v_care_token := v_care_res->>'token';
  v_care_short_code := v_care_res->>'short_code';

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
    'branch_id', coalesce(v_branch.id, v_appt.location_id),
    'branch_name', v_branch.name,
    'branch_address', nullif(v_branch_addr, ''),
    'google_maps_url', v_maps_url,
    'care_pass_token', v_care_token,
    'care_pass_short_code', v_care_short_code
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.confirm_public_payment_by_webhook(text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_public_payment_by_webhook(text, text, text) TO service_role;
