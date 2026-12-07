-- Doctor Remarks on Patient Uploaded Reports + Doctor-to-Patient Pushed Messages

alter table public.patient_documents
  add column if not exists doctor_remark text,
  add column if not exists reviewed_by text,
  add column if not exists reviewed_at timestamptz;

create table if not exists public.patient_doctor_messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  patient_id uuid not null references public.patient_profiles(id) on delete cascade,
  document_id uuid references public.patient_documents(id) on delete set null,
  doctor_name text not null default 'Attending Doctor',
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_patient_doctor_messages_patient
  on public.patient_doctor_messages (patient_id, created_at desc);

create index if not exists idx_patient_doctor_messages_org
  on public.patient_doctor_messages (organization_id, created_at desc);

alter table public.patient_doctor_messages enable row level security;
