-- Ticket #17a: Atomic Refund Webhook Guards (C-#5, C-NEW-1)
-- Expand-only migration:
--   1. Adds service_role-only public.process_booking_refund_webhook_v2 accepting
--      p_expected_organization_id so BYO org verification happens BEFORE mutation.
--   2. Replaces unguarded OR match with strict booking_payment_id + organization_id
--      lookup (and rejects conflicting provider_refund_id values).
--   3. Protects terminal 'succeeded' state from downgrade by delayed 'failed' webhooks.
--   4. Hardens the legacy 4-arg process_booking_refund_webhook to delegate to _v2.

CREATE OR REPLACE FUNCTION public.process_booking_refund_webhook_v2(
  p_provider_refund_id text,
  p_provider_order_id text,
  p_status text,
  p_failure_reason text DEFAULT NULL::text,
  p_expected_organization_id uuid DEFAULT NULL::uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_ref public.booking_refunds%rowtype;
  v_pay public.booking_payments%rowtype;
  v_appt public.appointments%rowtype;
  v_norm_status text := upper(trim(coalesce(p_status, '')));
  v_clean_refund_id text := nullif(trim(coalesce(p_provider_refund_id, '')), '');
  v_clean_order_id text := nullif(trim(coalesce(p_provider_order_id, '')), '');
  v_booking_ref text;
BEGIN
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

  IF v_clean_order_id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  SELECT * INTO v_pay
  FROM public.booking_payments
  WHERE provider_order_id = v_clean_order_id
  LIMIT 1;

  IF v_pay.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF p_expected_organization_id IS NOT NULL AND v_pay.organization_id <> p_expected_organization_id THEN
    RETURN jsonb_build_object('found', false, 'org_mismatch', true);
  END IF;

  SELECT * INTO v_ref
  FROM public.booking_refunds
  WHERE booking_payment_id = v_pay.id
    AND organization_id = v_pay.organization_id
  FOR UPDATE;

  IF v_ref.id IS NULL THEN
    RETURN jsonb_build_object('found', false);
  END IF;

  IF p_expected_organization_id IS NOT NULL AND v_ref.organization_id <> p_expected_organization_id THEN
    RETURN jsonb_build_object('found', false, 'org_mismatch', true);
  END IF;

  IF v_clean_refund_id IS NOT NULL
     AND v_ref.provider_refund_id IS NOT NULL
     AND v_ref.provider_refund_id <> v_clean_refund_id THEN
    RETURN jsonb_build_object('found', false, 'refund_id_mismatch', true);
  END IF;

  -- Terminal state guard: never downgrade or re-stamp an already-succeeded refund.
  IF v_ref.status = 'succeeded' THEN
    SELECT * INTO v_appt FROM public.appointments WHERE id = v_ref.appointment_id;
    SELECT booking_reference INTO v_booking_ref
    FROM private.customer_booking_access WHERE appointment_id = v_ref.appointment_id LIMIT 1;
    RETURN jsonb_build_object(
      'found', true,
      'already_succeeded', true,
      'status', v_norm_status,
      'organization_id', v_ref.organization_id,
      'appointment_id', v_ref.appointment_id,
      'amount_paise', v_ref.amount_paise,
      'booking_reference', coalesce(v_booking_ref, 'OMNI-' || upper(substr(replace(v_ref.appointment_id::text, '-', ''), 1, 8))),
      'customer_phone', coalesce(v_appt.booking_contact_phone, v_appt.customer_phone),
      'customer_name', v_appt.customer_name
    );
  END IF;

  IF v_norm_status IN ('SUCCESS', 'PROCESSED', 'COMPLETED') THEN
    UPDATE public.booking_refunds
    SET status = 'succeeded',
        provider_refund_id = coalesce(provider_refund_id, v_clean_refund_id),
        processed_at = now(),
        updated_at = now()
    WHERE id = v_ref.id
      AND status <> 'succeeded';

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
    WHERE id = v_ref.id
      AND status <> 'succeeded';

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
$function$;

REVOKE ALL ON FUNCTION public.process_booking_refund_webhook_v2(text, text, text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.process_booking_refund_webhook_v2(text, text, text, text, uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.process_booking_refund_webhook(
  p_provider_refund_id text,
  p_provider_order_id text,
  p_status text,
  p_failure_reason text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path TO ''
AS $function$
  SELECT public.process_booking_refund_webhook_v2(
    p_provider_refund_id,
    p_provider_order_id,
    p_status,
    p_failure_reason,
    NULL::uuid
  );
$function$;
