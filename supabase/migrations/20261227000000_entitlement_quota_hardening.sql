-- Entitlement, Auto-Provisioning, Monthly Scribe/OCR Quota & Strict Voice Metering Hardening

-- 1. Relax saas_billing_orders provider check so Cashfree orders persist natively
ALTER TABLE public.saas_billing_orders
  DROP CONSTRAINT IF EXISTS saas_billing_orders_provider_check;
ALTER TABLE public.saas_billing_orders
  ADD CONSTRAINT saas_billing_orders_provider_check
  CHECK (provider IN ('razorpay', 'cashfree'));

-- 2. Fix GST breakdown in SaaS invoice issuance trigger
CREATE OR REPLACE FUNCTION private.issue_saas_invoice_after_payment()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_subtotal integer;
  v_tax integer;
BEGIN
  IF new.status = 'paid' AND old.status IS DISTINCT FROM 'paid' THEN
    v_subtotal := coalesce(new.base_amount_paise, round(new.amount_paise / 1.18)::integer);
    v_tax := coalesce(new.gst_amount_paise, greatest(0, new.amount_paise - v_subtotal));
    INSERT INTO public.saas_invoices(
      organization_id, billing_order_id, invoice_number, plan_id,
      subtotal_paise, tax_paise, total_paise, currency, period_start, period_end, metadata
    ) VALUES (
      new.organization_id,
      new.id,
      'ORI-' || to_char(coalesce(new.paid_at, now()) AT TIME ZONE 'Asia/Kolkata', 'YYYYMM') || '-' || lpad(nextval('private.saas_invoice_number_seq')::text, 6, '0'),
      new.plan_id,
      greatest(1, v_subtotal),
      greatest(0, v_tax),
      new.amount_paise,
      new.currency,
      coalesce(new.period_start, now()),
      coalesce(new.period_end, now() + interval '1 month'),
      jsonb_build_object('provider', new.provider, 'provider_payment_id', new.provider_payment_id, 'customer_gstin', new.customer_gstin)
    )
    ON CONFLICT (billing_order_id) DO NOTHING;
  END IF;
  RETURN new;
END;
$$;

