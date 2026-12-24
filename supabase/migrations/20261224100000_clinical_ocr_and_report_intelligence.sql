-- Clinical OCR, Messy Rx Decoder & Lab Report Intelligence
-- Adds cached parsed intelligence columns on patient_documents,
-- human-confirmation audit flags on medicine_reminders,
-- and pg_trgm fuzzy matching RPC search_fuzzy_medicines.

alter table public.patient_documents
  add column if not exists ocr_status text not null default 'none',
  add column if not exists ocr_provider text,
  add column if not exists ocr_confidence numeric(4,3),
  add column if not exists parsed_summary jsonb,
  add column if not exists abnormal_count integer not null default 0,
  add column if not exists critical_flag boolean not null default false,
  add column if not exists parsed_at timestamptz;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'patient_documents_ocr_status_check'
  ) then
    alter table public.patient_documents
      add constraint patient_documents_ocr_status_check
      check (ocr_status in ('none', 'processing', 'completed', 'failed'));
  end if;
end $$;

create index if not exists idx_patient_documents_critical_unreviewed
  on public.patient_documents (organization_id, critical_flag, reviewed_at, created_at desc);

alter table public.medicine_reminders
  add column if not exists verified_by_human boolean not null default false,
  add column if not exists source_document_id uuid references public.patient_documents(id) on delete set null,
  add column if not exists salt_composition text;

create or replace function public.search_fuzzy_medicines(
  p_query text,
  p_limit integer default 6
)
returns table(
  id bigint,
  source_identifier text,
  entry_type text,
  display_name text,
  generic_name text,
  supplier_name text,
  dose_form_name text,
  route_names text[],
  sim real
)
language plpgsql
security definer
set search_path to public, extensions
as $$
declare
  v_query text := lower(regexp_replace(trim(coalesce(p_query, '')), '\s+', ' ', 'g'));
  v_limit integer := least(greatest(coalesce(p_limit, 6), 1), 15);
begin
  if char_length(v_query) < 2 then
    return;
  end if;

  return query
  select
    entry.id,
    entry.source_identifier,
    entry.entry_type,
    entry.display_name,
    entry.generic_name,
    entry.supplier_name,
    entry.dose_form_name,
    entry.route_names,
    greatest(
      extensions.similarity(lower(entry.display_name), v_query),
      coalesce(extensions.similarity(lower(entry.generic_name), v_query), 0),
      extensions.similarity(lower(entry.search_text), v_query)
    )::real as sim
  from public.medicine_catalog_entries entry
  join public.medicine_catalog_releases release on release.id = entry.release_id
  where entry.status = 'active'
    and release.status = 'active'
    and (
      entry.search_text % v_query
      or lower(entry.display_name) like v_query || '%'
      or entry.search_text ilike '%' || replace(replace(v_query, '%', '\%'), '_', '\_') || '%' escape '\'
      or extensions.similarity(lower(entry.display_name), v_query) >= 0.22
      or extensions.similarity(lower(entry.search_text), v_query) >= 0.20
    )
  order by
    case when lower(entry.display_name) = v_query then 0
         when lower(entry.display_name) like v_query || '%' then 1
         else 2
    end,
    sim desc,
    case when entry.entry_type = 'brand' then 0 else 1 end,
    length(entry.display_name)
  limit v_limit;
end;
$$;

revoke all on function public.search_fuzzy_medicines(text, integer) from public;
grant execute on function public.search_fuzzy_medicines(text, integer) to authenticated, service_role;
