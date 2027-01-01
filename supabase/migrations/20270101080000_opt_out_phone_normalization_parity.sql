-- Ticket #15c: STOP/START Opt-Out Phone Normalization & Interactive Reply Parity (A-N4)
-- Aligns private.capture_whatsapp_opt_out() with public.restore_whatsapp_care_consent()
-- so that STOP writes the canonical private.normalize_phone_identity() address that
-- START deletes, and recognizes interactive button/list reply payloads.
-- Expand-only: preserves the existing trigger function signature and behavior for all clinics.

CREATE OR REPLACE FUNCTION private.capture_whatsapp_opt_out()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  normalized_text text;
  v_normalized text;
  v_digits text;
  matched_patient uuid;
BEGIN
  IF new.direction <> 'incoming' OR new.service <> 'whatsapp' THEN
    RETURN new;
  END IF;

  normalized_text := lower(trim(coalesce(
    nullif(new.content->>'text', ''),
    nullif(new.content->'button'->>'text', ''),
    nullif(new.content->'interactive'->'button_reply'->>'title', ''),
    nullif(new.content->'interactive'->'button_reply'->>'id', ''),
    nullif(new.content->'interactive'->'list_reply'->>'title', ''),
    nullif(new.content->'interactive'->'list_reply'->>'id', ''),
    ''
  )));

  IF normalized_text NOT IN ('stop', 'unsubscribe', 'cancel subscription', 'opt out', 'opt-out') THEN
    RETURN new;
  END IF;

  v_digits := regexp_replace(coalesce(new.contact_address, ''), '\D', '', 'g');
  v_normalized := coalesce(
    nullif(private.normalize_phone_identity(new.contact_address), ''),
    v_digits
  );
  IF v_normalized = '' THEN
    RETURN new;
  END IF;

  SELECT id INTO matched_patient
  FROM public.patient_profiles
  WHERE organization_id = new.organization_id
    AND (
      normalized_phone = v_normalized
      OR (v_digits <> '' AND regexp_replace(coalesce(phone, ''), '\D', '', 'g') = v_digits)
    )
  ORDER BY updated_at DESC
  LIMIT 1;

  INSERT INTO public.communication_opt_outs(
    organization_id, patient_id, channel, address, scope, source, reason
  ) VALUES (
    new.organization_id, matched_patient, 'whatsapp', v_normalized, 'all', 'whatsapp_keyword',
    'Customer sent ' || upper(normalized_text)
  )
  ON CONFLICT (organization_id, channel, address, scope)
  DO UPDATE SET
    opted_out_at = now(),
    reason = excluded.reason,
    patient_id = coalesce(excluded.patient_id, public.communication_opt_outs.patient_id);

  IF matched_patient IS NOT NULL THEN
    UPDATE public.patient_profiles
    SET care_communications_consent = false,
        marketing_consent = false,
        updated_at = now()
    WHERE id = matched_patient;
  END IF;

  UPDATE public.campaign_recipients
  SET status = 'opted_out',
      failure_reason = 'Customer opted out on WhatsApp.',
      updated_at = now()
  WHERE organization_id = new.organization_id
    AND (
      private.normalize_phone_identity(recipient_address) = v_normalized
      OR (v_digits <> '' AND regexp_replace(recipient_address, '\D', '', 'g') = v_digits)
    )
    AND status IN ('pending', 'approved', 'queued');

  RETURN new;
END;
$function$;
