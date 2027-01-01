-- Phase C Trigger & Entitlement Polish
-- 1. Fix "Dr. Dr." double prefix & narrow New Booking notifications to active owners/admins
CREATE OR REPLACE FUNCTION private.notify_appointment_booking()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_customer text;
  v_doctor_raw text;
  v_doctor text;
  v_service text;
  v_title text;
  v_body text;
BEGIN
  SELECT name INTO v_doctor_raw FROM public.booking_resources WHERE id = NEW.resource_id;
  SELECT name INTO v_service FROM public.organization_services WHERE id = NEW.service_id;

  v_customer := coalesce(nullif(trim(NEW.customer_name), ''), 'Patient');
  v_doctor := nullif(trim(regexp_replace(coalesce(v_doctor_raw, ''), '^dr\.?\s*', '', 'i')), '');

  v_title := substring(
    'New Booking: ' || v_customer ||
    CASE WHEN v_doctor IS NOT NULL THEN ' with Dr. ' || v_doctor ELSE '' END
    FROM 1 FOR 150
  );

  v_body := 'Patient ' || v_customer || ' booked' ||
            CASE WHEN v_service IS NOT NULL THEN ' for ' || v_service ELSE '' END ||
            CASE WHEN v_doctor IS NOT NULL THEN ' with Dr. ' || v_doctor ELSE '' END ||
            ' on ' || to_char(NEW.starts_at AT TIME ZONE 'Asia/Kolkata', 'DD Mon YYYY at HH12:MI AM') || '.';

  INSERT INTO public.app_notifications (
    organization_id,
    recipient_user_id,
    notification_type,
    title,
    body,
    href,
    entity_type,
    entity_id,
    priority,
    escalation_level
  )
  SELECT
    NEW.organization_id,
    a.user_id,
    'system',
    v_title,
    v_body,
    '/app/appointments',
    'appointment',
    NEW.id,
    'normal',
    0
  FROM public.agents a
  WHERE a.organization_id = NEW.organization_id
    AND a.ai = false
    AND a.user_id IS NOT NULL
    AND coalesce(a.extra->>'status', 'active') <> 'inactive'
    AND lower(coalesce(a.extra->>'role', 'member')) IN ('owner', 'admin')
    AND NOT EXISTS (
      SELECT 1 FROM public.app_notifications n
      WHERE n.organization_id = NEW.organization_id
        AND n.recipient_user_id = a.user_id
        AND n.entity_type = 'appointment'
        AND n.entity_id = NEW.id
    );

  RETURN NEW;
END;
$$;

-- 2. Guard initialize_omnirelay_workspace when auth.uid() is NULL (service-role / automated org provisioning)
CREATE OR REPLACE FUNCTION private.initialize_omnirelay_workspace()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  business_category text := coalesce(new.extra->>'business_category', 'Healthcare');
  location_count integer := least(5, greatest(1, coalesce((new.extra->>'location_count')::integer, 1)));
  workspace_timezone text := coalesce(new.extra->>'timezone', 'Asia/Kolkata');
  starter_service_name text;
  inferred_location_type text;
  location_label text;
  v_starter_features jsonb;
  v_base_slug text;
  v_final_slug text;
  v_creator uuid := (SELECT auth.uid());
