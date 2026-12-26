-- Phase 1 Production Readiness:
-- Part A: Plan-Mapped 7-Day Free Trials with Safe Caps & Automated Lifecycle Expiry
-- Part B: Direct Hospital Patient Payment Accounts (Option A: BYO Razorpay/Cashfree/Direct UPI in Vault + Option B: Platform Route/Easy Split)

-- =============================================================================
-- PART A: 7-DAY TRIAL MAPPING & AUTOMATED LIFECYCLE
-- =============================================================================

CREATE OR REPLACE FUNCTION public.set_initial_trial_plan(
  p_organization_id uuid,
  p_plan_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ent public.entitlements%rowtype;
  v_plan public.saas_plans%rowtype;
  v_voice_enabled boolean := false;
  v_voice_trial_mins integer := 0;
  v_trial_chats integer := 100;
  v_trial_branches integer := 1;
BEGIN
  SELECT * INTO v_ent FROM public.entitlements WHERE organization_id = p_organization_id FOR UPDATE;
  IF v_ent.organization_id IS NULL THEN
    RAISE EXCEPTION 'Entitlement record not found';
  END IF;
  IF v_ent.status <> 'trialing' THEN
    RETURN jsonb_build_object('skipped', true, 'reason', 'already_active_subscription', 'plan_id', v_ent.plan_id);
  END IF;

  SELECT * INTO v_plan FROM public.saas_plans WHERE id = coalesce(nullif(trim(lower(p_plan_id)), ''), 'starter') AND active;
  IF v_plan.id IS NULL THEN
    SELECT * INTO v_plan FROM public.saas_plans WHERE id = 'starter';
  END IF;

  v_voice_enabled := coalesce((v_plan.features->>'voice_ai_agent')::boolean, false)
    OR coalesce((v_plan.features->>'ai_voice_enabled')::boolean, false)
    OR v_plan.id = 'payg';
  v_voice_trial_mins := CASE WHEN v_voice_enabled THEN 15 ELSE 0 END;
  v_trial_chats := CASE WHEN v_plan.id IN ('free', 'geo_standalone') THEN v_plan.conversations_quota ELSE 100 END;
  v_trial_branches := least(2, greatest(1, v_plan.max_locations));

  UPDATE public.entitlements
  SET plan_id = v_plan.id,
      max_workspaces = v_trial_branches,
      max_seats = v_plan.max_seats,
      conversations_quota = v_trial_chats,
      features = coalesce(v_plan.features, '{}'::jsonb),
      voice_minutes_used = 0,
      voice_minutes_quota_override = v_voice_trial_mins,
      trial_started_at = coalesce(trial_started_at, now()),
      trial_ends_at = coalesce(trial_ends_at, now() + interval '7 days'),
      updated_at = now()
  WHERE organization_id = p_organization_id;

  UPDATE public.organizations
  SET geo_audit_enabled = coalesce((v_plan.features->>'geo_ai_growth')::boolean, false),
      premium_admin_agent_active = coalesce((v_plan.features->>'admin_watchdog_agent')::boolean, false),
      premium_growth_agent_active = coalesce((v_plan.features->>'growth_officer_agent')::boolean, false),
      morning_brief_enabled = coalesce((v_plan.features->>'morning_brief')::boolean, false),
      updated_at = now()
  WHERE id = p_organization_id;

  IF v_voice_enabled THEN
    INSERT INTO public.voice_agent_configs (
      org_id, clinic_name, virtual_number, receptionist_phone, bot_name, is_active, onboarding_completed
    )
    SELECT o.id, coalesce(nullif(trim(o.name), ''), 'Synthycon Clinic'), '', coalesce(op.primary_phone, ''), 'Maya', true, false
    FROM public.organizations o
    LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
    WHERE o.id = p_organization_id
    ON CONFLICT (org_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'status', 'trialing',
    'plan_id', v_plan.id,
    'trial_voice_minutes', v_voice_trial_mins,
    'trial_chats', v_trial_chats,
    'trial_branches', v_trial_branches
  );
END;
$$;

REVOKE ALL ON FUNCTION public.set_initial_trial_plan(uuid, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_initial_trial_plan(uuid, text) TO service_role;

CREATE OR REPLACE FUNCTION public.run_trial_and_billing_lifecycle()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_notices integer := 0;
  v_expired_orgs integer := 0;
BEGIN
  v_notices := private.materialize_billing_notices();

  UPDATE public.organizations o
  SET geo_audit_enabled = false,
      premium_admin_agent_active = false,
      premium_growth_agent_active = false,
      morning_brief_enabled = false,
      updated_at = now()
  FROM public.entitlements e
  WHERE e.organization_id = o.id
    AND e.status IN ('expired', 'suspended', 'cancelled')
    AND (
      o.geo_audit_enabled = true
      OR o.premium_admin_agent_active = true
      OR o.premium_growth_agent_active = true
      OR o.morning_brief_enabled = true
    );
  GET DIAGNOSTICS v_expired_orgs = row_count;

  RETURN jsonb_build_object('notices_materialized', v_notices, 'orgs_downgraded_on_expiry', v_expired_orgs);
END;
$$;

REVOKE ALL ON FUNCTION public.run_trial_and_billing_lifecycle() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_trial_and_billing_lifecycle() TO service_role;

-- =============================================================================
-- PART B: HOSPITAL DIRECT PATIENT PAYMENTS (BYO-GATEWAY + DIRECT UPI + SPLIT)
-- =============================================================================

ALTER TABLE public.payment_gateway_connections
  DROP CONSTRAINT IF EXISTS payment_gateway_connections_provider_check;
ALTER TABLE public.payment_gateway_connections
  ADD CONSTRAINT payment_gateway_connections_provider_check
  CHECK (provider IN ('razorpay', 'cashfree', 'upi_direct'));

ALTER TABLE public.payment_gateway_connections
  ADD COLUMN IF NOT EXISTS settlement_mode text NOT NULL DEFAULT 'direct_byo'
    CHECK (settlement_mode IN ('direct_byo', 'platform_split', 'direct_upi')),
  ADD COLUMN IF NOT EXISTS public_key_id text,
  ADD COLUMN IF NOT EXISTS vault_secret_id uuid,
  ADD COLUMN IF NOT EXISTS split_account_id text,
  ADD COLUMN IF NOT EXISTS platform_fee_bps integer NOT NULL DEFAULT 0
    CHECK (platform_fee_bps BETWEEN 0 AND 2000),
  ADD COLUMN IF NOT EXISTS upi_vpa text,
  ADD COLUMN IF NOT EXISTS upi_merchant_name text,
  ADD COLUMN IF NOT EXISTS settlement_bank_last4 text,
  ADD COLUMN IF NOT EXISTS settlement_ifsc text;

ALTER TABLE public.booking_payments
  ADD COLUMN IF NOT EXISTS settlement_mode text,
  ADD COLUMN IF NOT EXISTS settled_to_account text,
  ADD COLUMN IF NOT EXISTS upi_utr text;

-- Safe non-secret clinic payment account upsert (stores secret in Vault)
CREATE OR REPLACE FUNCTION public.upsert_clinic_payment_account(
  p_organization_id uuid,
  p_provider text,
  p_settlement_mode text,
  p_status text,
  p_account_label text DEFAULT NULL,
  p_public_key_id text DEFAULT NULL,
  p_secret_key text DEFAULT NULL,
  p_split_account_id text DEFAULT NULL,
  p_platform_fee_bps integer DEFAULT 0,
  p_upi_vpa text DEFAULT NULL,
  p_upi_merchant_name text DEFAULT NULL,
  p_settlement_bank_last4 text DEFAULT NULL,
  p_settlement_ifsc text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_secret_name text := 'clinic_payment_secret:' || p_organization_id::text || ':' || p_provider;
  v_secret_id uuid;
BEGIN
  IF p_provider NOT IN ('razorpay', 'cashfree', 'upi_direct') THEN
    RAISE EXCEPTION 'Unsupported payment provider';
  END IF;
  IF p_settlement_mode NOT IN ('direct_byo', 'platform_split', 'direct_upi') THEN
    RAISE EXCEPTION 'Unsupported settlement mode';
  END IF;
  IF p_status NOT IN ('not_connected', 'test', 'live', 'disabled', 'error') THEN
    RAISE EXCEPTION 'Unsupported gateway status';
  END IF;

  SELECT vault_secret_id INTO v_secret_id
  FROM public.payment_gateway_connections
  WHERE organization_id = p_organization_id AND provider = p_provider;

  IF p_secret_key IS NOT NULL AND length(trim(p_secret_key)) > 0 THEN
    IF v_secret_id IS NOT NULL THEN
      PERFORM vault.update_secret(
        secret_id := v_secret_id,
        new_secret := trim(p_secret_key),
        new_name := v_secret_name,
        new_description := 'Clinic payment gateway secret for org ' || p_organization_id::text || ' (' || p_provider || ')'
      );
    ELSE
      SELECT id INTO v_secret_id FROM vault.secrets WHERE name = v_secret_name LIMIT 1;
      IF v_secret_id IS NOT NULL THEN
        PERFORM vault.update_secret(
          secret_id := v_secret_id,
          new_secret := trim(p_secret_key),
          new_name := v_secret_name,
          new_description := 'Clinic payment gateway secret for org ' || p_organization_id::text || ' (' || p_provider || ')'
        );
      ELSE
        v_secret_id := vault.create_secret(
          new_secret := trim(p_secret_key),
          new_name := v_secret_name,
          new_description := 'Clinic payment gateway secret for org ' || p_organization_id::text || ' (' || p_provider || ')'
        );
      END IF;
    END IF;
  END IF;

  -- Disable other active providers so one authoritative settlement route is live at a time
  IF p_status IN ('test', 'live') THEN
    UPDATE public.payment_gateway_connections
    SET status = 'disabled',
        updated_at = now()
    WHERE organization_id = p_organization_id
      AND provider <> p_provider
      AND status IN ('test', 'live');
  END IF;

  INSERT INTO public.payment_gateway_connections (
    organization_id, provider, settlement_mode, status, account_label,
    public_key_id, vault_secret_id, split_account_id, platform_fee_bps,
    upi_vpa, upi_merchant_name, settlement_bank_last4, settlement_ifsc,
    last_verified_at, updated_at
  ) VALUES (
    p_organization_id, p_provider, p_settlement_mode, p_status,
    nullif(trim(coalesce(p_account_label, '')), ''),
    nullif(trim(coalesce(p_public_key_id, '')), ''),
    v_secret_id,
    nullif(trim(coalesce(p_split_account_id, '')), ''),
    greatest(0, least(2000, coalesce(p_platform_fee_bps, 0))),
    nullif(trim(coalesce(p_upi_vpa, '')), ''),
    nullif(trim(coalesce(p_upi_merchant_name, '')), ''),
    nullif(trim(coalesce(p_settlement_bank_last4, '')), ''),
    nullif(trim(coalesce(p_settlement_ifsc, '')), ''),
    now(), now()
  )
  ON CONFLICT (organization_id, provider) DO UPDATE SET
    settlement_mode = EXCLUDED.settlement_mode,
    status = EXCLUDED.status,
    account_label = coalesce(EXCLUDED.account_label, payment_gateway_connections.account_label),
    public_key_id = coalesce(EXCLUDED.public_key_id, payment_gateway_connections.public_key_id),
    vault_secret_id = coalesce(EXCLUDED.vault_secret_id, payment_gateway_connections.vault_secret_id),
    split_account_id = EXCLUDED.split_account_id,
    platform_fee_bps = EXCLUDED.platform_fee_bps,
    upi_vpa = EXCLUDED.upi_vpa,
    upi_merchant_name = EXCLUDED.upi_merchant_name,
    settlement_bank_last4 = coalesce(EXCLUDED.settlement_bank_last4, payment_gateway_connections.settlement_bank_last4),
    settlement_ifsc = coalesce(EXCLUDED.settlement_ifsc, payment_gateway_connections.settlement_ifsc),
    last_verified_at = now(),
    updated_at = now();

  RETURN jsonb_build_object(
    'ok', true,
    'provider', p_provider,
    'settlement_mode', p_settlement_mode,
    'status', p_status
  );
END;
$$;

REVOKE ALL ON FUNCTION public.upsert_clinic_payment_account(uuid, text, text, text, text, text, text, text, integer, text, text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upsert_clinic_payment_account(uuid, text, text, text, text, text, text, text, integer, text, text, text, text) TO service_role;

-- Service-role runtime secret reader for patient checkout order & verification
CREATE OR REPLACE FUNCTION public.get_clinic_payment_runtime_config(
  p_organization_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_conn public.payment_gateway_connections%rowtype;
  v_secret text;
BEGIN
  SELECT * INTO v_conn
  FROM public.payment_gateway_connections
  WHERE organization_id = p_organization_id
    AND status IN ('test', 'live')
  ORDER BY CASE status WHEN 'live' THEN 0 ELSE 1 END, updated_at DESC
  LIMIT 1;

  IF v_conn.id IS NULL THEN
    RETURN jsonb_build_object('configured', false);
  END IF;

  IF v_conn.vault_secret_id IS NOT NULL THEN
    SELECT decrypted_secret INTO v_secret
    FROM vault.decrypted_secrets
    WHERE id = v_conn.vault_secret_id
    LIMIT 1;
  END IF;

  RETURN jsonb_build_object(
    'configured', true,
    'organization_id', v_conn.organization_id,
    'provider', v_conn.provider,
    'settlement_mode', v_conn.settlement_mode,
    'status', v_conn.status,
    'account_label', v_conn.account_label,
    'public_key_id', v_conn.public_key_id,
    'secret_key', v_secret,
    'split_account_id', v_conn.split_account_id,
    'platform_fee_bps', v_conn.platform_fee_bps,
    'upi_vpa', v_conn.upi_vpa,
    'upi_merchant_name', v_conn.upi_merchant_name
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_clinic_payment_runtime_config(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_clinic_payment_runtime_config(uuid) TO service_role;

-- Update public booking contract + intent so ALL configured providers ('razorpay', 'cashfree', 'upi_direct') unlock online modes
CREATE OR REPLACE FUNCTION public.get_public_booking_page(p_slug text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
  SELECT jsonb_build_object(
    'slug', bp.slug, 'headline', bp.headline, 'description', coalesce(bp.description, op.description), 'accent_color', bp.accent_color,
    'clinic_mode', coalesce(op.clinic_mode, 'solo_practitioner'),
    'business', jsonb_build_object('name', coalesce(op.business_name, o.name), 'category', op.business_category, 'phone', op.primary_phone, 'email', op.email, 'timezone', coalesce(op.timezone, 'Asia/Kolkata')),
    'departments', coalesce((SELECT jsonb_agg(jsonb_build_object('id', d.id, 'name', d.name, 'description', d.description) ORDER BY d.sort_order, d.name) FROM public.clinic_departments d WHERE d.organization_id = o.id AND d.active), '[]'::jsonb),
    'provider_departments', coalesce((SELECT jsonb_agg(jsonb_build_object('department_id', pd.department_id, 'resource_id', pd.resource_id, 'primary_department', pd.primary_department)) FROM public.provider_departments pd JOIN public.clinic_departments d ON d.id = pd.department_id AND d.organization_id = pd.organization_id AND d.active WHERE pd.organization_id = o.id), '[]'::jsonb),
    'locations', coalesce((SELECT jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'type', l.location_type, 'address', l.address, 'phone', l.phone, 'google_maps_url', l.google_maps_url, 'timezone', l.timezone) ORDER BY l.created_at) FROM public.business_locations l WHERE l.organization_id = o.id AND l.active), '[]'::jsonb),
    'services', coalesce((SELECT jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'description', s.description, 'duration_minutes', s.duration_minutes, 'buffer_minutes', s.buffer_minutes, 'price_paise', s.price_paise, 'currency', s.currency) ORDER BY s.created_at) FROM public.organization_services s WHERE s.organization_id = o.id AND s.active AND s.booking_enabled), '[]'::jsonb),
    'resources', coalesce((SELECT jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'type', r.resource_type, 'location_id', r.location_id, 'timezone', r.timezone, 'photo_path', pp.photo_path, 'specialization', pp.specialization, 'qualifications', pp.qualifications, 'experience_years', pp.experience_years, 'languages', pp.languages, 'biography', pp.biography) ORDER BY r.created_at) FROM public.booking_resources r LEFT JOIN public.provider_profiles pp ON pp.resource_id = r.id WHERE r.organization_id = o.id AND r.active), '[]'::jsonb),
    'payments_enabled', exists(SELECT 1 FROM public.payment_gateway_connections g WHERE g.organization_id = o.id AND g.provider IN ('razorpay', 'cashfree', 'upi_direct') AND g.status IN ('test', 'live')),
    'assignments', coalesce((SELECT jsonb_agg(jsonb_build_object(
      'id', a.id, 'resource_id', a.resource_id, 'location_id', a.location_id, 'effective_from', a.effective_from, 'effective_to', a.effective_to, 'booking_window_days', a.booking_window_days,
      'services', coalesce((SELECT jsonb_agg(jsonb_build_object('service_id', x.service_id, 'duration_minutes', coalesce(x.duration_minutes, s.duration_minutes), 'buffer_minutes', coalesce(x.buffer_minutes, s.buffer_minutes), 'price_paise', coalesce(x.price_paise, s.price_paise), 'payment_mode', x.payment_mode, 'allowed_payment_modes', x.allowed_payment_modes, 'deposit_paise', x.deposit_paise)) FROM public.provider_location_services x JOIN public.organization_services s ON s.id = x.service_id WHERE x.assignment_id = a.id AND x.active), '[]'::jsonb)
    ) ORDER BY a.created_at) FROM public.provider_location_assignments a WHERE a.organization_id = o.id AND a.active), '[]'::jsonb)
  ) INTO result
  FROM public.booking_pages bp JOIN public.organizations o ON o.id = bp.organization_id LEFT JOIN public.onboarding_profiles op ON op.organization_id = o.id
  WHERE bp.slug = lower(trim(p_slug)) AND bp.active;
  IF result IS NULL THEN RAISE EXCEPTION 'Booking page not found'; END IF;
  RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.create_public_payment_intent_v3(
  p_slug text, p_resource_id uuid, p_location_id uuid, p_service_id uuid,
  p_customer_name text, p_customer_phone text, p_customer_email text, p_starts_at timestamptz,
  p_selected_payment_mode text, p_notes text DEFAULT NULL, p_intake jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  org_id uuid; v_assignment_id uuid; duration_mins int; buffer_mins int; tz text; local_start timestamp; valid_rule boolean;
  price_paise int; amount_paise int; deposit_paise int; allowed_modes text[]; new_id uuid; payment_id uuid; token text; reference text; expires timestamptz;
  v_age integer; v_pincode text; result jsonb;
  v_gw public.payment_gateway_connections%rowtype;
BEGIN
  IF p_selected_payment_mode NOT IN ('full_online', 'deposit_online') THEN RAISE EXCEPTION 'Choose a valid online payment option'; END IF;
  v_age := nullif(p_intake->>'age', '')::integer;
  v_pincode := nullif(trim(coalesce(p_intake->>'pincode', '')), '');
  IF v_age IS NOT NULL AND (v_age < 0 OR v_age > 120) THEN RAISE EXCEPTION 'Enter a valid age'; END IF;
  IF v_pincode IS NOT NULL AND v_pincode !~ '^[0-9]{6}$' THEN RAISE EXCEPTION 'Enter a valid 6-digit PIN code'; END IF;
  IF coalesce((p_intake->>'care_communications_consent')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'Booking communication consent is required'; END IF;
  PERFORM private.expire_stale_payment_holds(p_resource_id);
  SELECT organization_id INTO org_id FROM public.booking_pages WHERE slug = lower(trim(p_slug)) AND active;
  IF org_id IS NULL THEN RAISE EXCEPTION 'Booking page not found'; END IF;
  IF length(trim(p_customer_name)) < 2 THEN RAISE EXCEPTION 'Customer name is required'; END IF;
  IF nullif(trim(coalesce(p_customer_phone, '')), '') IS NULL AND nullif(trim(coalesce(p_customer_email, '')), '') IS NULL THEN RAISE EXCEPTION 'Mobile number or email is required'; END IF;
  IF p_starts_at <= now() THEN RAISE EXCEPTION 'Appointment must be in the future'; END IF;

  SELECT * INTO v_gw FROM public.payment_gateway_connections
  WHERE organization_id = org_id AND provider IN ('razorpay', 'cashfree', 'upi_direct') AND status IN ('test', 'live')
  ORDER BY CASE status WHEN 'live' THEN 0 ELSE 1 END, updated_at DESC LIMIT 1;
  IF v_gw.id IS NULL THEN RAISE EXCEPTION 'Online payment is not available'; END IF;

  SELECT a.id INTO v_assignment_id FROM public.provider_location_assignments a WHERE a.organization_id = org_id AND a.resource_id = p_resource_id AND a.location_id = p_location_id AND a.active
    AND (p_starts_at AT TIME ZONE 'Asia/Kolkata')::date >= a.effective_from AND (a.effective_to IS NULL OR (p_starts_at AT TIME ZONE 'Asia/Kolkata')::date <= a.effective_to);
  SELECT coalesce(x.duration_minutes, s.duration_minutes), coalesce(x.buffer_minutes, s.buffer_minutes), coalesce(x.price_paise, s.price_paise), x.deposit_paise, x.allowed_payment_modes
  INTO duration_mins, buffer_mins, price_paise, deposit_paise, allowed_modes FROM public.provider_location_services x JOIN public.organization_services s ON s.id = x.service_id
  WHERE x.assignment_id = v_assignment_id AND x.service_id = p_service_id AND x.active AND s.active AND s.booking_enabled;
  SELECT timezone INTO tz FROM public.booking_resources WHERE id = p_resource_id AND organization_id = org_id AND active;
  IF duration_mins IS NULL OR tz IS NULL THEN RAISE EXCEPTION 'Invalid booking selection'; END IF;
  IF NOT (p_selected_payment_mode = ANY(allowed_modes)) THEN RAISE EXCEPTION 'This payment option is not enabled by the clinic'; END IF;
  amount_paise := CASE WHEN p_selected_payment_mode = 'deposit_online' THEN deposit_paise ELSE price_paise END;
  IF amount_paise IS NULL OR amount_paise <= 0 OR price_paise IS NULL OR amount_paise > price_paise THEN RAISE EXCEPTION 'Invalid payment amount'; END IF;
  local_start := p_starts_at AT TIME ZONE tz;
  SELECT exists(SELECT 1 FROM public.availability_rules r WHERE r.organization_id = org_id AND r.resource_id = p_resource_id AND r.active
    AND r.weekday = extract(dow FROM local_start)::int AND (r.effective_from IS NULL OR local_start::date >= r.effective_from) AND (r.effective_to IS NULL OR local_start::date <= r.effective_to)
    AND (r.location_id = p_location_id OR (r.location_id IS NULL AND NOT exists(SELECT 1 FROM public.availability_rules e WHERE e.organization_id = org_id AND e.resource_id = p_resource_id AND e.location_id = p_location_id AND e.active AND e.weekday = extract(dow FROM local_start)::int AND (e.effective_from IS NULL OR local_start::date >= e.effective_from) AND (e.effective_to IS NULL OR local_start::date <= e.effective_to))))
    AND local_start::time >= r.start_time AND local_start::time + make_interval(mins => duration_mins + buffer_mins) <= r.end_time
    AND mod((extract(epoch FROM (local_start::time - r.start_time)) / 60)::int, r.slot_interval_minutes) = 0) INTO valid_rule;
  IF NOT valid_rule THEN RAISE EXCEPTION 'Selected time is not available'; END IF;
  expires := now() + interval '10 minutes';

  INSERT INTO public.appointments(organization_id, resource_id, location_id, service_id, customer_name, customer_phone, customer_email, starts_at, ends_at, status, source, notes, hold_expires_at, payment_status,
    patient_age, health_concern, patient_locality, patient_pincode, patient_summary, care_communications_consent, marketing_consent)
  VALUES(org_id, p_resource_id, p_location_id, p_service_id, trim(p_customer_name), nullif(trim(coalesce(p_customer_phone, '')), ''), nullif(trim(coalesce(p_customer_email, '')), ''),
    p_starts_at, p_starts_at + make_interval(mins => duration_mins + buffer_mins), 'payment_pending', 'web', nullif(trim(coalesce(p_notes, '')), ''), expires, 'pending',
    v_age, nullif(trim(coalesce(p_intake->>'health_concern', '')), ''), nullif(trim(coalesce(p_intake->>'locality', '')), ''), v_pincode,
    nullif(trim(coalesce(p_intake->>'summary', '')), ''), true, coalesce((p_intake->>'marketing_consent')::boolean, false))
  RETURNING id INTO new_id;

  token := encode(extensions.gen_random_bytes(24), 'hex');
  reference := 'OMNI-' || upper(substr(replace(new_id::text, '-', ''), 1, 8));
  INSERT INTO private.customer_booking_access(appointment_id, booking_reference, token_hash) VALUES(new_id, reference, extensions.digest(convert_to(token, 'UTF8'), 'sha256'));

  INSERT INTO public.booking_payments(organization_id, appointment_id, provider, settlement_mode, settled_to_account, payment_mode, amount_paise, status, expires_at)
  VALUES(
    org_id, new_id, v_gw.provider, v_gw.settlement_mode,
    coalesce(v_gw.split_account_id, v_gw.upi_vpa, 'clinic_direct'),
    p_selected_payment_mode, amount_paise, 'created', expires
  )
  RETURNING id INTO payment_id;

  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
  VALUES(org_id, new_id, 'payment_hold_created', 'customer', jsonb_build_object('expires_at', expires, 'amount_paise', amount_paise, 'payment_mode', p_selected_payment_mode, 'provider', v_gw.provider, 'settlement_mode', v_gw.settlement_mode));

  result := jsonb_build_object(
    'organization_id', org_id, 'appointment_id', new_id, 'payment_id', payment_id, 'booking_reference', reference, 'manage_token', token,
    'amount_paise', amount_paise, 'currency', 'INR', 'payment_mode', p_selected_payment_mode,
    'expires_at', expires, 'starts_at', p_starts_at, 'ends_at', p_starts_at + make_interval(mins => duration_mins + buffer_mins)
  );
  RETURN result;
EXCEPTION WHEN exclusion_violation THEN RAISE EXCEPTION 'That time was just booked. Please choose another slot';
END;
$$;

-- Direct UPI payment confirmation (locks slot as confirmed, payment_status='pending' for reception UTR reconciliation)
CREATE OR REPLACE FUNCTION public.confirm_public_upi_payment(
  p_booking_reference text,
  p_manage_token text,
  p_upi_utr text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_appointment_id uuid;
  v_org_id uuid;
  v_utr text := upper(regexp_replace(coalesce(p_upi_utr, ''), '[^A-Za-z0-9]', '', 'g'));
  v_result jsonb;
BEGIN
  IF length(v_utr) < 8 OR length(v_utr) > 32 THEN
    RAISE EXCEPTION 'Enter a valid UPI UTR / transaction reference (8-32 characters)';
  END IF;

  SELECT c.appointment_id INTO v_appointment_id FROM private.customer_booking_access c
  WHERE c.booking_reference = upper(trim(p_booking_reference))
    AND c.token_hash = extensions.digest(convert_to(p_manage_token, 'UTF8'), 'sha256');
  IF v_appointment_id IS NULL THEN RAISE EXCEPTION 'Payment hold not found'; END IF;

  UPDATE public.booking_payments p
  SET status = 'authorized',
      upi_utr = v_utr,
      provider_payment_id = 'UPI-' || v_utr,
      updated_at = now()
  FROM public.appointments a
  WHERE p.appointment_id = v_appointment_id AND a.id = p.appointment_id
    AND p.provider = 'upi_direct' AND p.status = 'created'
    AND a.status = 'payment_pending' AND a.hold_expires_at > now()
  RETURNING p.organization_id INTO v_org_id;

  IF v_org_id IS NULL THEN RAISE EXCEPTION 'Direct UPI payment hold expired or already submitted'; END IF;

  UPDATE public.appointments
  SET status = 'confirmed',
      payment_status = 'pending',
      notes = coalesce(notes || E'\n', '') || '[Direct Clinic UPI UTR: ' || v_utr || ']',
      hold_expires_at = NULL,
      updated_at = now()
  WHERE id = v_appointment_id;

  INSERT INTO public.appointment_events(organization_id, appointment_id, event_type, actor_type, details)
  VALUES(v_org_id, v_appointment_id, 'payment_confirmed', 'customer', jsonb_build_object('provider', 'upi_direct', 'upi_utr', v_utr));

  PERFORM private.queue_appointment_reminders(v_appointment_id);

  SELECT jsonb_build_object(
    'appointment_id', a.id, 'booking_reference', upper(trim(p_booking_reference)),
    'starts_at', a.starts_at, 'ends_at', a.ends_at, 'status', a.status, 'payment_status', a.payment_status, 'upi_utr', v_utr
  ) INTO v_result FROM public.appointments a WHERE a.id = v_appointment_id;

  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.confirm_public_upi_payment(text, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_public_upi_payment(text, text, text) TO service_role;

NOTIFY pgrst, 'reload schema';
