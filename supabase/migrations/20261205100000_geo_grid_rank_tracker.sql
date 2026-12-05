-- Phase 2 (No Google API Wait): Geo-Grid Local SEO Rank Tracker (DataForSEO)
-- Stores clinic center coordinates and N x N Google Maps rank grid snapshots.

alter table public.business_locations
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;

create table if not exists public.geo_grid_scans (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  location_id uuid not null references public.business_locations(id) on delete cascade,
  keyword text not null,
  grid_size integer not null default 3 check (grid_size in (3, 5, 7)),
  radius_km numeric(5,2) not null default 2.0 check (radius_km > 0 and radius_km <= 50),
  center_lat double precision not null,
  center_lng double precision not null,
  business_name text not null,
  google_place_id text,
  avg_rank numeric(5,2),
  top3_share integer not null default 0,
  solv_score integer not null default 0,
  source text not null default 'dataforseo' check (source in ('dataforseo', 'simulation')),
  points jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists geo_grid_scans_org_created_idx
  on public.geo_grid_scans (organization_id, created_at desc);

create index if not exists geo_grid_scans_location_idx
  on public.geo_grid_scans (location_id, created_at desc);

alter table public.geo_grid_scans enable row level security;
grant select, insert, delete on public.geo_grid_scans to authenticated;
grant all on public.geo_grid_scans to service_role;

drop policy if exists "members manage own org geo grid scans" on public.geo_grid_scans;
create policy "members manage own org geo grid scans"
on public.geo_grid_scans for all to authenticated
using (private.is_organization_member(organization_id, 'member'))
with check (private.is_organization_member(organization_id, 'member'));