BEGIN
  starter_service_name := CASE business_category
    WHEN 'Healthcare' THEN 'Doctor Consultation'
    WHEN 'Restaurants & hospitality' THEN 'Table Reservation'
    WHEN 'Coaching & education' THEN 'Counselling Session'
    WHEN 'Beauty & wellness' THEN 'Studio Consultation'
    ELSE 'Customer Consultation'
  END;

  inferred_location_type := CASE business_category
    WHEN 'Healthcare' THEN 'clinic'
    WHEN 'Restaurants & hospitality' THEN 'restaurant'
    ELSE 'branch'
  END;

  location_label := CASE business_category
    WHEN 'Healthcare' THEN 'Clinic'
    WHEN 'Restaurants & hospitality' THEN 'Outlet'
    WHEN 'Coaching & education' THEN 'Centre'
    WHEN 'Beauty & wellness' THEN 'Outlet'
    ELSE 'Branch'
  END;

  INSERT INTO public.onboarding_profiles (
    organization_id, business_category, business_name, timezone, services_offered
  ) VALUES (
    new.id, business_category, new.name, workspace_timezone, jsonb_build_array(starter_service_name)
  ) ON CONFLICT (organization_id) DO NOTHING;

  -- Only auto-create starter locations when an authenticated creator UUID is available
  IF v_creator IS NOT NULL THEN
    INSERT INTO public.business_locations (
      organization_id, name, location_type, timezone, created_by
    )
    SELECT new.id, location_label || ' ' || series_number, inferred_location_type,
      workspace_timezone, v_creator
    FROM generate_series(1, location_count) AS series_number
    WHERE NOT EXISTS (
      SELECT 1 FROM public.business_locations dup
      WHERE dup.organization_id = new.id
        AND coalesce(dup.location_type, 'clinic') <> 'chamber'
        AND lower(trim(dup.name)) = lower(trim(location_label || ' ' || series_number))
    );
  END IF;

  INSERT INTO public.organization_services (
    organization_id, name, service_type, duration_minutes
  ) VALUES (
    new.id, starter_service_name, lower(replace(business_category, ' ', '_')),
    CASE WHEN business_category = 'Restaurants & hospitality' THEN 90 ELSE 30 END
  ) ON CONFLICT (organization_id, name) DO NOTHING;

  v_base_slug := coalesce(
    nullif(trim(both '-' FROM regexp_replace(lower(coalesce(new.name, 'clinic')), '[^a-z0-9]+', '-', 'g')), ''),
    'clinic'
  );
  v_final_slug := substr(v_base_slug, 1, 40) || '-' || substr(replace(new.id::text, '-', ''), 1, 6);
  INSERT INTO public.booking_pages (
    organization_id, slug, headline, description, accent_color, active
  ) VALUES (
    new.id, v_final_slug, coalesce(nullif(trim(new.name), ''), 'Clinic Appointments'), 'Official Online & WhatsApp Booking Page', '#087fb9', true
  ) ON CONFLICT (organization_id) DO NOTHING;

  SELECT coalesce(features, '{}'::jsonb) INTO v_starter_features FROM public.saas_plans WHERE id = 'starter';

  INSERT INTO public.entitlements (
    organization_id, plan_id, max_workspaces, max_seats, conversations_quota,
    channels, features, white_label, status, trial_started_at, trial_ends_at,
    voice_minutes_used, voice_cycle_started_at
  ) VALUES (
    new.id, 'starter', location_count, 9999, 1500, '["whatsapp"]'::jsonb,
    coalesce(v_starter_features, '{}'::jsonb),
    false, 'trialing', now(), now() + interval '7 days',
    0, now()
  ) ON CONFLICT (organization_id) DO NOTHING;

  INSERT INTO billing.tenant_wallets (organization_id, balance_paise)
  VALUES (new.id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  RETURN new;
END;
$$;

-- 3. Ensure voice_service_nonces + consume_voice_request_nonce exist in production (cross-instance replay protection)
CREATE TABLE IF NOT EXISTS public.voice_service_nonces (
  request_id text PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_voice_nonces_org_expires
  ON public.voice_service_nonces (organization_id, expires_at);

ALTER TABLE public.voice_service_nonces ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.voice_service_nonces FROM public, anon, authenticated;
GRANT ALL ON TABLE public.voice_service_nonces TO service_role;

CREATE OR REPLACE FUNCTION public.consume_voice_request_nonce(
  p_request_id text,
  p_org_id uuid,
  p_expires_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.voice_service_nonces (request_id, organization_id, expires_at, consumed_at)
  VALUES (p_request_id, p_org_id, p_expires_at, now());
  RETURN true;
EXCEPTION WHEN unique_violation THEN
  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_voice_request_nonce(text, uuid, timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_voice_request_nonce(text, uuid, timestamptz) TO service_role;

-- 4. Ensure trg_notify_appointment_booking trigger is attached on public.appointments
DROP TRIGGER IF EXISTS trg_notify_appointment_booking ON public.appointments;
CREATE TRIGGER trg_notify_appointment_booking
  AFTER INSERT ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION private.notify_appointment_booking();
