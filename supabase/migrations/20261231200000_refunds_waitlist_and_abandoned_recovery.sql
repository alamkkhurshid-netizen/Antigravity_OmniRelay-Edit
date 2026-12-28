-- ============================================================================
-- Build 3: 4-Hr Paid Cancellation Cutoff, Idempotent Auto-Refunds,
-- E.164 Normalized Cancel Guards, Waitlist Opt-Out Respect & Abandoned Recovery
-- ============================================================================

-- 1. Tighten booking_payments client privileges (server / RPC service_role only)
REVOKE INSERT, UPDATE, DELETE ON public.booking_payments FROM authenticated;

DO $$
DECLARE
  v_con text;
BEGIN
  FOR v_con IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.booking_payments'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%status%'
  LOOP
    EXECUTE format('ALTER TABLE public.booking_payments DROP CONSTRAINT %I', v_con);
  END LOOP;
END $$;

ALTER TABLE public.booking_payments
  ADD CONSTRAINT booking_payments_status_check
  CHECK (status IN ('created', 'authorized', 'paid', 'refund_pending', 'failed', 'expired', 'refunded', 'partially_refunded'));

-- 2. Create idempotent booking_refunds ledger (1 refund row per booking_payment_id)
CREATE TABLE IF NOT EXISTS public.booking_refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  booking_payment_id uuid NOT NULL UNIQUE REFERENCES public.booking_payments(id) ON DELETE CASCADE,
  provider text NOT NULL DEFAULT 'cashfree',
  provider_refund_id text,
  amount_paise integer NOT NULL CHECK (amount_paise > 0),
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'succeeded', 'failed', 'manual_desk_required')),
  failure_reason text,
  initiated_by text NOT NULL DEFAULT 'patient',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_booking_refunds_org_status
  ON public.booking_refunds (organization_id, status, created_at DESC);

ALTER TABLE public.booking_refunds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.booking_refunds FROM public, anon, authenticated;
GRANT SELECT ON TABLE public.booking_refunds TO authenticated;
GRANT ALL ON TABLE public.booking_refunds TO service_role;

DROP POLICY IF EXISTS "members read booking refunds" ON public.booking_refunds;
CREATE POLICY "members read booking refunds" ON public.booking_refunds
  FOR SELECT TO authenticated
  USING (private.is_organization_member(organization_id, 'member'));

-- 3. Add 'voice' channel support to communication_opt_outs
DO $$
DECLARE
  v_con text;
BEGIN
  FOR v_con IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.communication_opt_outs'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%channel%'
  LOOP
    EXECUTE format('ALTER TABLE public.communication_opt_outs DROP CONSTRAINT %I', v_con);
  END LOOP;
END $$;

ALTER TABLE public.communication_opt_outs
  ADD CONSTRAINT communication_opt_outs_channel_check
  CHECK (channel IN ('whatsapp', 'email', 'sms', 'voice'));

-- 4. Track abandoned WhatsApp booking recovery stages
ALTER TABLE public.whatsapp_booking_sessions
  ADD COLUMN IF NOT EXISTS abandoned_followup_stage smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS abandoned_followup_at timestamptz,
  ADD COLUMN IF NOT EXISTS abandoned_voice_attempted_at timestamptz,
  ADD COLUMN IF NOT EXISTS abandoned_recovered_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_wa_booking_sessions_abandoned
  ON public.whatsapp_booking_sessions (organization_id, state, abandoned_followup_stage, updated_at)
  WHERE state IN ('location', 'express_date', 'solo_date', 'department', 'express_doctor', 'quick_name', 'payment');

-- 5. Enforce 4-hr cutoff on patient self-cancellation of online-paid bookings & create refund records atomically
CREATE OR REPLACE FUNCTION private.enforce_booking_cancel_policy()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_is_paid boolean := false;
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
    IF current_setting('omnirelay.cancel_actor', true) = 'patient' THEN
      SELECT (
        NEW.payment_status IN ('paid', 'deposit_paid')
        OR EXISTS (
          SELECT 1 FROM public.booking_payments bp
          WHERE bp.appointment_id = NEW.id AND bp.status IN ('paid', 'refund_pending')
        )
      ) INTO v_is_paid;

      IF v_is_paid AND OLD.starts_at < now() + interval '4 hours' THEN
        RAISE EXCEPTION 'Online-paid appointments can only be auto-cancelled up to 4 hours before the scheduled slot. Please contact clinic desk.'
          USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_booking_cancel_policy ON public.appointments;