-- 3. Complete canonical feature map on ALL 9 plans (including 'free' and explicit false denials)
INSERT INTO public.saas_plans (
  id, name, monthly_price_paise, currency, max_locations, max_seats,
  conversations_quota, voice_minutes_quota, overage_rate_paise,
  monthly_booking_limit, features, active, display_order
)
VALUES
  (
    'free',
    'Visiting Doctor / Free Hook',
    0,
    'INR',
    1,
    2,
    50,
    0,
    NULL,
    50,
    '{
      "basic_booking": true, "network_ids": true, "holiday_cascade": true,
      "whatsapp_concierge": false, "whatsapp_reminders": false, "standard_templates": false,
      "patient_inbox": false, "patient_portal": false, "care_pass": false, "doctor_roster": false,
      "reminders_24h_2h": false, "google_calendar_sync": false, "live_queue": false, "multi_doctor_queue": false,
      "quick_actions": false, "digital_rx": false, "vaccines": false, "rag_knowledge": false,
      "voice_ai_agent": false, "ai_voice_enabled": false, "missed_call_recovery": false, "outbound_voice_recall": false,
      "clinic_copilot": false, "visit_notes_scribe": false, "visit_notes_scribe_capped": false,
      "report_ocr": false, "report_ocr_capped": false, "morning_brief": false,
      "admin_watchdog_agent": false, "growth_officer_agent": false,
      "google_reviews_enabled": false, "geo_ai_growth": false, "standalone_geo": false,
      "campaigns_broadcast": false, "email_campaigns_enabled": false, "custom_branding": false, "oem_control_plane": false
    }'::jsonb,
    true,
    0
  ),
  (
    'starter',
    'Clinic Core',
    99900,
    'INR',
    1,
    9999,
    1500,
    0,
    NULL,
    NULL,
    '{
      "basic_booking": true, "network_ids": true, "holiday_cascade": true,
      "whatsapp_concierge": true, "whatsapp_reminders": true, "standard_templates": true,
      "patient_inbox": true, "patient_portal": true, "care_pass": true, "doctor_roster": true,
      "reminders_24h_2h": true, "google_calendar_sync": true, "live_queue": true, "multi_doctor_queue": true,
      "quick_actions": true, "digital_rx": true, "vaccines": true, "rag_knowledge": true,
      "voice_ai_agent": false, "ai_voice_enabled": false, "missed_call_recovery": false, "outbound_voice_recall": false,
      "clinic_copilot": false, "visit_notes_scribe": false, "visit_notes_scribe_capped": false,
      "report_ocr": false, "report_ocr_capped": false, "morning_brief": false,
      "admin_watchdog_agent": false, "growth_officer_agent": false,
      "google_reviews_enabled": false, "geo_ai_growth": false, "standalone_geo": false,
      "campaigns_broadcast": false, "email_campaigns_enabled": false, "custom_branding": false, "oem_control_plane": false
    }'::jsonb,
    true,
    1
  ),
  (
    'payg',
    'Voice Flex (PAYG)',
    149900,
    'INR',
    1,
    9999,
    2500,
    0,
    650,
    NULL,
    '{
      "basic_booking": true, "network_ids": true, "holiday_cascade": true,
      "whatsapp_concierge": true, "whatsapp_reminders": true, "standard_templates": true,
      "patient_inbox": true, "patient_portal": true, "care_pass": true, "doctor_roster": true,
      "reminders_24h_2h": true, "google_calendar_sync": true, "live_queue": true, "multi_doctor_queue": true,
      "quick_actions": true, "digital_rx": true, "vaccines": true, "rag_knowledge": true,
      "voice_ai_agent": true, "ai_voice_enabled": true, "missed_call_recovery": true, "outbound_voice_recall": true,
      "clinic_copilot": false, "visit_notes_scribe": false, "visit_notes_scribe_capped": false,
      "report_ocr": false, "report_ocr_capped": false, "morning_brief": false,
      "admin_watchdog_agent": false, "growth_officer_agent": false,
      "google_reviews_enabled": false, "geo_ai_growth": false, "standalone_geo": false,
      "campaigns_broadcast": false, "email_campaigns_enabled": false, "custom_branding": false, "oem_control_plane": false
    }'::jsonb,
    true,
    2
  ),
  (
    'voice_starter',
    'Voice Starter',
    299900,
    'INR',
    2,
    9999,
    5000,
    150,
    600,
    NULL,
    '{
      "basic_booking": true, "network_ids": true, "holiday_cascade": true,
      "whatsapp_concierge": true, "whatsapp_reminders": true, "standard_templates": true,
      "patient_inbox": true, "patient_portal": true, "care_pass": true, "doctor_roster": true,
      "reminders_24h_2h": true, "google_calendar_sync": true, "live_queue": true, "multi_doctor_queue": true,
      "quick_actions": true, "digital_rx": true, "vaccines": true, "rag_knowledge": true,
      "voice_ai_agent": true, "ai_voice_enabled": true, "missed_call_recovery": true, "outbound_voice_recall": true,
      "clinic_copilot": true, "visit_notes_scribe": false, "visit_notes_scribe_capped": true,
      "report_ocr": false, "report_ocr_capped": true, "morning_brief": true,
      "admin_watchdog_agent": false, "growth_officer_agent": false,
      "google_reviews_enabled": false, "geo_ai_growth": false, "standalone_geo": false,
      "campaigns_broadcast": false, "email_campaigns_enabled": false, "custom_branding": false, "oem_control_plane": false
    }'::jsonb,
    true,
    3
  ),
  (
    'pro_growth',
    'Pro Growth Suite',
    499900,
    'INR',
    5,
    9999,
    15000,
    300,
    600,
    NULL,
    '{
      "basic_booking": true, "network_ids": true, "holiday_cascade": true,
      "whatsapp_concierge": true, "whatsapp_reminders": true, "standard_templates": true,
      "patient_inbox": true, "patient_portal": true, "care_pass": true, "doctor_roster": true,
      "reminders_24h_2h": true, "google_calendar_sync": true, "live_queue": true, "multi_doctor_queue": true,
      "quick_actions": true, "digital_rx": true, "vaccines": true, "rag_knowledge": true,
      "voice_ai_agent": true, "ai_voice_enabled": true, "missed_call_recovery": true, "outbound_voice_recall": true,
      "clinic_copilot": true, "visit_notes_scribe": true, "visit_notes_scribe_capped": true,
      "report_ocr": true, "report_ocr_capped": true, "morning_brief": true,
      "admin_watchdog_agent": true, "growth_officer_agent": true,
      "google_reviews_enabled": true, "geo_ai_growth": false, "standalone_geo": false,
      "campaigns_broadcast": true, "email_campaigns_enabled": true, "custom_branding": false, "oem_control_plane": false
    }'::jsonb,
    true,
    4
  ),
  (
    'hospital',
    'Hospital & Multi-Branch',
    1499900,
    'INR',
    25,
    9999,
    50000,
    1000,
    550,
    NULL,
    '{
      "basic_booking": true, "network_ids": true, "holiday_cascade": true,
      "whatsapp_concierge": true, "whatsapp_reminders": true, "standard_templates": true,
      "patient_inbox": true, "patient_portal": true, "care_pass": true, "doctor_roster": true,
      "reminders_24h_2h": true, "google_calendar_sync": true, "live_queue": true, "multi_doctor_queue": true,
      "quick_actions": true, "digital_rx": true, "vaccines": true, "rag_knowledge": true,
      "voice_ai_agent": true, "ai_voice_enabled": true, "missed_call_recovery": true, "outbound_voice_recall": true,
      "clinic_copilot": true, "visit_notes_scribe": true, "visit_notes_scribe_capped": true,
      "report_ocr": true, "report_ocr_capped": true, "morning_brief": true,
      "admin_watchdog_agent": true, "growth_officer_agent": true,
      "google_reviews_enabled": true, "geo_ai_growth": false, "standalone_geo": false,
      "campaigns_broadcast": true, "email_campaigns_enabled": true, "custom_branding": true, "oem_control_plane": true
    }'::jsonb,
    true,
    5
  ),
  (
    'specialty_flagship',
    'Specialty Flagship (3 Branches)',
    2199900,
    'INR',
    3,
    9999,
    75000,
    1500,
    500,
    NULL,
    '{
      "basic_booking": true, "network_ids": true, "holiday_cascade": true,
      "whatsapp_concierge": true, "whatsapp_reminders": true, "standard_templates": true,
      "patient_inbox": true, "patient_portal": true, "care_pass": true, "doctor_roster": true,
      "reminders_24h_2h": true, "google_calendar_sync": true, "live_queue": true, "multi_doctor_queue": true,
      "quick_actions": true, "digital_rx": true, "vaccines": true, "rag_knowledge": true,
      "voice_ai_agent": true, "ai_voice_enabled": true, "missed_call_recovery": true, "outbound_voice_recall": true,
      "clinic_copilot": true, "visit_notes_scribe": true, "visit_notes_scribe_capped": true,
      "report_ocr": true, "report_ocr_capped": true, "morning_brief": true,
      "admin_watchdog_agent": true, "growth_officer_agent": true,
      "google_reviews_enabled": true, "geo_ai_growth": true, "standalone_geo": false,
      "campaigns_broadcast": true, "email_campaigns_enabled": true, "custom_branding": true, "oem_control_plane": true
    }'::jsonb,
    true,
    6
  ),
  (
    'network_chain',
    'Diagnostic & Hospital Network',
    4499900,
    'INR',
    10,
    9999,
    200000,
    3500,
    475,
    NULL,
    '{
      "basic_booking": true, "network_ids": true, "holiday_cascade": true,
      "whatsapp_concierge": true, "whatsapp_reminders": true, "standard_templates": true,
      "patient_inbox": true, "patient_portal": true, "care_pass": true, "doctor_roster": true,
      "reminders_24h_2h": true, "google_calendar_sync": true, "live_queue": true, "multi_doctor_queue": true,
      "quick_actions": true, "digital_rx": true, "vaccines": true, "rag_knowledge": true,
      "voice_ai_agent": true, "ai_voice_enabled": true, "missed_call_recovery": true, "outbound_voice_recall": true,
      "clinic_copilot": true, "visit_notes_scribe": true, "visit_notes_scribe_capped": true,
      "report_ocr": true, "report_ocr_capped": true, "morning_brief": true,
      "admin_watchdog_agent": true, "growth_officer_agent": true,
      "google_reviews_enabled": true, "geo_ai_growth": true, "standalone_geo": false,
      "campaigns_broadcast": true, "email_campaigns_enabled": true, "custom_branding": true, "oem_control_plane": true
    }'::jsonb,
    true,
    7
  ),
  (
    'geo_standalone',
    'AI Search (GEO/AEO) Standalone',
    499900,
    'INR',
    1,
    9999,
    0,
    0,
    NULL,
    NULL,
    '{
      "basic_booking": false, "network_ids": false, "holiday_cascade": false,
      "whatsapp_concierge": false, "whatsapp_reminders": false, "standard_templates": false,
      "patient_inbox": false, "patient_portal": false, "care_pass": false, "doctor_roster": false,
      "reminders_24h_2h": false, "google_calendar_sync": false, "live_queue": false, "multi_doctor_queue": false,
      "quick_actions": false, "digital_rx": false, "vaccines": false, "rag_knowledge": false,
      "voice_ai_agent": false, "ai_voice_enabled": false, "missed_call_recovery": false, "outbound_voice_recall": false,
      "clinic_copilot": false, "visit_notes_scribe": false, "visit_notes_scribe_capped": false,
      "report_ocr": false, "report_ocr_capped": false, "morning_brief": false,
      "admin_watchdog_agent": false, "growth_officer_agent": false,
      "google_reviews_enabled": true, "geo_ai_growth": true, "standalone_geo": true,
      "campaigns_broadcast": false, "email_campaigns_enabled": false, "custom_branding": false, "oem_control_plane": false
    }'::jsonb,
    true,
    8
  )
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  monthly_price_paise = EXCLUDED.monthly_price_paise,
  max_locations = EXCLUDED.max_locations,
  max_seats = EXCLUDED.max_seats,
  conversations_quota = EXCLUDED.conversations_quota,
  voice_minutes_quota = EXCLUDED.voice_minutes_quota,
  overage_rate_paise = EXCLUDED.overage_rate_paise,
  monthly_booking_limit = EXCLUDED.monthly_booking_limit,
  features = EXCLUDED.features,
  active = true,
  display_order = EXCLUDED.display_order;

