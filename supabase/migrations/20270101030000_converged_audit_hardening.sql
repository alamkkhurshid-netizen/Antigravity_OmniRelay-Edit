-- Converged 2-Auditor Hardening Migration (Batches 1, 2, 3)
-- 1. Morning brief dedup & attempt timestamps on organizations (avoids operational_events severity CHECK failure + cron starvation)
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS last_morning_brief_date text,
  ADD COLUMN IF NOT EXISTS last_morning_brief_attempt_at timestamptz;

-- 2. Atomic patient self-cancellation RPC (used by Care Pass workspace & outbound voice reminder cancels)
--    - Enforces starts_at > now() (blocks cancelling/refunding past appointments)
--    - Enforces 4-hour cutoff for online-paid bookings via omnirelay.cancel_actor = 'patient'
--    - Allows rescheduling anytime (reschedule path does not invoke status = 'cancelled')
--    - Atomically transitions status + cancels reminders + releases immunizations & followups + logs appointment_events
CREATE OR REPLACE FUNCTION public.patient_cancel_appointment_atomic(
  p_organization_id uuid,
  p_appointment_id uuid,
  p_actor_type text DEFAULT 'patient_portal',
  p_source text DEFAULT 'care_pass',
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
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

  IF v_appt.status NOT IN ('pending', 'payment_pending', 'confirmed', 'rescheduling_required') THEN
    RETURN jsonb_build_object('ok', false, 'cancelled', false, 'reason', 'invalid_status');
  END IF;

  IF v_appt.starts_at <= v_now THEN
    RETURN jsonb_build_object('ok', false, 'cancelled', false, 'reason', 'past_appointment');
  END IF;

  -- Marks actor as patient so private.enforce_booking_cancel_policy enforces the 4-hr online-paid cutoff
  -- and private.prepare_booking_refund_on_cancel records initiated_by = 'patient'
  PERFORM set_config('omnirelay.cancel_actor', 'patient', true);

  UPDATE public.appointments
  SET status = 'cancelled',
      notes = CASE
        WHEN p_note IS NOT NULL AND btrim(p_note) <> '' THEN p_note
        ELSE notes
      END,
      updated_at = v_now
  WHERE id = v_appt.id;

  UPDATE public.reminder_events
  SET status = 'cancelled',
      updated_at = v_now
  WHERE appointment_id = v_appt.id
    AND status IN ('scheduled', 'processing');

  UPDATE public.immunization_records
  SET status = 'due',
      booking_appointment_id = NULL,
      updated_at = v_now
  WHERE booking_appointment_id = v_appt.id
    AND status = 'scheduled';

  UPDATE public.patient_followups
  SET status = 'pending',
      appointment_id = NULL,
      updated_at = v_now
  WHERE appointment_id = v_appt.id
    AND status = 'booked';

  INSERT INTO public.appointment_events (
    organization_id,
    appointment_id,
    event_type,
    actor_type,
    details
  ) VALUES (
    v_appt.organization_id,
    v_appt.id,
    'cancelled',
    coalesce(nullif(btrim(p_actor_type), ''), 'patient_portal'),
    jsonb_build_object('source', coalesce(nullif(btrim(p_source), ''), 'care_pass'))
  );

  RETURN jsonb_build_object(
    'ok', true,
    'cancelled', true,
    'appointment_id', v_appt.id,
    'organization_id', v_appt.organization_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.patient_cancel_appointment_atomic(uuid, uuid, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.patient_cancel_appointment_atomic(uuid, uuid, text, text, text) TO service_role;

-- 3. Fix pre-existing non-existent public.organization_members reference in OTP lookup helper
CREATE OR REPLACE FUNCTION public.resolve_user_phone_for_email(p_email text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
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
    FROM public.agents ag
    JOIN public.business_locations bl ON bl.organization_id = ag.organization_id
    WHERE ag.user_id = v_user.id
      AND ag.ai = false
      AND coalesce(ag.extra->>'status', 'active') <> 'inactive'
      AND coalesce(bl.phone, '') <> ''
    ORDER BY ag.created_at ASC, bl.created_at ASC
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

REVOKE ALL ON FUNCTION public.resolve_user_phone_for_email(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.resolve_user_phone_for_email(text) TO service_role;

-- 4. DB-backed Doctor Claim OTP challenges (replaces stateless HMAC-only OTP to block brute force & bombing)
CREATE TABLE IF NOT EXISTS public.doctor_claim_otp_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  doctor_id uuid NOT NULL REFERENCES public.network_doctors(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  reg_code text NOT NULL,
  otp_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_doctor_claim_otp_lookup
  ON public.doctor_claim_otp_challenges (user_id, reg_code, created_at DESC);

ALTER TABLE public.doctor_claim_otp_challenges ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.doctor_claim_otp_challenges FROM public, anon, authenticated;
GRANT ALL ON TABLE public.doctor_claim_otp_challenges TO service_role;

-- 5. Allow atomic 'processing' claim state on review_requests to prevent duplicate WA/Email sends under concurrency
ALTER TABLE public.review_requests DROP CONSTRAINT IF EXISTS review_requests_status_check;
ALTER TABLE public.review_requests ADD CONSTRAINT review_requests_status_check
  CHECK (status IN ('queued', 'processing', 'sent', 'clicked', 'feedback_submitted', 'skipped', 'failed'));
