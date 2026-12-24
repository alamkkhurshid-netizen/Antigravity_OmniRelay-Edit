-- Unified Pricing Architecture: GEO/AEO Bundle Add-On Toggle + High-Ticket Multi-Branch Chain Plans

insert into public.saas_plans (
  id, name, monthly_price_paise, currency, max_locations, max_seats,
  conversations_quota, voice_minutes_quota, overage_rate_paise, monthly_booking_limit,
  features, display_order, active
) values
(
  'network_chain',
  'Diagnostic & Hospital Network',
  3999900,
  'INR',
  10,
  100,
  25000,
  4000,
  350,
  null,
  '{"whatsapp_reminders":true,"ai_voice_enabled":true,"google_reviews_enabled":true,"geo_ai_growth":true,"email_campaigns_enabled":true,"oem_control_plane":true,"badge":"10 Branches","role":"Chain & Hospital Network"}'::jsonb,
  1,
  true
),
(
  'specialty_flagship',
  'Specialty Flagship (3 Branches)',
  1999900,
  'INR',
  3,
  35,
  10000,
  2000,
  400,
  null,
  '{"whatsapp_reminders":true,"ai_voice_enabled":true,"google_reviews_enabled":true,"geo_ai_growth":true,"email_campaigns_enabled":true,"badge":"Flagship","role":"IVF / Implants / Specialty"}'::jsonb,
  2,
  true
),
(
  'hospital',
  'Hospital / Chain',
  749900,
  'INR',
  25,
  50,
  10000,
  1500,
  400,
  null,
  '{"whatsapp_reminders":true,"ai_voice_enabled":true,"google_reviews_enabled":true,"geo_ai_growth":false,"email_campaigns_enabled":true,"badge":"Multi-Branch OS","role":"Multi-Branch Scale"}'::jsonb,
  3,
  true
),
(
  'geo_standalone',
  'AI Search (GEO/AEO) & Maps Standalone',
  499900,
  'INR',
  1,
  5,
  0,
  0,
  null,
  null,
  '{"whatsapp_reminders":false,"ai_voice_enabled":false,"google_reviews_enabled":true,"geo_ai_growth":true,"email_campaigns_enabled":false,"standalone_geo":true,"badge":"GEO Standalone","role":"AI Search & Maps Autopilot"}'::jsonb,
  4,
  true
),
(
  'pro_growth',
  'Pro Growth Suite',
  349900,
  'INR',
  5,
  15,
  3000,
  500,
  500,
  null,
  '{"whatsapp_reminders":true,"ai_voice_enabled":true,"google_reviews_enabled":true,"geo_ai_growth":false,"email_campaigns_enabled":true,"badge":"Best Value","strike_price_paise":499900,"role":"Complete Clinic Growth OS"}'::jsonb,
  5,
  true
),
(
  'voice_starter',
  'Voice Starter',
  249900,
  'INR',
  2,
  5,
  1000,
  250,
  600,
  null,
  '{"whatsapp_reminders":true,"ai_voice_enabled":true,"google_reviews_enabled":false,"geo_ai_growth":false,"email_campaigns_enabled":false,"badge":null,"role":"Agentic Voice Support"}'::jsonb,
  6,
  true
),
(
  'starter',
  'Clinic CRM',
  39900,
  'INR',
  1,
  5,
  500,
  0,
  null,
  null,
  '{"whatsapp_reminders":true,"ai_voice_enabled":false,"google_reviews_enabled":false,"geo_ai_growth":false,"email_campaigns_enabled":false,"badge":null,"role":"Agentic WhatsApp CRM"}'::jsonb,
  7,
  true
),
(
  'free',
  'Free Hook',
  0,
  'INR',
  1,
  2,
  50,
  0,
  null,
  50,
  '{"whatsapp_reminders":false,"ai_voice_enabled":false,"google_reviews_enabled":false,"geo_ai_growth":false,"email_campaigns_enabled":false,"hidden_hook":true,"role":"Basic WhatsApp Booking"}'::jsonb,
  8,
  true
)
on conflict (id) do update set
  name = excluded.name,
  monthly_price_paise = excluded.monthly_price_paise,
  max_locations = excluded.max_locations,
  max_seats = excluded.max_seats,
  conversations_quota = excluded.conversations_quota,
  voice_minutes_quota = excluded.voice_minutes_quota,
  overage_rate_paise = excluded.overage_rate_paise,
  monthly_booking_limit = excluded.monthly_booking_limit,
  features = excluded.features,
  display_order = excluded.display_order,
  active = excluded.active;

