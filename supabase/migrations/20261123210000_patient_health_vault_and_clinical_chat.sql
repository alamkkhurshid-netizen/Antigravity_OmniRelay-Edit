-- Migration: Patient Health Vault Documents & Clinical WhatsApp Chat Integration
-- Supports patient self-upload of prescriptions & lab reports and dual-channel clinical chat

DO $$
BEGIN
  -- 1. Modify public.patient_documents to allow patient self-uploads via secure portal
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'patient_documents') THEN
    ALTER TABLE public.patient_documents ALTER COLUMN uploaded_by DROP NOT NULL;
    ALTER TABLE public.patient_documents ADD COLUMN IF NOT EXISTS uploaded_by_patient boolean DEFAULT false;
    ALTER TABLE public.patient_documents ADD COLUMN IF NOT EXISTS file_url text;
  END IF;
END $$;

-- 2. Extend get_patient_portal(text) to return uploaded documents and clinical provider context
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
BEGIN
  SELECT * INTO v_session FROM private.patient_portal_sessions s
  WHERE s.access_token_hash = extensions.digest(convert_to(coalesce(p_token,''),'UTF8'),'sha256')
    AND s.revoked_at IS NULL AND s.consumed_at IS NOT NULL AND s.expires_at > now();

  IF v_session.id IS NULL THEN
    RAISE EXCEPTION 'This secure session is invalid or has expired';
  END IF;

  UPDATE private.patient_portal_sessions SET last_accessed_at = now() WHERE id = v_session.id;

  -- Resolve primary or most recent consulting doctor
  SELECT r.name INTO v_primary_doctor
  FROM public.appointments a
  JOIN public.booking_resources r ON r.id = a.resource_id
  WHERE a.organization_id = v_session.organization_id AND a.patient_id = v_session.patient_id
  ORDER BY a.starts_at DESC
  LIMIT 1;

  SELECT jsonb_build_object(
    'scope', v_session.scope,
    'expires_at', v_session.expires_at,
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
    'appointments', CASE WHEN v_session.scope IN ('bookings','all') THEN coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'id', a.id,
        'starts_at', a.starts_at,
        'ends_at', a.ends_at,
        'status', a.status,
        'payment_status', a.payment_status,
        'service_id', a.service_id,
        'location_id', a.location_id,
        'resource_id', a.resource_id,
        'service', sv.name,
        'location', l.name,
        'provider', r.name,
        'slug', bp.slug,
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
      LEFT JOIN public.booking_pages bp ON bp.organization_id = a.organization_id AND bp.active
      LEFT JOIN public.booking_payments pay ON pay.appointment_id = a.id
      WHERE a.organization_id = v_session.organization_id AND a.patient_id = v_session.patient_id
        AND a.starts_at > now() - interval '2 years'
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'visits', CASE WHEN v_session.scope IN ('records','all') THEN coalesce((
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
    'prescriptions', CASE WHEN v_session.scope IN ('records','all') THEN coalesce((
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
    'care_plans', CASE WHEN v_session.scope IN ('records','all') THEN coalesce((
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
        WHERE organization_id = v_session.organization_id AND patient_id = v_session.patient_id AND status IN ('active','paused','completed')
        ORDER BY created_at DESC LIMIT 20
      ) cp
      LEFT JOIN public.care_reminders cr ON cr.care_plan_id = cp.id
    ), '[]'::jsonb) ELSE '[]'::jsonb END,
    'documents', CASE WHEN v_session.scope IN ('records','all') THEN coalesce((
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

-- Grant permissions for service role
REVOKE ALL ON FUNCTION public.get_patient_portal(text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_patient_portal(text) TO service_role;
