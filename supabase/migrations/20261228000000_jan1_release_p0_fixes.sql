-- Consolidated Jan 1st Release P0/P1 Database & Security Fixes

-- 1. Allow 'walk_in' source in appointments_source_check (Quick Actions walk-in tokens)
ALTER TABLE public.appointments DROP CONSTRAINT IF EXISTS appointments_source_check;
ALTER TABLE public.appointments
  ADD CONSTRAINT appointments_source_check
  CHECK (source = ANY (ARRAY[
    'dashboard'::text,
    'whatsapp'::text,
    'instagram'::text,
    'web'::text,
    'import'::text,
    'voice'::text,
    'Voice'::text,
    'walk_in'::text
  ]));

-- Ensure attribution_metadata exists on appointments for server-verified public attribution RPC
ALTER TABLE public.appointments
  ADD COLUMN IF NOT EXISTS attribution_metadata jsonb;

-- 2. Fix activate_saas_subscription: onboarding_profiles column is primary_phone (not phone)
CREATE OR REPLACE FUNCTION public.activate_saas_subscription(
  p_provider_order_id text,
  p_provider_payment_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_order public.saas_billing_orders%rowtype;
  v_plan public.saas_plans%rowtype;
  v_org public.organizations%rowtype;
  v_start timestamptz := now();
  v_end timestamptz := now() + interval '1 month';
  v_geo_enabled boolean := false;
  v_addon_requested boolean := false;
  v_branch_count integer := 1;
  v_features jsonb;
  v_max_locations integer := 1;
  v_voice_enabled boolean := false;
BEGIN
  SELECT * INTO v_order FROM public.saas_billing_orders
  WHERE provider_order_id = p_provider_order_id FOR UPDATE;
  IF v_order.id IS NULL THEN RAISE EXCEPTION 'Billing order not found'; END IF;
  IF v_order.status = 'paid' THEN
    IF v_order.provider_payment_id <> p_provider_payment_id THEN RAISE EXCEPTION 'Payment reference mismatch'; END IF;
    RETURN jsonb_build_object('status', 'active', 'plan_id', v_order.plan_id, 'period_end', v_order.period_end);
  END IF;
  IF v_order.status <> 'pending' THEN RAISE EXCEPTION 'Billing order is not payable'; END IF;
  IF EXISTS (SELECT 1 FROM public.saas_billing_orders WHERE provider_payment_id = p_provider_payment_id AND id <> v_order.id) THEN
    RAISE EXCEPTION 'Payment reference already used';
  END IF;

  SELECT * INTO v_plan FROM public.saas_plans WHERE id = v_order.plan_id AND active;
  IF v_plan.id IS NULL THEN RAISE EXCEPTION 'Plan is unavailable'; END IF;

  v_addon_requested := coalesce((v_order.metadata->>'include_geo_addon')::boolean, false);
  v_geo_enabled := coalesce((v_plan.features->>'geo_ai_growth')::boolean, false) OR v_addon_requested;

  IF v_geo_enabled THEN
    v_branch_count := greatest(1, least(50, coalesce((v_order.metadata->>'branch_count')::integer, v_plan.max_locations)));
    v_max_locations := greatest(v_plan.max_locations, v_branch_count);
  ELSE
    v_max_locations := v_plan.max_locations;
  END IF;

  v_features := coalesce(v_plan.features, '{}'::jsonb);
  IF v_geo_enabled THEN
    v_features := v_features || jsonb_build_object(
      'geo_ai_growth', true,
      'google_reviews_enabled', true
    );
  END IF;
  v_voice_enabled := coalesce((v_features->>'voice_ai_agent')::boolean, false)
    OR coalesce((v_features->>'ai_voice_enabled')::boolean, false)
    OR v_plan.id = 'payg';

  UPDATE public.saas_billing_orders
  SET status = 'paid',
      provider_payment_id = p_provider_payment_id,
      paid_at = v_start,
      period_start = v_start,
      period_end = v_end,
      updated_at = v_start
  WHERE id = v_order.id;

  UPDATE public.entitlements
  SET plan_id = v_plan.id,
      max_workspaces = v_max_locations,
      max_seats = v_plan.max_seats,
      conversations_quota = v_plan.conversations_quota,
      channels = v_plan.channels,
      features = v_features,
      status = 'active',
      trial_ends_at = NULL,
      current_period_end = v_end,
      grace_ends_at = v_end + interval '3 days',
      voice_minutes_used = 0,
      voice_cycle_started_at = v_start,
      voice_minutes_quota_override = NULL,
      cancel_at_period_end = false,
      updated_at = v_start
  WHERE organization_id = v_order.organization_id;

  IF NOT FOUND THEN
    INSERT INTO public.entitlements(
      organization_id, plan_id, max_workspaces, max_seats, conversations_quota,
      channels, features, status, trial_ends_at, current_period_end, grace_ends_at,
      voice_minutes_used, voice_cycle_started_at
    ) VALUES (
      v_order.organization_id, v_plan.id, v_max_locations, v_plan.max_seats,
      v_plan.conversations_quota, v_plan.channels, v_features, 'active',
      NULL, v_end, v_end + interval '3 days', 0, v_start
    );
  END IF;

  UPDATE public.organizations
  SET geo_audit_enabled = v_geo_enabled,
      premium_admin_agent_active = coalesce((v_features->>'admin_watchdog_agent')::boolean, false),
      premium_growth_agent_active = coalesce((v_features->>'growth_officer_agent')::boolean, false),
      morning_brief_enabled = coalesce((v_features->>'morning_brief')::boolean, false),
      updated_at = v_start
  WHERE id = v_order.organization_id
  RETURNING * INTO v_org;

  IF v_voice_enabled AND v_org.id IS NOT NULL THEN
    INSERT INTO public.voice_agent_configs (
      org_id, clinic_name, virtual_number, receptionist_phone, bot_name, is_active, onboarding_completed
    ) VALUES (
      v_org.id,
      coalesce(nullif(trim(v_org.name), ''), 'Synthycon Clinic'),
      '',
      coalesce((SELECT primary_phone FROM public.onboarding_profiles WHERE organization_id = v_org.id LIMIT 1), ''),
      'Maya',
      true,
      false
    )
    ON CONFLICT (org_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'status', 'active',
    'plan_id', v_plan.id,
    'plan_name', v_plan.name,
    'geo_ai_growth', v_geo_enabled,
    'branches', v_max_locations,
    'voice_minutes_quota', v_plan.voice_minutes_quota,
    'period_start', v_start,
    'period_end', v_end
  );
END;
$$;

REVOKE ALL ON FUNCTION public.activate_saas_subscription(text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_saas_subscription(text, text) TO service_role;

-- 3. Harden set_initial_trial_plan against repeat quota resets & mid-trial tier-hopping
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
  v_org_extra jsonb;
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

  SELECT extra INTO v_org_extra FROM public.organizations WHERE id = p_organization_id FOR UPDATE;
  IF coalesce((v_org_extra->>'trial_plan_locked')::boolean, false)
     OR (v_ent.trial_started_at IS NOT NULL AND now() > v_ent.trial_started_at + interval '15 minutes')
     OR coalesce(v_ent.voice_minutes_used, 0) > 0 THEN
    RETURN jsonb_build_object('skipped', true, 'reason', 'trial_plan_locked', 'plan_id', v_ent.plan_id);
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
      voice_minutes_used = coalesce(v_ent.voice_minutes_used, 0),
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
      extra = coalesce(extra, '{}'::jsonb) || jsonb_build_object('trial_plan_locked', true),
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

-- 4. Lock down payment_gateway_connections direct writes, anon grants, and vault_secret_id exposure
REVOKE ALL ON TABLE public.payment_gateway_connections FROM anon;
REVOKE INSERT, UPDATE, DELETE, SELECT ON TABLE public.payment_gateway_connections FROM authenticated;
GRANT SELECT (
  id, organization_id, provider, settlement_mode, status, account_label,
  public_key_id, split_account_id, platform_fee_bps, upi_vpa,
  upi_merchant_name, settlement_bank_last4, settlement_ifsc,
  last_verified_at, created_at, updated_at
) ON TABLE public.payment_gateway_connections TO authenticated;

DROP POLICY IF EXISTS "owners create payment gateway status" ON public.payment_gateway_connections;
DROP POLICY IF EXISTS "owners delete payment gateway status" ON public.payment_gateway_connections;
DROP POLICY IF EXISTS "owners update payment gateway status" ON public.payment_gateway_connections;
DROP POLICY IF EXISTS "members read payment gateway status" ON public.payment_gateway_connections;
CREATE POLICY "members read payment gateway status"
  ON public.payment_gateway_connections FOR SELECT TO authenticated
  USING (private.is_organization_member(organization_id, 'admin'));

-- 5. Lock down gbp_connections refresh_token_encrypted column from authenticated roles
REVOKE ALL ON TABLE public.gbp_connections FROM anon;
REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLE public.gbp_connections FROM authenticated;
GRANT SELECT (
  id, organization_id, location_id, google_account_id, gbp_location_name,
  pubsub_topic_name, api_status, qpm_limit, last_synced_at, last_error,
  connected_by, created_at, updated_at
) ON TABLE public.gbp_connections TO authenticated;

DROP POLICY IF EXISTS "gbp_connections_member_read" ON public.gbp_connections;
CREATE POLICY "gbp_connections_member_read"
  ON public.gbp_connections FOR SELECT TO authenticated
  USING (private.is_organization_member(organization_id, 'admin'));

DROP POLICY IF EXISTS "gbp_connections_admin_manage" ON public.gbp_connections;

-- 6. Prevent UTR replay and unverified UPI slot-locking DoS
CREATE UNIQUE INDEX IF NOT EXISTS idx_booking_payments_org_upi_utr_unique
  ON public.booking_payments (organization_id, upi_utr)
  WHERE upi_utr IS NOT NULL;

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
  v_customer_phone text;
  v_pending_count integer := 0;
  v_utr text := upper(regexp_replace(coalesce(p_upi_utr, ''), '[^A-Za-z0-9]', '', 'g'));
  v_result jsonb;
BEGIN
  IF length(v_utr) < 8 OR length(v_utr) > 32 THEN
    RAISE EXCEPTION 'Enter a valid UPI UTR / transaction reference (8-32 characters)';
  END IF;

  SELECT c.appointment_id INTO v_appointment_id
  FROM private.customer_booking_access c
  WHERE c.booking_reference = upper(trim(p_booking_reference))
    AND c.token_hash = extensions.digest(convert_to(p_manage_token, 'UTF8'), 'sha256');
  IF v_appointment_id IS NULL THEN
    RAISE EXCEPTION 'Payment hold not found';
  END IF;

  SELECT a.organization_id, a.customer_phone
  INTO v_org_id, v_customer_phone
  FROM public.appointments a
  WHERE a.id = v_appointment_id;

  IF EXISTS (
    SELECT 1 FROM public.booking_payments
    WHERE organization_id = v_org_id AND upi_utr = v_utr
  ) THEN
    RAISE EXCEPTION 'This UPI UTR reference has already been submitted';
  END IF;

  IF nullif(trim(coalesce(v_customer_phone, '')), '') IS NOT NULL THEN
    SELECT count(*) INTO v_pending_count
    FROM public.appointments a
    JOIN public.booking_payments p ON p.appointment_id = a.id
    WHERE a.organization_id = v_org_id
      AND a.customer_phone = v_customer_phone
      AND a.payment_status = 'pending'
      AND p.provider = 'upi_direct'
      AND p.status = 'authorized'
      AND a.created_at > now() - interval '24 hours';
    IF v_pending_count >= 2 THEN
      RAISE EXCEPTION 'You already have pending unverified Direct UPI bookings awaiting clinic confirmation';
    END IF;
  END IF;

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

  IF v_org_id IS NULL THEN
    RAISE EXCEPTION 'Direct UPI payment hold expired or already submitted';
  END IF;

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

-- 7. Enforce visiting doctor pay_at_clinic lock in create_public_payment_intent_v3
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
  IF EXISTS (
    SELECT 1 FROM public.doctor_clinic_links dcl
    WHERE dcl.organization_id = org_id
      AND dcl.resource_id = p_resource_id
      AND dcl.status = 'active'
      AND dcl.payment_mode = 'pay_at_clinic'
  ) THEN
    RAISE EXCEPTION 'Visiting doctor appointments are settled directly at the clinic';
  END IF;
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

REVOKE ALL ON FUNCTION public.create_public_payment_intent_v3(text, uuid, uuid, uuid, text, text, text, timestamptz, text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_public_payment_intent_v3(text, uuid, uuid, uuid, text, text, text, timestamptz, text, text, jsonb) TO service_role;

-- 8. Close double-debit idempotency gap in debit_patient_voice_call_run
CREATE UNIQUE INDEX IF NOT EXISTS idx_patient_voice_tx_call_debit_unique
  ON public.patient_voice_wallet_transactions (call_run_id, tx_type)
  WHERE call_run_id IS NOT NULL AND tx_type = 'call_debit';

CREATE OR REPLACE FUNCTION public.debit_patient_voice_call_run(
  p_call_run_id uuid,
  p_duration_seconds integer,
  p_final_status text,
  p_dtmf_or_intent text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
declare
  v_run public.patient_ai_voice_call_runs%rowtype;
  v_rem public.patient_ai_voice_reminders%rowtype;
  v_wallet public.patient_voice_wallets%rowtype;
  v_pulses integer := 0;
  v_pulse_rate integer := 200;
  v_cost integer := 0;
  v_new_balance integer := 0;
  v_call2_at timestamptz;
begin
  select * into v_run from public.patient_ai_voice_call_runs where id = p_call_run_id for update;
  if v_run.id is null then raise exception 'Call run not found'; end if;

  if v_run.billed_paise > 0
     or v_run.status in ('answered', 'snoozed', 'confirmed', 'missed', 'skipped_confirmed', 'skipped_low_balance', 'dry_run', 'failed') then
    select * into v_wallet from public.patient_voice_wallets where account_id = v_run.account_id;
    return jsonb_build_object(
      'already_processed', true,
      'billed_paise', v_run.billed_paise,
      'balance_paise', coalesce(v_wallet.balance_paise, 0)
    );
  end if;

  select * into v_rem from public.patient_ai_voice_reminders where id = v_run.reminder_id;
  select * into v_wallet from public.patient_voice_wallets where account_id = v_run.account_id for update;

  if p_duration_seconds > 0 and p_final_status in ('answered', 'confirmed', 'snoozed') and v_wallet.account_id is not null then
    v_pulses := greatest(1, ceil(p_duration_seconds::numeric / 30.0)::integer);
    v_pulse_rate := ceil(v_wallet.active_rate_per_min_paise::numeric / 2.0)::integer;
    v_cost := least(v_wallet.balance_paise, v_pulses * v_pulse_rate);

    update public.patient_voice_wallets
    set balance_paise = balance_paise - v_cost,
        total_calls_completed = total_calls_completed + 1,
        updated_at = now()
    where account_id = v_run.account_id
    returning balance_paise into v_new_balance;

    if v_cost > 0 then
      insert into public.patient_voice_wallet_transactions(
        account_id, tx_type, amount_paise, call_run_id, status, metadata
      ) values (
        v_run.account_id,
        'call_debit',
        -v_cost,
        v_run.id,
        'completed',
        jsonb_build_object(
          'call_stage', v_run.call_stage,
          'duration_seconds', p_duration_seconds,
          'pulses', v_pulses,
          'pulse_rate_paise', v_pulse_rate
        )
      )
      on conflict (call_run_id, tx_type) where call_run_id is not null and tx_type = 'call_debit' do nothing;
    end if;
  else
    v_new_balance := coalesce(v_wallet.balance_paise, 0);
  end if;

  update public.patient_ai_voice_call_runs
  set status = p_final_status,
      duration_seconds = greatest(0, p_duration_seconds),
      billed_pulses = v_pulses,
      billed_paise = v_cost,
      dtmf_or_intent = p_dtmf_or_intent,
      updated_at = now()
  where id = v_run.id;

  if p_final_status = 'confirmed' and v_rem.id is not null then
    update public.patient_ai_voice_reminders
    set streak_count = streak_count + 1,
        updated_at = now()
    where id = v_rem.id;
  end if;

  if v_run.call_stage = 1 and v_rem.id is not null and v_rem.call_2_enabled then
    if v_rem.call_2_mode = 'always_confirm' or p_final_status <> 'confirmed' then
      v_call2_at := now() + make_interval(mins => v_rem.call_2_delay_minutes);
      insert into public.patient_ai_voice_call_runs(
        reminder_id, account_id, run_date, call_stage, scheduled_for, status
      ) values (
        v_rem.id, v_rem.account_id, v_run.run_date, 2, v_call2_at, 'scheduled'
      )
      on conflict (reminder_id, run_date, call_stage) do nothing;
    else
      insert into public.patient_ai_voice_call_runs(
        reminder_id, account_id, run_date, call_stage, scheduled_for, status
      ) values (
        v_rem.id, v_rem.account_id, v_run.run_date, 2, now(), 'skipped_confirmed'
      )
      on conflict (reminder_id, run_date, call_stage) do nothing;
    end if;
  end if;

  return jsonb_build_object(
    'status', p_final_status,
    'billed_paise', v_cost,
    'billed_pulses', v_pulses,
    'balance_paise', v_new_balance
  );
end;
$$;

REVOKE ALL ON FUNCTION public.debit_patient_voice_call_run(uuid, integer, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.debit_patient_voice_call_run(uuid, integer, text, text) TO service_role;

-- 9. Fix set_runtime_control (drop nonexistent agents.role, add ENABLE_ACTIVE_BILLING, isolate platform keys)
CREATE OR REPLACE FUNCTION public.set_runtime_control (
    p_control_key text,
    p_is_enabled boolean,
    p_scope text DEFAULT 'global',
    p_organization_id uuid DEFAULT NULL,
    p_reason text DEFAULT NULL,
    p_expected_version int DEFAULT NULL,
    p_expires_at timestamptz DEFAULT NULL,
    p_is_emergency boolean DEFAULT false,
    p_actor_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_is_service_role boolean := (auth.role() = 'service_role');
    v_caller_id uuid;
    v_existing RECORD;
    v_old_value boolean;
    v_old_version int;
    v_new_version int;
    v_result jsonb;
BEGIN
    IF v_is_service_role THEN
        v_caller_id := coalesce(p_actor_id, auth.uid());
    ELSE
        v_caller_id := auth.uid();
        IF v_caller_id IS NULL THEN
            RAISE EXCEPTION 'Authentication required. Anonymous actor impersonation is strictly prohibited.' USING ERRCODE = '42501';
        END IF;
    END IF;

    IF p_control_key NOT IN (
        'WORKER_ENABLED',
        'WHATSAPP_INBOUND_WORKER_ENABLED',
        'APPOINTMENT_REMINDER_WORKER_ENABLED',
        'CARE_REMINDER_WORKER_ENABLED',
        'CAMPAIGN_WORKER_ENABLED',
        'CAMPAIGN_DISPATCH_WORKER_ENABLED',
        'AUTOMATION_RUNNER_WORKER_ENABLED',
        'DOCTOR_QUEUE_WORKER_ENABLED',
        'DEVICE_PUSH_WORKER_ENABLED',
        'DEPOSIT_ACCEPTANCE_WORKER_ENABLED',
        'ROSTER_DISPATCH_WORKER_ENABLED',
        'GROWTH_OFFICER_WORKER_ENABLED',
        'TOKEN_HEALTH_WORKER_ENABLED',
        'VOICE_PILOT_KILL_SWITCH',
        'VOICE_PROVIDER_FALLBACK',
        'RECORD_AND_DEDUCT_METERING',
        'ENABLE_ACTIVE_BILLING',
        'EMERGENCY_OVERRIDE'
    ) THEN
        RAISE EXCEPTION 'Control key % is not in the allowed runtime controls list.', p_control_key USING ERRCODE = '22023';
    END IF;

    IF p_scope = 'global' OR p_control_key IN (
        'WORKER_ENABLED',
        'VOICE_PILOT_KILL_SWITCH',
        'VOICE_PROVIDER_FALLBACK',
        'RECORD_AND_DEDUCT_METERING',
        'ENABLE_ACTIVE_BILLING',
        'EMERGENCY_OVERRIDE'
    ) THEN
        IF NOT v_is_service_role THEN
            IF v_caller_id IS NULL OR NOT EXISTS (
                SELECT 1 FROM private.platform_operators po
                WHERE po.user_id = v_caller_id AND po.active
            ) THEN
                RAISE EXCEPTION 'Platform operator authorization required for global/billing controls.' USING ERRCODE = '42501';
            END IF;
        END IF;
    ELSIF p_scope = 'tenant' THEN
        IF p_organization_id IS NULL THEN
            RAISE EXCEPTION 'organization_id is strictly required when scope is tenant.' USING ERRCODE = '22023';
        END IF;
        IF NOT v_is_service_role THEN
            IF v_caller_id IS NULL OR NOT EXISTS (
                SELECT 1 FROM public.agents a
                WHERE a.organization_id = p_organization_id
                  AND a.user_id = v_caller_id
                  AND coalesce(a.ai, false) = false
                  AND coalesce(a.extra->>'status', 'active') = 'active'
                  AND CASE coalesce(a.extra->>'role', 'member')
                        WHEN 'owner' THEN 30
                        WHEN 'admin' THEN 20
                        ELSE 10
                      END >= 20
            ) THEN
                RAISE EXCEPTION 'Tenant admin or owner authorization required for organization %.', p_organization_id USING ERRCODE = '42501';
            END IF;
        END IF;
    ELSE
        RAISE EXCEPTION 'Invalid scope: %. Must be either global or tenant.', p_scope USING ERRCODE = '22023';
    END IF;

    IF p_reason IS NULL OR length(trim(p_reason)) < 5 THEN
        RAISE EXCEPTION 'A descriptive reason (min 5 chars) is strictly required to modify runtime controls.' USING ERRCODE = '22023';
    END IF;

    IF p_is_emergency AND (p_expires_at IS NULL OR p_expires_at <= now()) THEN
        RAISE EXCEPTION 'Emergency overrides strictly require a future expiration timestamp (expires_at).' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_existing
    FROM public.system_runtime_controls
    WHERE control_key = p_control_key
      AND ((p_organization_id IS NULL AND organization_id IS NULL) OR organization_id = p_organization_id)
    FOR UPDATE;

    IF FOUND THEN
        v_old_value := v_existing.is_enabled;
        v_old_version := v_existing.version;
        IF p_expected_version IS NOT NULL AND v_old_version <> p_expected_version THEN
            RAISE EXCEPTION 'Optimistic concurrency failure: expected version % does not match current version %.', p_expected_version, v_old_version USING ERRCODE = 'P0002';
        END IF;
        v_new_version := v_old_version + 1;
        UPDATE public.system_runtime_controls
        SET is_enabled = p_is_enabled,
            scope = p_scope,
            reason = p_reason,
            updated_by = coalesce(v_caller_id::text, 'service_role'),
            version = v_new_version,
            expires_at = p_expires_at,
            updated_at = now()
        WHERE id = v_existing.id
        RETURNING to_jsonb(system_runtime_controls.*) INTO v_result;
    ELSE
        v_old_value := NULL;
        v_old_version := 0;
        v_new_version := 1;
        IF p_expected_version IS NOT NULL AND p_expected_version <> 0 THEN
            RAISE EXCEPTION 'Optimistic concurrency failure: record does not exist but expected version was %.', p_expected_version USING ERRCODE = 'P0002';
        END IF;
        INSERT INTO public.system_runtime_controls (
            control_key, is_enabled, scope, organization_id, updated_by, reason, version, expires_at
        ) VALUES (
            p_control_key, p_is_enabled, p_scope, p_organization_id, coalesce(v_caller_id::text, 'service_role'), p_reason, v_new_version, p_expires_at
        )
        RETURNING to_jsonb(system_runtime_controls.*) INTO v_result;
    END IF;

    INSERT INTO public.operational_events (
        organization_id, event_source, error_code, safe_message, severity, metadata
    ) VALUES (
        p_organization_id,
        'runtime_control_operator',
        'RUNTIME_CONTROL_UPDATED',
        format('Runtime control %s updated by %s (version %s -> %s): enabled=%s', p_control_key, coalesce(v_caller_id::text, 'service_role'), v_old_version, v_new_version, p_is_enabled),
        CASE WHEN p_is_emergency THEN 'critical' ELSE 'warning' END,
        jsonb_build_object(
            'control_key', p_control_key,
            'previous_value', v_old_value,
            'new_value', p_is_enabled,
            'previous_version', v_old_version,
            'new_version', v_new_version,
            'reason', p_reason,
            'expires_at', p_expires_at,
            'scope', p_scope,
            'is_emergency', p_is_emergency
        )
    );

    RETURN v_result;
END;
$$;

REVOKE INSERT, UPDATE, DELETE ON public.system_runtime_controls FROM anon, authenticated, public;
REVOKE EXECUTE ON FUNCTION public.set_runtime_control(text, boolean, text, uuid, text, int, timestamptz, boolean, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_runtime_control(text, boolean, text, uuid, text, int, timestamptz, boolean, uuid) TO authenticated, service_role;

-- 10. Public booking attribution verification RPC
CREATE OR REPLACE FUNCTION public.record_public_booking_attribution(
  p_booking_reference text,
  p_manage_token text,
  p_attribution jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_appointment_id uuid;
BEGIN
  SELECT c.appointment_id INTO v_appointment_id
  FROM private.customer_booking_access c
  WHERE c.booking_reference = upper(trim(coalesce(p_booking_reference, '')))
    AND c.token_hash = extensions.digest(convert_to(coalesce(p_manage_token, ''), 'UTF8'), 'sha256');
  IF v_appointment_id IS NULL THEN
    RAISE EXCEPTION 'Booking token invalid';
  END IF;

  UPDATE public.appointments
  SET attribution_metadata = coalesce(p_attribution, '{}'::jsonb),
      updated_at = now()
  WHERE id = v_appointment_id;

  RETURN jsonb_build_object('ok', true, 'appointment_id', v_appointment_id);
END;
$$;

REVOKE ALL ON FUNCTION public.record_public_booking_attribution(text, text, jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_public_booking_attribution(text, text, jsonb) TO service_role;

-- 11. Distributed Copilot single-use proposal consumption table & atomic claim RPC
CREATE TABLE IF NOT EXISTS public.copilot_proposal_consumptions (
  idempotency_key text PRIMARY KEY,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  action text NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.copilot_proposal_consumptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.copilot_proposal_consumptions FROM public, anon, authenticated;
GRANT ALL ON TABLE public.copilot_proposal_consumptions TO service_role;

CREATE OR REPLACE FUNCTION public.claim_copilot_proposal_once(
  p_idempotency_key text,
  p_organization_id uuid,
  p_user_id uuid,
  p_action text,
  p_expires_at timestamptz
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_inserted text;
BEGIN
  DELETE FROM public.copilot_proposal_consumptions WHERE expires_at < now() - interval '1 day';

  INSERT INTO public.copilot_proposal_consumptions (
    idempotency_key, organization_id, user_id, action, expires_at
  ) VALUES (
    p_idempotency_key, p_organization_id, p_user_id, p_action, p_expires_at
  )
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING idempotency_key INTO v_inserted;

  RETURN v_inserted IS NOT NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_copilot_proposal_once(text, uuid, uuid, text, timestamptz) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_copilot_proposal_once(text, uuid, uuid, text, timestamptz) TO service_role;

NOTIFY pgrst, 'reload schema';
