-- Multi-branch WhatsApp routing support: optional location_id on channel_connections
alter table public.channel_connections
  add column if not exists location_id uuid references public.business_locations(id) on delete set null;

create index if not exists channel_connections_org_location_idx
  on public.channel_connections (organization_id, location_id)
  where location_id is not null;
