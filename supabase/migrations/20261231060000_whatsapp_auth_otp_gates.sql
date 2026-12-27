-- ============================================================================
-- Platform WhatsApp OTP Gates (synthycon_auth_otp from +91 93304 83304)
-- Covers Signup, Forgot Password Step 1, and Patient CarePass Direct Re-Entry
-- ============================================================================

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

CREATE INDEX IF NOT EXISTS idx_platform_wa_otp_phone_created
  ON private.platform_whatsapp_otp_challenges (purpose, phone_digits, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_platform_wa_otp_ip_created
  ON private.platform_whatsapp_otp_challenges (ip_hash, created_at DESC);

ALTER TABLE private.platform_whatsapp_otp_challenges ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE private.platform_whatsapp_otp_challenges FROM public, anon, authenticated;
GRANT ALL ON TABLE private.platform_whatsapp_otp_challenges TO service_role;

CREATE OR REPLACE FUNCTION public.resolve_account_recovery_phone(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email text := lower(trim(coalesce(p_email, '')));
  v_user record;
  v_raw_phone text;
  v_digits text;
  v_masked text;
BEGIN
  IF v_email = '' THEN
    RETURN jsonb_build_object('found', false, 'has_phone', false);
  END IF;

  SELECT
    u.id,
    u.email,
    coalesce(nullif(u.phone, ''), nullif(u.raw_user_meta_data ->> 'phone', '')) AS user_phone
  INTO v_user
  FROM auth.users u
  WHERE lower(u.email) = v_email
  ORDER BY u.created_at ASC
  LIMIT 1;

  IF v_user.id IS NULL THEN
    RETURN jsonb_build_object('found', false, 'has_phone', false);
  END IF;

  v_raw_phone := v_user.user_phone;

  IF coalesce(v_raw_phone, '') = '' THEN
    SELECT bl.phone INTO v_raw_phone
    FROM public.organization_members om
    JOIN public.business_locations bl ON bl.organization_id = om.organization_id
    WHERE om.user_id = v_user.id
      AND coalesce(bl.phone, '') <> ''
    ORDER BY om.created_at ASC, bl.created_at ASC
    LIMIT 1;
  END IF;

  v_digits := regexp_replace(coalesce(v_raw_phone, ''), '\D', '', 'g');
  IF length(v_digits) = 10 THEN
    v_digits := '91' || v_digits;
  ELSIF length(v_digits) = 11 AND left(v_digits, 1) = '0' THEN
    v_digits := '91' || substr(v_digits, 2);
  END IF;

  IF length(v_digits) < 11 THEN
    RETURN jsonb_build_object('found', true, 'has_phone', false, 'user_id', v_user.id);
  END IF;

  v_masked := '+' || left(v_digits, 2) || ' ' || substr(v_digits, 3, 2) || '••••' || right(v_digits, 4);

  RETURN jsonb_build_object(
    'found', true,
    'has_phone', true,
    'user_id', v_user.id,
    'phone_digits', v_digits,
    'masked_phone', v_masked
  );
END;
$$;

REVOKE ALL ON FUNCTION public.resolve_account_recovery_phone(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_account_recovery_phone(text) TO service_role;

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
  v_portal_session jsonb;
  v_token text;
  v_device_token text := encode(extensions.gen_random_bytes(32), 'hex');
  v_session_row private.patient_portal_sessions%rowtype;
BEGIN
  IF length(v_digits) = 10 THEN
    v_digits := '91' || v_digits;
  ELSIF length(v_digits) = 11 AND left(v_digits, 1) = '0' THEN
    v_digits := '91' || substr(v_digits, 2);
  END IF;
  v_last10 := right(v_digits, 10);

  IF length(v_last10) < 10 THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  -- Prefer most recent portal session phone, then patient_profiles, then appointments
  SELECT s.organization_id INTO v_org_id
  FROM private.patient_portal_sessions s
  WHERE s.revoked_at IS NULL
    AND right(regexp_replace(coalesce(s.phone, ''), '\D', '', 'g'), 10) = v_last10
  ORDER BY s.created_at DESC
  LIMIT 1;

  IF v_org_id IS NULL THEN
    SELECT pp.organization_id INTO v_org_id
    FROM public.patient_profiles pp
    WHERE right(regexp_replace(coalesce(pp.phone, ''), '\D', '', 'g'), 10) = v_last10
       OR right(regexp_replace(coalesce(pp.primary_contact_phone, ''), '\D', '', 'g'), 10) = v_last10
    ORDER BY pp.updated_at DESC NULLS LAST, pp.created_at DESC
    LIMIT 1;
  END IF;

  IF v_org_id IS NULL THEN
    SELECT a.organization_id INTO v_org_id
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

  v_token := v_portal_session ->> 'token';
  IF coalesce(v_token, '') = '' THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT * INTO v_session_row
  FROM private.patient_portal_sessions
  WHERE access_token_hash = extensions.digest(v_token, 'sha256');

  IF v_session_row.id IS NOT NULL AND EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'private' AND table_name = 'patient_portal_devices'
  ) THEN
    INSERT INTO private.patient_portal_devices (
      access_token_hash,
      device_token_hash,
      last_used_at
    ) VALUES (
      v_session_row.access_token_hash,
      extensions.digest(v_device_token, 'sha256'),
      now()
    )
    ON CONFLICT DO NOTHING;

    UPDATE private.patient_portal_sessions
    SET device_token_hash = extensions.digest(v_device_token, 'sha256'),
        device_verified_at = now()
    WHERE id = v_session_row.id;
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'organization_id', v_org_id,
    'token', v_token,
    'device_token', v_device_token
  );
END;
$$;

REVOKE ALL ON FUNCTION public.find_patient_direct_care_pass(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.find_patient_direct_care_pass(text) TO service_role;