-- 4. Reverse blank-check org defaults from 20261226220000 and resync existing non-Pro active orgs
ALTER TABLE public.organizations
  ALTER COLUMN premium_admin_agent_active SET DEFAULT false,
  ALTER COLUMN premium_growth_agent_active SET DEFAULT false,
  ALTER COLUMN morning_brief_enabled SET DEFAULT false;

UPDATE public.organizations o
SET
  premium_admin_agent_active = CASE
    WHEN e.status = 'trialing' THEN true
    ELSE coalesce((sp.features->>'admin_watchdog_agent')::boolean, false)
  END,
  premium_growth_agent_active = CASE
    WHEN e.status = 'trialing' THEN true
    ELSE coalesce((sp.features->>'growth_officer_agent')::boolean, false)
  END,
  morning_brief_enabled = CASE
    WHEN e.status = 'trialing' THEN true
    ELSE coalesce((sp.features->>'morning_brief')::boolean, false)
  END
FROM public.entitlements e
LEFT JOIN public.saas_plans sp ON sp.id = e.plan_id
WHERE o.id = e.organization_id;

-- 5. Monthly feature usage table & atomic increment RPC (for 150/mo Visit Notes Scribe & 100/mo OCR caps)
CREATE TABLE IF NOT EXISTS public.organization_feature_usage (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  feature_key text NOT NULL,
  month_key text NOT NULL,
  usage_count integer NOT NULL DEFAULT 0 CHECK (usage_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, feature_key, month_key)
);

