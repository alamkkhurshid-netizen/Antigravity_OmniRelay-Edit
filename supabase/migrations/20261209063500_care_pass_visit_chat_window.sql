-- Phase 1 (Section 6): Visit-Anchored Care Pass Chat Routing (PAT-ID -> CLN-ID -> DOC-ID) + 24h Free Window

alter table public.conversations
  add column if not exists appointment_id uuid references public.appointments(id) on delete set null,
  add column if not exists network_doctor_id uuid references public.network_doctors(id) on delete set null,
  add column if not exists chat_scope text not null default 'clinic_desk'
    check (chat_scope in ('doctor_direct', 'clinic_desk', 'emergency')),
  add column if not exists free_window_expires_at timestamptz,
  add column if not exists emergency_post_window_count integer not null default 0,
  add column if not exists last_message_at timestamptz not null default now();

create index if not exists idx_conversations_network_doctor
  on public.conversations (network_doctor_id, last_message_at desc)
  where network_doctor_id is not null;
