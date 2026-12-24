-- Plan Limits Database Enforcement: Max Branches per Plan & Free Hook 50/Month Booking Cap

-- 1. Enforce branch/location quota (entitlements.max_workspaces) on business_locations inserts
CREATE OR REPLACE FUNCTION public.enforce_location_plan_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
declare
  v_status text;
  v_plan_id text;
  v_max_locations integer := 1;
  v_current_count integer := 0;
begin
  select e.status, e.plan_id, coalesce(e.max_workspaces, p.max_locations, 1)
  into v_status, v_plan_id, v_max_locations
  from public.entitlements e
  left join public.saas_plans p on p.id = e.plan_id
  where e.organization_id = NEW.organization_id;

  -- Allow initial onboarding before entitlement row exists
  if not found then
    return NEW;
  end if;

  if v_status = 'suspended' then
    raise exception 'Workspace is suspended. Reactivate your subscription in Billing before adding branches.';
  end if;

  select count(*) into v_current_count
  from public.business_locations
  where organization_id = NEW.organization_id;

  if v_current_count >= greatest(1, coalesce(v_max_locations, 1)) then
    raise exception 'Branch limit reached (%/% allowed on % plan). Upgrade or add extra branches in Billing.',
      v_current_count, v_max_locations, coalesce(v_plan_id, 'current');
  end if;

  return NEW;
end;
$$;

DROP TRIGGER IF EXISTS trg_enforce_location_plan_limit ON public.business_locations;
CREATE TRIGGER trg_enforce_location_plan_limit
  BEFORE INSERT ON public.business_locations
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_location_plan_limit();

-- 2. Enforce monthly_booking_limit (50/mo on Free Hook plan; NULL = unlimited on all paid plans)
CREATE OR REPLACE FUNCTION public.enforce_monthly_booking_plan_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $$
declare
  v_status text;
  v_limit integer;
  v_month_count integer := 0;
begin
  select e.status, p.monthly_booking_limit
  into v_status, v_limit
  from public.entitlements e
  left join public.saas_plans p on p.id = e.plan_id
  where e.organization_id = NEW.organization_id;

  if not found or v_status = 'trialing' or v_limit is null then
    return NEW;
  end if;

  if v_status = 'suspended' then
    raise exception 'Workspace subscription is suspended. Reactivate billing to accept new bookings.';
  end if;

  select count(*) into v_month_count
  from public.appointments
  where organization_id = NEW.organization_id
    and created_at >= date_trunc('month', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';

  if v_month_count >= v_limit then
    raise exception 'Free plan monthly booking limit reached (%/% bookings this month). Upgrade to Clinic CRM in Billing for unlimited bookings.',
      v_month_count, v_limit;
  end if;

  return NEW;
end;
$$;

DROP TRIGGER IF EXISTS trg_enforce_monthly_booking_plan_limit ON public.appointments;
CREATE TRIGGER trg_enforce_monthly_booking_plan_limit
  BEFORE INSERT ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_monthly_booking_plan_limit();