-- Upgrade activate_saas_subscription to atomically grant bundled GEO/AEO + Extra Branch entitlements
CREATE OR REPLACE FUNCTION public.activate_saas_subscription(
  p_provider_order_id text,
  p_provider_payment_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
declare
  v_order public.saas_billing_orders%rowtype;
  v_plan public.saas_plans%rowtype;
  v_start timestamptz := now();
  v_end timestamptz := now() + interval '1 month';
  v_geo_enabled boolean := false;
  v_branch_count integer := 1;
  v_features jsonb;
  v_max_locations integer := 1;
begin
  select * into v_order from public.saas_billing_orders
  where provider_order_id = p_provider_order_id for update;
  if v_order.id is null then raise exception 'Billing order not found'; end if;
  if v_order.status = 'paid' then
    if v_order.provider_payment_id <> p_provider_payment_id then raise exception 'Payment reference mismatch'; end if;
    return jsonb_build_object('status','active','plan_id',v_order.plan_id,'period_end',v_order.period_end);
  end if;
  if v_order.status <> 'pending' then raise exception 'Billing order is not payable'; end if;
  if exists (select 1 from public.saas_billing_orders where provider_payment_id=p_provider_payment_id and id<>v_order.id) then
    raise exception 'Payment reference already used';
  end if;

  select * into v_plan from public.saas_plans where id=v_order.plan_id and active;
  if v_plan.id is null then raise exception 'Plan is unavailable'; end if;

  v_geo_enabled := coalesce((v_plan.features->>'geo_ai_growth')::boolean, false)
    or coalesce((v_order.metadata->>'include_geo_addon')::boolean, false);
  v_branch_count := greatest(
    1,
    least(50, coalesce((v_order.metadata->>'branch_count')::integer, v_plan.max_locations))
  );
  v_max_locations := greatest(v_plan.max_locations, v_branch_count);

  v_features := coalesce(v_plan.features, '{}'::jsonb);
  if v_geo_enabled then
    v_features := v_features || jsonb_build_object(
      'geo_ai_growth', true,
      'google_reviews_enabled', true
    );
  end if;

  update public.saas_billing_orders
  set status='paid', provider_payment_id=p_provider_payment_id,
      paid_at=v_start, period_start=v_start, period_end=v_end, updated_at=v_start
  where id=v_order.id;

  update public.entitlements
  set plan_id=v_plan.id,
      max_workspaces=v_max_locations,
      max_seats=v_plan.max_seats,
      conversations_quota=v_plan.conversations_quota,
      channels=v_plan.channels,
      features=v_features,
      status='active',
      current_period_end=v_end,
      grace_ends_at=v_end+interval '3 days',
      cancel_at_period_end=false,
      updated_at=v_start
  where organization_id=v_order.organization_id;

  if not found then
    insert into public.entitlements(
      organization_id, plan_id, max_workspaces, max_seats, conversations_quota,
      channels, features, status, current_period_end, grace_ends_at
    )
    values(
      v_order.organization_id, v_plan.id, v_max_locations, v_plan.max_seats,
      v_plan.conversations_quota, v_plan.channels, v_features, 'active',
      v_end, v_end+interval '3 days'
    );
  end if;

  if v_geo_enabled then
    update public.organizations
    set geo_audit_enabled = true
    where id = v_order.organization_id;
  end if;

  return jsonb_build_object(
    'status', 'active',
    'plan_id', v_plan.id,
    'plan_name', v_plan.name,
    'geo_ai_growth', v_geo_enabled,
    'branches', v_max_locations,
    'period_start', v_start,
    'period_end', v_end
  );
end;
$$;