CREATE TRIGGER trg_enforce_booking_cancel_policy
  BEFORE UPDATE OF status ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_booking_cancel_policy();

CREATE OR REPLACE FUNCTION private.prepare_booking_refund_on_cancel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_pay public.booking_payments%rowtype;
  v_actor text := coalesce(nullif(current_setting('omnirelay.cancel_actor', true), ''), 'staff');
BEGIN
  IF NEW.status = 'cancelled' AND OLD.status IS DISTINCT FROM 'cancelled' THEN
    SELECT * INTO v_pay
    FROM public.booking_payments bp
    WHERE bp.appointment_id = NEW.id
      AND bp.status = 'paid'
    FOR UPDATE;

    IF v_pay.id IS NOT NULL THEN
      INSERT INTO public.booking_refunds (
        organization_id, appointment_id, booking_payment_id,
        provider, amount_paise, status, initiated_by
      ) VALUES (
        NEW.organization_id, NEW.id, v_pay.id,
        v_pay.provider, v_pay.amount_paise, 'pending', v_actor
      ) ON CONFLICT (booking_payment_id) DO NOTHING;

      UPDATE public.booking_payments
      SET status = 'refund_pending',
          updated_at = now()
      WHERE id = v_pay.id AND status = 'paid';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prepare_booking_refund_on_cancel ON public.appointments;
CREATE TRIGGER trg_prepare_booking_refund_on_cancel
  AFTER UPDATE OF status ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION private.prepare_booking_refund_on_cancel();

