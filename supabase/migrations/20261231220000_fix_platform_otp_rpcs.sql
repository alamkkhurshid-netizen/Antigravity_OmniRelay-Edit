-- ============================================================================
-- Move platform_whatsapp_otp_challenges reads/writes behind SECURITY DEFINER
-- public RPCs (service_role only) so PostgREST does not require exposing
-- the `private` schema in hosted Supabase.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.create_platform_otp_challenge(
  p_challenge_id uuid,
  p_purpose text,
  p_phone_digits text,
  p_email_lower text,
  p_ip_hash text,
  p_code_hash text,
  p_expires_at timestamptz
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_recent_phone_id uuid;
  v_recent_ip_count integer := 0;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

  IF p_purpose NOT IN ('signup', 'forgot_password', 'patient_direct') THEN
    RETURN jsonb_build_object('ok', false, 'status', 400, 'error', 'Invalid OTP purpose.');
  END IF;

  SELECT id INTO v_recent_phone_id
  FROM private.platform_whatsapp_otp_challenges
  WHERE purpose = p_purpose
    AND phone_digits = p_phone_digits
    AND created_at >= now() - interval '60 seconds'
  LIMIT 1;

  IF v_recent_phone_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'ok', false,
      'status', 429,
      'error', 'Please wait 60 seconds before requesting another WhatsApp OTP.'
    );
  END IF;

  SELECT count(*)::integer INTO v_recent_ip_count
  FROM private.platform_whatsapp_otp_challenges
  WHERE ip_hash = p_ip_hash
    AND created_at >= now() - interval '15 minutes';

  IF v_recent_ip_count >= 8 THEN
    RETURN jsonb_build_object(
      'ok', false,
      'status', 429,
      'error', 'Too many OTP requests from this network. Please retry after 15 minutes.'
    );
  END IF;

  INSERT INTO private.platform_whatsapp_otp_challenges (
    id, purpose, phone_digits, email_lower, ip_hash, code_hash, expires_at
  ) VALUES (
    p_challenge_id,
    p_purpose,
    p_phone_digits,
    nullif(lower(trim(coalesce(p_email_lower, ''))), ''),
    p_ip_hash,
    p_code_hash,
    p_expires_at
  );

  RETURN jsonb_build_object('ok', true, 'challenge_id', p_challenge_id);
END;
$$;

REVOKE ALL ON FUNCTION public.create_platform_otp_challenge(uuid, text, text, text, text, text, timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_platform_otp_challenge(uuid, text, text, text, text, text, timestamptz) TO service_role;

CREATE OR REPLACE FUNCTION public.get_platform_otp_challenge(
  p_challenge_id uuid,
  p_purpose text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row private.platform_whatsapp_otp_challenges%rowtype;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_row
  FROM private.platform_whatsapp_otp_challenges
  WHERE id = p_challenge_id
    AND purpose = p_purpose
  LIMIT 1;

  IF v_row.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  RETURN jsonb_build_object(
    'found', true,
    'id', v_row.id,
    'purpose', v_row.purpose,
    'phone_digits', v_row.phone_digits,
    'email_lower', v_row.email_lower,
    'code_hash', v_row.code_hash,
    'verification_token_hash', v_row.verification_token_hash,
    'attempt_count', v_row.attempt_count,
    'expires_at', v_row.expires_at,
    'verified_at', v_row.verified_at,
    'consumed_at', v_row.consumed_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_platform_otp_challenge(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_platform_otp_challenge(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.mark_platform_otp_verified(
  p_challenge_id uuid,
  p_verification_token_hash text
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

  UPDATE private.platform_whatsapp_otp_challenges
  SET verified_at = now(),
      verification_token_hash = p_verification_token_hash
  WHERE id = p_challenge_id
    AND consumed_at IS NULL
    AND expires_at > now();

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_platform_otp_verified(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_platform_otp_verified(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_platform_otp_challenge(
  p_challenge_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row private.platform_whatsapp_otp_challenges%rowtype;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

  UPDATE private.platform_whatsapp_otp_challenges
  SET consumed_at = now()
  WHERE id = p_challenge_id
    AND consumed_at IS NULL
    AND verified_at IS NOT NULL
    AND expires_at > now()
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RETURN jsonb_build_object('consumed', false);
  END IF;

  RETURN jsonb_build_object(
    'consumed', true,
    'phone_digits', v_row.phone_digits,
    'email_lower', v_row.email_lower
  );
END;
$$;

REVOKE ALL ON FUNCTION public.consume_platform_otp_challenge(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_platform_otp_challenge(uuid) TO service_role;
