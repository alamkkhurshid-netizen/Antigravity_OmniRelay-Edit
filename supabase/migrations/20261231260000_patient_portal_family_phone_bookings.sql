-- ============================================================================
-- Multi-booking / family support on the same phone number:
-- 1. Include `'patient_name', a.customer_name` in each appointment JSON object.
-- 2. Return all clinic appointments for `v_session.patient_id` OR matching
--    the patient's 10-digit phone number (so a parent/spouse booking 2 doctors
--    from the same WhatsApp/Voice number sees every family member's pass).
-- 3. Order active upcoming bookings first by `a.created_at DESC` so the
--    most recently booked appointment appears at the top immediately.
-- ============================================================================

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
  IF coalesce((select auth.jwt()->>'role'), '') <> 'service_role' THEN
    RAISE EXCEPTION 'service role required' USING ERRCODE = '42501';
  END IF;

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
      UPDATE private.patient_portal_devices SET last_used_at = now() WHERE id = v_device.id;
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
  ORDER BY a.created_at DESC LIMIT 1;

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
      'id', p.id, 'full_name', p.full_name, 'age', p.age, 'locality', p.locality, 'pincode', p.pincode, 'phone', p.phone
    ),
    'primary_doctor', coalesce(v_primary_doctor, 'Attending Physician'),
    'business', coalesce(op.business_name, o.name),
    'organization', jsonb_build_object(
      'id', o.id,
      'name', coalesce(op.business_name, o.name),
      'slug', v_booking_slug,
      'primary_phone', op.primary_phone,
      'whatsapp_number', coalesce(
        (
          SELECT cc.display_address
          FROM public.channel_connections cc
          WHERE cc.organization_id = o.id
            AND cc.channel = 'whatsapp'
            AND cc.status IN ('live', 'connected')
          ORDER BY cc.updated_at DESC NULLS LAST
          LIMIT 1
        ),
        op.primary_phone
      )
    ),
    'appointments', CASE WHEN v_session.scope IN ('bookings', 'all') THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id, 'booking_reference', ca.booking_reference, 'patient_name', a.customer_name,
        'starts_at', a.starts_at, 'ends_at', a.ends_at,
        'status', a.status, 'payment_status', a.payment_status, 'service_id', a.service_id, 'location_id', a.location_id,
        'resource_id', a.resource_id, 'service', sv.name, 'price_paise', coalesce(pls.price_paise, sv.price_paise),
        'location', l.name, 'provider', r.name, 'slug', v_booking_slug,
        'google_maps_url', coalesce(l.google_maps_url, l.google_review_url),
        'token_number', q.token_number, 'queue_status', q.queue_status,
        'payment', CASE WHEN pay.id IS NULL THEN null ELSE jsonb_build_object(
          'mode', pay.payment_mode, 'amount_paise', pay.amount_paise, 'currency', pay.currency, 'status', pay.status, 'paid_at', pay.paid_at
        ) END
      ) ORDER BY
        CASE WHEN a.starts_at >= now() - interval '2 hours' AND a.status <> 'cancelled' THEN 0 ELSE 1 END ASC,
        a.created_at DESC
      )
      FROM public.appointments a
      JOIN public.organization_services sv ON sv.id = a.service_id
      JOIN public.business_locations l ON l.id = a.location_id
      JOIN public.booking_resources r ON r.id = a.resource_id
      LEFT JOIN private.customer_booking_access ca ON ca.appointment_id = a.id
      LEFT JOIN public.provider_location_assignments pla ON pla.organization_id = a.organization_id AND pla.resource_id = a.resource_id AND pla.location_id = a.location_id AND pla.active
      LEFT JOIN public.provider_location_services pls ON pls.assignment_id = pla.id AND pls.service_id = a.service_id AND pls.active
      LEFT JOIN public.booking_payments pay ON pay.appointment_id = a.id
      LEFT JOIN public.appointment_queue_entries q ON q.appointment_id = a.id
      WHERE a.organization_id = v_session.organization_id
        AND a.starts_at > now() - interval '2 years'
        AND (
          a.patient_id = v_session.patient_id
          OR (
            length(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g')) >= 10
            AND right(regexp_replace(coalesce(a.customer_phone, ''), '\D', '', 'g'), 10)
              = right(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), 10)
          )
        )
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'visits', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', e.id, 'occurred_at', e.occurred_at, 'encounter_type', e.encounter_type, 'follow_up_at', e.follow_up_at, 'follow_up_status', e.follow_up_status) ORDER BY e.occurred_at DESC)
      FROM (SELECT * FROM public.patient_encounters WHERE organization_id = v_session.organization_id AND patient_id = v_session.patient_id ORDER BY occurred_at DESC LIMIT 20) e
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'prescriptions', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', rx.id, 'prescription_number', rx.prescription_number, 'issued_at', rx.issued_at,
        'diagnosis', rx.diagnosis, 'advice', rx.advice, 'tests_requested', rx.tests_requested, 'follow_up_at', rx.follow_up_at,
        'items', coalesce((
          SELECT jsonb_agg(jsonb_build_object('medicine_name', i.medicine_name, 'dosage', i.dosage, 'frequency', i.frequency, 'duration', i.duration, 'instructions', i.instructions) ORDER BY i.sort_order)
          FROM public.prescription_items i WHERE i.prescription_id = rx.id
        ), '[]'::jsonb)
      ) ORDER BY rx.issued_at DESC)
      FROM (SELECT * FROM public.prescriptions WHERE organization_id = v_session.organization_id AND patient_id = v_session.patient_id AND status = 'issued' ORDER BY issued_at DESC LIMIT 20) rx
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'care_plans', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', cp.id, 'title', cp.title, 'plan_type', cp.plan_type, 'status', cp.status, 'starts_on', cp.starts_on, 'target_date', cp.target_date, 'next_review_at', cp.next_review_at, 'reminder_status', cr.status, 'reminder_scheduled_for', cr.scheduled_for) ORDER BY cp.created_at DESC)
      FROM (SELECT * FROM public.patient_care_plans WHERE organization_id = v_session.organization_id AND patient_id = v_session.patient_id AND status IN ('active', 'paused', 'completed') ORDER BY created_at DESC LIMIT 20) cp
      LEFT JOIN public.care_reminders cr ON cr.care_plan_id = cp.id
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'documents', CASE WHEN v_session.scope IN ('records', 'all') AND v_device_trusted AND v_has_post_visit THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object('id', d.id, 'title', d.title, 'document_type', d.document_type, 'created_at', d.created_at) ORDER BY d.created_at DESC)
      FROM public.patient_documents d WHERE d.organization_id = v_session.organization_id AND d.patient_id = v_session.patient_id LIMIT 50
    ), '[]'::jsonb) ELSE '[]'::jsonb END
  ) INTO v_result
  FROM public.patient_profiles p
  JOIN public.organizations o ON o.id = v_session.organization_id
  LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
  WHERE p.id = v_session.patient_id AND p.organization_id = v_session.organization_id;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.get_patient_portal(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_patient_portal(text) TO service_role;
