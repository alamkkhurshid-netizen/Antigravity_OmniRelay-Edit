-- Doctor & Clinic attribution on patient_documents so uploads route to BOTH Clinic CRM Desk and ordering Doctor
alter table public.patient_documents
  add column if not exists resource_id uuid references public.booking_resources(id) on delete set null,
  add column if not exists network_doctor_id uuid,
  add column if not exists doctor_name text;

do $$
begin
  if exists (
    select 1 from information_schema.tables
    where table_schema = 'public' and table_name = 'network_doctors'
  ) and not exists (
    select 1 from information_schema.table_constraints
    where table_schema = 'public'
      and table_name = 'patient_documents'
      and constraint_name = 'patient_documents_network_doctor_id_fkey'
  ) then
    alter table public.patient_documents
      add constraint patient_documents_network_doctor_id_fkey
      foreign key (network_doctor_id) references public.network_doctors(id) on delete set null;
  end if;
end $$;

create index if not exists patient_documents_org_doc_created_idx
  on public.patient_documents (organization_id, resource_id, created_at desc);

create index if not exists patient_documents_network_doc_idx
  on public.patient_documents (network_doctor_id, created_at desc);
