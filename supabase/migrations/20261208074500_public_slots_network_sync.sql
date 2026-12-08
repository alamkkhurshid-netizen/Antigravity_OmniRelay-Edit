-- Exclude cross-clinic network busy slots (with travel_buffer_mins) from get_public_booking_slots

create or replace function public.get_public_booking_slots(
  p_slug text,
  p_service_id uuid,
  p_location_id uuid,
  p_resource_id uuid,
  p_date date
) returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  org_id uuid;
  service_duration int;
  service_buffer int;
  rule record;
  resource_tz text;
  cursor_time timestamp;
  end_local timestamp;
  slot_start timestamptz;
  result jsonb := '[]'::jsonb;
  v_assignment_id uuid;
  window_days int;
  exact_rules boolean;
  v_network_doctor_id uuid;
begin
  select organization_id into org_id
  from public.booking_pages
  where slug = lower(trim(p_slug)) and active;

  if org_id is null then
    raise exception 'Booking page not found';
  end if;

  select a.id, a.booking_window_days into v_assignment_id, window_days
  from public.provider_location_assignments a
  where a.organization_id = org_id
    and a.resource_id = p_resource_id
    and a.location_id = p_location_id
    and a.active
    and p_date >= a.effective_from
    and (a.effective_to is null or p_date <= a.effective_to);

  if v_assignment_id is null then
    return result;
  end if;

  if p_date < (now() at time zone 'Asia/Kolkata')::date
     or p_date > (now() at time zone 'Asia/Kolkata')::date + window_days then
    raise exception 'Date is outside the booking window';
  end if;

  select coalesce(x.duration_minutes, s.duration_minutes),
         coalesce(x.buffer_minutes, s.buffer_minutes)
    into service_duration, service_buffer
  from public.provider_location_services x
  join public.organization_services s on s.id = x.service_id
  where x.assignment_id = v_assignment_id
    and x.service_id = p_service_id
    and x.active
    and s.active
    and s.booking_enabled;

  select timezone into resource_tz
  from public.booking_resources
  where id = p_resource_id and organization_id = org_id and active;

  if service_duration is null or resource_tz is null then
    raise exception 'Invalid booking selection';
  end if;

  -- Check if this local resource is linked to a network DOC-ID
  select dcl.doctor_id into v_network_doctor_id
  from public.doctor_clinic_links dcl
  where dcl.organization_id = org_id
    and dcl.resource_id = p_resource_id
    and dcl.status = 'active'
  limit 1;

  exact_rules := exists(
    select 1
    from public.availability_rules
    where organization_id = org_id
      and resource_id = p_resource_id
      and location_id = p_location_id
      and active
      and weekday = extract(dow from p_date)::int
      and (effective_from is null or p_date >= effective_from)
      and (effective_to is null or p_date <= effective_to)
  );

  for rule in
    select *
    from public.availability_rules
    where organization_id = org_id
      and resource_id = p_resource_id
      and active
      and weekday = extract(dow from p_date)::int
      and ((exact_rules and location_id = p_location_id) or (not exact_rules and location_id is null))
      and (effective_from is null or p_date >= effective_from)
      and (effective_to is null or p_date <= effective_to)
    order by start_time
  loop
    cursor_time := p_date + rule.start_time;
    end_local := p_date + rule.end_time;

    while cursor_time + make_interval(mins => service_duration + service_buffer) <= end_local loop
      slot_start := cursor_time at time zone resource_tz;

      if slot_start > now()
        and not exists(
          select 1
          from public.appointments a
          where a.resource_id = p_resource_id
            and (a.status in ('pending', 'confirmed') or (a.status = 'payment_pending' and a.hold_expires_at > now()))
            and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(slot_start, slot_start + make_interval(mins => service_duration + service_buffer), '[)')
        )
        and not exists(
          select 1
          from public.schedule_exceptions e
          where e.organization_id = org_id
            and e.status = 'active'
            and (e.resource_id is null or e.resource_id = p_resource_id)
            and (e.location_id is null or e.location_id = p_location_id)
            and tstzrange(e.starts_at, e.ends_at, '[)') && tstzrange(slot_start, slot_start + make_interval(mins => service_duration + service_buffer), '[)')
        )
        and (
          v_network_doctor_id is null
          or not exists(
            select 1
            from public.get_doctor_busy_slots(
              v_network_doctor_id,
              slot_start,
              slot_start + make_interval(mins => service_duration + service_buffer),
              org_id
            ) b
            where tstzrange(b.starts_at, b.ends_at, '[)') && tstzrange(slot_start, slot_start + make_interval(mins => service_duration + service_buffer), '[)')
          )
        )
      then
        result := result || jsonb_build_array(
          jsonb_build_object(
            'starts_at', slot_start,
            'label', to_char(cursor_time, 'HH12:MI AM')
          )
        );
      end if;

      cursor_time := cursor_time + make_interval(mins => rule.slot_interval_minutes);
    end loop;
  end loop;

  return result;
end;
$$;

grant execute on function public.get_public_booking_slots(text, uuid, uuid, uuid, date) to anon, authenticated;