-- 6. Upgrade manage_whatsapp_appointment with E.164 normalization, 4-hr cutoff & refund metadata
CREATE OR REPLACE FUNCTION public.manage_whatsapp_appointment(
  p_organization_id uuid,
  p_conversation_id uuid,
  p_contact_address text,
  p_appointment_id uuid,
  p_action text,
  p_starts_at timestamptz DEFAULT null
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  a public.appointments%rowtype;
  contact_norm text := private.normalize_phone_identity(p_contact_address);
  contact_last10 text;
  duration_mins integer;
  buffer_mins integer;
  tz text;
  local_start timestamp;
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
    AND status IN ('pending', 'confirmed', 'rescheduling_required')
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

  IF p_starts_at IS NULL OR p_starts_at <= now() THEN
    RAISE EXCEPTION 'Choose a future appointment time';
  END IF;

  SELECT duration_minutes, buffer_minutes INTO duration_mins, buffer_mins
  FROM public.organization_services WHERE id = a.service_id AND active AND booking_enabled;
  SELECT timezone INTO tz FROM public.booking_resources WHERE id = a.resource_id AND active;
  local_start := p_starts_at AT TIME ZONE coalesce(tz, 'Asia/Kolkata');

  SELECT * INTO availability FROM public.availability_rules
  WHERE organization_id = a.organization_id
    AND resource_id = a.resource_id
    AND active
    AND weekday = extract(dow FROM local_start)::integer
    AND (location_id = a.location_id OR location_id IS NULL)
  ORDER BY location_id NULLS LAST
  LIMIT 1;

  IF availability.id IS NULL
     OR local_start::time < availability.start_time
     OR local_start::time + make_interval(mins => duration_mins + buffer_mins) > availability.end_time
     OR mod(extract(epoch FROM (local_start::time - availability.start_time))::integer / 60, availability.slot_interval_minutes) <> 0
  THEN
    RAISE EXCEPTION 'Selected time is not available';
  END IF;

  old_starts_at := a.starts_at;
  UPDATE public.appointments
  SET starts_at = p_starts_at,
      ends_at = p_starts_at + make_interval(mins => duration_mins + buffer_mins),
      status = 'confirmed',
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
$$;

REVOKE ALL ON FUNCTION public.manage_whatsapp_appointment(uuid, uuid, text, uuid, text, timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.manage_whatsapp_appointment(uuid, uuid, text, uuid, text, timestamptz) TO service_role;

-- 7. Mark patient_portal_cancel & cancel_customer_booking with omnirelay.cancel_actor = 'patient'
CREATE OR REPLACE FUNCTION public.patient_portal_cancel(p_token text, p_appointment_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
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
  WHERE id = p_appointment_id AND organization_id = v_session.organization_id AND patient_id = v_session.patient_id
    AND starts_at > now() AND status IN ('pending', 'confirmed', 'rescheduling_required');

  IF v_org IS NULL THEN
    RAISE EXCEPTION 'Appointment cannot be cancelled';
  END IF;

  PERFORM set_config('omnirelay.cancel_actor', 'patient', true);

  UPDATE public.appointments SET status = 'cancelled', updated_at = now() WHERE id = p_appointment_id;
  UPDATE public.reminder_events SET status = 'cancelled', updated_at = now() WHERE appointment_id = p_appointment_id AND status = 'scheduled';
  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type)
  VALUES (v_org, p_appointment_id, 'cancelled', 'patient_portal');
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_customer_booking(p_booking_reference text, p_manage_token text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.consume_public_request_limit('public_booking_cancel', p_booking_reference, 10, 600);
  PERFORM set_config('omnirelay.cancel_actor', 'patient', true);
  PERFORM private.cancel_customer_booking_core(p_booking_reference, p_manage_token);
END;
$$;

-- 8. Harden private.queue_waitlist_offer to respect communication_opt_outs before sending WA offer
CREATE OR REPLACE FUNCTION private.queue_waitlist_offer(
  p_organization_id uuid,
  p_service_id uuid,
  p_location_id uuid,
  p_resource_id uuid,
  p_starts_at timestamptz,
  p_ends_at timestamptz
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_wait public.appointment_waitlist%rowtype;
  v_conversation public.conversations%rowtype;
  v_offer_id uuid;
  v_message_id uuid;
  v_minutes integer;
  v_expires timestamptz;
  v_body text;
BEGIN
  IF p_starts_at <= now() THEN RETURN NULL; END IF;

  IF EXISTS (
    SELECT 1 FROM public.appointments a
    WHERE a.organization_id = p_organization_id AND a.resource_id = p_resource_id
      AND a.status IN ('pending', 'payment_pending', 'confirmed', 'arrived', 'in_consultation')
      AND tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(p_starts_at, p_ends_at, '[)')
  ) THEN RETURN NULL; END IF;

  IF EXISTS (
    SELECT 1 FROM public.waitlist_offers o
    WHERE o.organization_id = p_organization_id AND o.resource_id = p_resource_id
      AND o.starts_at = p_starts_at AND o.ends_at = p_ends_at AND o.status = 'pending'
  ) THEN RETURN NULL; END IF;

  SELECT w.* INTO v_wait
  FROM public.appointment_waitlist w
  WHERE w.organization_id = p_organization_id
    AND w.service_id = p_service_id
    AND w.status = 'waiting'
    AND (w.location_id IS NULL OR w.location_id = p_location_id)
    AND (w.resource_id IS NULL OR w.resource_id = p_resource_id)
    AND (w.preferred_date IS NULL OR w.preferred_date = p_starts_at::date)
    AND (w.preferred_starts_at IS NULL OR w.preferred_starts_at = p_starts_at)
    AND NOT EXISTS (
      SELECT 1 FROM public.communication_opt_outs oo
      WHERE oo.organization_id = p_organization_id
        AND oo.channel = 'whatsapp'
        AND oo.scope IN ('all', 'care')
        AND right(regexp_replace(oo.address, '\D', '', 'g'), 10) = right(regexp_replace(coalesce(w.patient_phone, ''), '\D', '', 'g'), 10)
    )
  ORDER BY w.priority ASC, w.created_at ASC
  FOR UPDATE SKIP LOCKED
  LIMIT 1;

  IF v_wait.id IS NULL THEN RETURN NULL; END IF;

  SELECT coalesce(s.waitlist_offer_minutes, 30) INTO v_minutes
  FROM public.whatsapp_booking_settings s WHERE s.organization_id = p_organization_id;
  v_minutes := coalesce(v_minutes, 30);
  v_expires := now() + make_interval(mins => v_minutes);

  SELECT c.* INTO v_conversation
  FROM public.whatsapp_booking_requests r
  JOIN public.conversations c ON c.id = r.conversation_id
  WHERE r.id = v_wait.booking_request_id AND c.organization_id = p_organization_id
  LIMIT 1;

  IF v_conversation.id IS NULL THEN
    SELECT c.* INTO v_conversation FROM public.conversations c
    WHERE c.organization_id = p_organization_id AND c.service = 'whatsapp'
      AND right(regexp_replace(c.contact_address, '\D', '', 'g'), 10) = right(regexp_replace(coalesce(v_wait.patient_phone, ''), '\D', '', 'g'), 10)
    ORDER BY c.updated_at DESC
    LIMIT 1;
  END IF;

  INSERT INTO public.waitlist_offers(
    organization_id, waitlist_id, service_id, location_id, resource_id, starts_at, ends_at, expires_at
  ) VALUES (
    p_organization_id, v_wait.id, p_service_id, p_location_id, p_resource_id, p_starts_at, p_ends_at, v_expires
  ) RETURNING id INTO v_offer_id;

  UPDATE public.appointment_waitlist
  SET status = 'offered', offer_expires_at = v_expires, updated_at = now()
  WHERE id = v_wait.id;

  IF v_conversation.id IS NOT NULL THEN
    v_body := format(
      'Hello %s, an appointment slot opened up on %s. Reply ACCEPT within %s minutes to grab it, or DECLINE to pass it on.',
      coalesce(v_wait.patient_name, 'there'),
      to_char(p_starts_at AT TIME ZONE 'Asia/Kolkata', 'Dy, DD Mon at HH12:MI AM'),
      v_minutes
    );
    INSERT INTO public.messages(
      organization_id, conversation_id, organization_address, contact_address, service, direction, content, status, "timestamp"
    ) VALUES (
      p_organization_id, v_conversation.id, v_conversation.organization_address, v_conversation.contact_address,
      'whatsapp', 'outgoing', jsonb_build_object('version', '1', 'type', 'text', 'kind', 'text', 'text', v_body),
      jsonb_build_object('status', 'queued', 'source', 'waitlist_recovery'), now()
    ) RETURNING id INTO v_message_id;
    UPDATE public.waitlist_offers SET message_id = v_message_id WHERE id = v_offer_id;
  END IF;

  RETURN v_offer_id;
END;
$$;

-- 9. Reconcile REFUND_STATUS_WEBHOOK from Cashfree idempotently
CREATE OR REPLACE FUNCTION public.process_booking_refund_webhook(
  p_provider_refund_id text,
  p_provider_order_id text,
  p_status text,
  p_failure_reason text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ref public.booking_refunds%rowtype;
  v_pay public.booking_payments%rowtype;
  v_appt public.appointments%rowtype;
  v_norm_status text := upper(trim(coalesce(p_status, '')));
  v_booking_ref text;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_pay
  FROM public.booking_payments
  WHERE provider_order_id = trim(coalesce(p_provider_order_id, ''))
  LIMIT 1;

  IF v_pay.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT * INTO v_ref
  FROM public.booking_refunds
  WHERE booking_payment_id = v_pay.id
     OR (p_provider_refund_id IS NOT NULL AND provider_refund_id = trim(p_provider_refund_id))
  FOR UPDATE;

  IF v_ref.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF v_norm_status IN ('SUCCESS', 'PROCESSED', 'COMPLETED') THEN
    UPDATE public.booking_refunds
    SET status = 'succeeded',
        provider_refund_id = coalesce(provider_refund_id, nullif(trim(p_provider_refund_id), '')),
        processed_at = now(),
        updated_at = now()
    WHERE id = v_ref.id;

    UPDATE public.booking_payments
    SET status = 'refunded', updated_at = now()
    WHERE id = v_pay.id;

    UPDATE public.appointments
    SET payment_status = 'refunded', updated_at = now()
    WHERE id = v_ref.appointment_id
    RETURNING * INTO v_appt;
  ELSIF v_norm_status IN ('FAILED', 'CANCELLED', 'REJECTED') THEN
    UPDATE public.booking_refunds
    SET status = 'failed',
        failure_reason = coalesce(nullif(trim(p_failure_reason), ''), 'Gateway refund failed'),
        updated_at = now()
    WHERE id = v_ref.id;

    SELECT * INTO v_appt FROM public.appointments WHERE id = v_ref.appointment_id;
  ELSE
    RETURN jsonb_build_object('found', true, 'pending', true);
  END IF;

  SELECT booking_reference INTO v_booking_ref
  FROM private.customer_booking_access WHERE appointment_id = v_ref.appointment_id LIMIT 1;

  RETURN jsonb_build_object(
    'found', true,
    'status', v_norm_status,
    'organization_id', v_ref.organization_id,
    'appointment_id', v_ref.appointment_id,
    'amount_paise', v_ref.amount_paise,
    'booking_reference', coalesce(v_booking_ref, 'OMNI-' || upper(substr(replace(v_ref.appointment_id::text, '-', ''), 1, 8))),
    'customer_phone', coalesce(v_appt.booking_contact_phone, v_appt.customer_phone),
    'customer_name', v_appt.customer_name
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_booking_refund_webhook(text, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_booking_refund_webhook(text, text, text, text) TO service_role;