ALTER TABLE public.organization_feature_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.organization_feature_usage FROM public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.consume_monthly_feature_quota(
  p_organization_id uuid,
  p_feature_key text,
  p_limit integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_month text := to_char(now() AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM');
  v_new_count integer;
  v_curr integer := 0;
BEGIN
  IF p_limit IS NULL OR p_limit < 0 THEN
    RETURN jsonb_build_object('allowed', true, 'current', 0, 'limit', p_limit);
  END IF;

  IF p_limit = 0 THEN
    RETURN jsonb_build_object('allowed', false, 'current', 0, 'limit', 0);
  END IF;

  INSERT INTO public.organization_feature_usage (organization_id, feature_key, month_key, usage_count, updated_at)
  VALUES (p_organization_id, p_feature_key, v_month, 0, now())
  ON CONFLICT (organization_id, feature_key, month_key) DO NOTHING;

  SELECT usage_count INTO v_curr
  FROM public.organization_feature_usage
  WHERE organization_id = p_organization_id
    AND feature_key = p_feature_key
    AND month_key = v_month
  FOR UPDATE;

  IF v_curr >= p_limit THEN
    RETURN jsonb_build_object('allowed', false, 'current', v_curr, 'limit', p_limit, 'month_key', v_month);
  END IF;

  UPDATE public.organization_feature_usage
  SET usage_count = usage_count + 1,
      updated_at = now()
  WHERE organization_id = p_organization_id
    AND feature_key = p_feature_key
    AND month_key = v_month
  RETURNING usage_count INTO v_new_count;

  RETURN jsonb_build_object('allowed', true, 'current', v_new_count, 'limit', p_limit, 'month_key', v_month);
END;
$$;

REVOKE ALL ON FUNCTION public.consume_monthly_feature_quota(uuid, text, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_monthly_feature_quota(uuid, text, integer) TO service_role;

-- 6. Harden initialize_omnirelay_workspace (avoid retired 'launch' array JSONB)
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
BEGIN
  starter_service_name := CASE business_category
    WHEN 'Healthcare' THEN 'Doctor Consultation'
    WHEN 'Restaurants & hospitality' THEN 'Table Reservation'
    WHEN 'Coaching & education' THEN 'Counselling Session'
    WHEN 'Beauty & wellness' THEN 'Studio Consultation'
    ELSE 'Customer Consultation'
  END;

  inferred_location_type := CASE business_category
    WHEN 'Healthcare' THEN 'Clinic'
    WHEN 'Restaurants & hospitality' THEN 'Branch'
    WHEN 'Coaching & education' THEN 'Centre'
    WHEN 'Beauty & wellness' THEN 'Outlet'
    ELSE 'Main'
  END;

  location_label := CASE business_category
    WHEN 'Healthcare' THEN 'Clinic'
    WHEN 'Restaurants & hospitality' THEN 'Outlet'
    WHEN 'Coaching & education' THEN 'Centre'
    WHEN 'Beauty & wellness' THEN 'Outlet'
    ELSE 'Location'
  END;

  INSERT INTO public.onboarding_profiles (
    organization_id, business_category, business_name, timezone, services_offered
  ) VALUES (
    new.id, business_category, new.name, workspace_timezone, jsonb_build_array(starter_service_name)
  ) ON CONFLICT (organization_id) DO NOTHING;

  INSERT INTO public.business_locations (
    organization_id, name, location_type, timezone, created_by
  )
  SELECT new.id, location_label || ' ' || series_number, inferred_location_type,
    workspace_timezone, (SELECT auth.uid())
  FROM generate_series(1, location_count) AS series_number
  ON CONFLICT (organization_id, name) DO NOTHING;

  INSERT INTO public.organization_services (
    organization_id, name, service_type, duration_minutes
  ) VALUES (
    new.id, starter_service_name, lower(replace(business_category, ' ', '_')),
    CASE WHEN business_category = 'Restaurants & hospitality' THEN 90 ELSE 30 END
  ) ON CONFLICT (organization_id, name) DO NOTHING;

  SELECT coalesce(features, '{}'::jsonb) INTO v_starter_features FROM public.saas_plans WHERE id = 'starter';

  INSERT INTO public.entitlements (
    organization_id, plan_id, max_workspaces, max_seats, conversations_quota,
    channels, features, white_label, status, trial_started_at, trial_ends_at,
    voice_minutes_used, voice_cycle_started_at
  ) VALUES (
    new.id, 'starter', 1, 9999, 1500, '["whatsapp"]'::jsonb,
    coalesce(v_starter_features, '{}'::jsonb),
    false, 'trialing', now(), now() + interval '7 days',
    0, now()
  ) ON CONFLICT (organization_id) DO NOTHING;

  RETURN new;
END;
$$;

-- 7. Harden activate_saas_subscription (atomic cycle reset, anti-50-branch tamper lock, full flag sync, auto voice row)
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
    OR coalesce((v_features->>'ai_voice_enabled')::boolean, false);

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

  -- Sync organization capability flags cleanly on BOTH upgrades and downgrades
  UPDATE public.organizations
  SET geo_audit_enabled = v_geo_enabled,
      premium_admin_agent_active = coalesce((v_features->>'admin_watchdog_agent')::boolean, false),
      premium_growth_agent_active = coalesce((v_features->>'growth_officer_agent')::boolean, false),
      morning_brief_enabled = coalesce((v_features->>'morning_brief')::boolean, false),
      updated_at = v_start
  WHERE id = v_order.organization_id
  RETURNING * INTO v_org;

  -- Auto-provision default voice_agent_configs row when unlocking any Voice AI plan
  IF v_voice_enabled AND v_org.id IS NOT NULL THEN
    INSERT INTO public.voice_agent_configs (
      org_id, clinic_name, virtual_number, receptionist_phone, bot_name, is_active, onboarding_completed
    ) VALUES (
      v_org.id,
      coalesce(nullif(trim(v_org.name), ''), 'Synthycon Clinic'),
      '',
      coalesce((SELECT phone FROM public.onboarding_profiles WHERE organization_id = v_org.id LIMIT 1), ''),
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

-- 8. Atomic Free Plan Switch / Downgrade RPC (clears paid & GEO flags)
CREATE OR REPLACE FUNCTION public.activate_free_saas_plan(
  p_organization_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_plan public.saas_plans%rowtype;
  v_start timestamptz := now();
BEGIN
  SELECT * INTO v_plan FROM public.saas_plans WHERE id = 'free' AND active;
  IF v_plan.id IS NULL THEN RAISE EXCEPTION 'Free plan row missing'; END IF;

  UPDATE public.entitlements
  SET plan_id = 'free',
      max_workspaces = v_plan.max_locations,
      max_seats = v_plan.max_seats,
      conversations_quota = v_plan.conversations_quota,
      channels = v_plan.channels,
      features = v_plan.features,
      status = 'active',
      trial_ends_at = NULL,
      current_period_end = NULL,
      grace_ends_at = NULL,
      voice_minutes_used = 0,
      voice_cycle_started_at = v_start,
      voice_minutes_quota_override = NULL,
      cancel_at_period_end = false,
      updated_at = v_start
  WHERE organization_id = p_organization_id;

  UPDATE public.organizations
  SET geo_audit_enabled = false,
      premium_admin_agent_active = false,
      premium_growth_agent_active = false,
      morning_brief_enabled = false,
      updated_at = v_start
  WHERE id = p_organization_id;

  RETURN jsonb_build_object('status', 'active', 'plan_id', 'free');
END;
$$;

REVOKE ALL ON FUNCTION public.activate_free_saas_plan(uuid) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_free_saas_plan(uuid) TO service_role;

-- 9. Harden billing.consume_voice_minutes: reject non-voice plans + progressive PAYG slabs (650/599/549)
CREATE OR REPLACE FUNCTION billing.consume_voice_minutes(
  p_organization_id uuid,
  p_call_id text,
  p_minutes integer
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ent record;
  v_plan record;
  v_wallet record;
  v_quota integer;
  v_voice_enabled boolean := false;
  v_overage_rate integer;
  v_remaining_included integer;
  v_included_used integer;
  v_overage_minutes integer;
  v_overage_paise bigint := 0;
  v_prior_used integer := 0;
  v_new_used integer := 0;
  v_idx integer;
  v_minute_index integer;
  v_minute_rate integer;
  v_new_balance bigint := 0;
  v_warning_threshold bigint := 50000;
  v_critical_threshold bigint := 20000;
  v_tx_id uuid;
  v_idemp_key text;
BEGIN
  IF p_minutes IS NULL OR p_minutes <= 0 THEN
    RETURN jsonb_build_object('success', true, 'included_used', 0, 'overage_minutes', 0, 'overage_paise', 0, 'deducted_paise', 0);
  END IF;

  v_idemp_key := 'voice_' || p_call_id;

  IF EXISTS (SELECT 1 FROM billing.wallet_transactions WHERE razorpay_payment_id = v_idemp_key) THEN
    SELECT balance_paise INTO v_new_balance FROM billing.tenant_wallets WHERE organization_id = p_organization_id;
    RETURN jsonb_build_object(
      'success', true,
      'already_deducted', true,
      'balance_paise', coalesce(v_new_balance, 0)
    );
  END IF;

  SELECT * INTO v_ent
  FROM public.entitlements
  WHERE organization_id = p_organization_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'error', 'ENTITLEMENT_NOT_FOUND');
  END IF;

  SELECT id, voice_minutes_quota, overage_rate_paise, features
  INTO v_plan
  FROM public.saas_plans
  WHERE id = v_ent.plan_id;

  v_quota := coalesce(v_ent.voice_minutes_quota_override, v_plan.voice_minutes_quota, 0);
  v_voice_enabled := coalesce((v_plan.features->>'voice_ai_agent')::boolean, false)
    OR coalesce((v_plan.features->>'ai_voice_enabled')::boolean, false)
    OR v_quota > 0
    OR v_ent.plan_id = 'payg';

  IF NOT v_voice_enabled THEN
    RETURN jsonb_build_object('success', false, 'error', 'PLAN_VOICE_DISABLED', 'plan_id', v_ent.plan_id);
  END IF;

  v_overage_rate := coalesce(v_plan.overage_rate_paise, 650);
  v_prior_used := coalesce(v_ent.voice_minutes_used, 0);
  v_remaining_included := greatest(0, v_quota - v_prior_used);

  v_included_used := least(p_minutes, v_remaining_included);
  v_overage_minutes := greatest(0, p_minutes - v_included_used);
  v_new_used := v_prior_used + p_minutes;

  UPDATE public.entitlements
  SET voice_minutes_used = v_new_used,
      updated_at = now()
  WHERE organization_id = p_organization_id;

  INSERT INTO billing.tenant_wallets (organization_id, balance_paise)
  VALUES (p_organization_id, 0)
  ON CONFLICT (organization_id) DO NOTHING;

  SELECT balance_paise, warning_threshold_paise, critical_threshold_paise
  INTO v_wallet
  FROM billing.tenant_wallets
  WHERE organization_id = p_organization_id
  FOR UPDATE;

  v_new_balance := coalesce(v_wallet.balance_paise, 0);
  v_warning_threshold := coalesce(v_wallet.warning_threshold_paise, 50000);
  v_critical_threshold := coalesce(v_wallet.critical_threshold_paise, 20000);

  IF v_overage_minutes > 0 THEN
    IF v_ent.plan_id = 'payg' THEN
      -- Progressive PAYG slabs per billing cycle: 1-250m = 650p, 251-500m = 599p, 501+m = 549p
      v_overage_paise := 0;
      FOR v_idx IN 1..v_overage_minutes LOOP
        v_minute_index := v_prior_used + v_included_used + v_idx;
        IF v_minute_index <= 250 THEN
          v_minute_rate := 650;
        ELSIF v_minute_index <= 500 THEN
          v_minute_rate := 599;
        ELSE
          v_minute_rate := 549;
        END IF;
        v_overage_paise := v_overage_paise + v_minute_rate;
      END LOOP;
      v_overage_rate := round(v_overage_paise::numeric / v_overage_minutes::numeric)::integer;
    ELSE
      v_overage_paise := v_overage_minutes::bigint * v_overage_rate::bigint;
    END IF;

    v_new_balance := v_new_balance - v_overage_paise;
    UPDATE billing.tenant_wallets
    SET balance_paise = v_new_balance,
        updated_at = now()
    WHERE organization_id = p_organization_id;
  END IF;

  INSERT INTO billing.wallet_transactions (
    organization_id, amount_paise, transaction_type, razorpay_payment_id, status, metadata
  ) VALUES (
    p_organization_id,
    -v_overage_paise,
    'deduction',
    v_idemp_key,
    'completed',
    jsonb_build_object(
      'call_id', p_call_id,
      'total_minutes', p_minutes,
      'included_minutes_used', v_included_used,
      'overage_minutes', v_overage_minutes,
      'overage_rate_paise', v_overage_rate,
      'plan_id', v_ent.plan_id
    )
  )
  RETURNING id INTO v_tx_id;

  RETURN jsonb_build_object(
    'success', true,
    'already_deducted', false,
    'transaction_id', v_tx_id,
    'plan_id', v_ent.plan_id,
    'quota_minutes', v_quota,
    'voice_minutes_used', v_new_used,
    'remaining_included_minutes', greatest(0, v_quota - v_new_used),
    'included_used', v_included_used,
    'overage_minutes', v_overage_minutes,
    'overage_rate_paise', v_overage_rate,
    'deducted_paise', v_overage_paise,
    'balance_paise', v_new_balance,
    'warning_triggered', (v_overage_paise > 0 AND v_new_balance < v_warning_threshold),
    'critical_triggered', (v_overage_paise > 0 AND v_new_balance < v_critical_threshold),
    'quota_80_crossed', (v_quota > 0 AND v_new_used >= ceil(v_quota * 0.8)),
    'quota_100_crossed', (v_quota > 0 AND v_new_used >= v_quota)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION billing.consume_voice_minutes(uuid, text, integer) TO service_role;
NOTIFY pgrst, 'reload schema';
