-- Self-improving public AI concierge question log (PII-redacted analytics & gap tracking)
create table if not exists public.concierge_question_logs (
  id uuid primary key default gen_random_uuid(),
  question_normalized text not null,
  question_redacted text not null,
  language text not null default 'en-IN',
  answer_source text not null check (answer_source in ('faq_cache', 'groq', 'gemini', 'rag_composed', 'fallback')),
  matched_faq_id text,
  rag_chunk_ids text[] not null default '{}',
  top_score integer not null default 0,
  tts_source text not null default 'text_only' check (tts_source in ('faq_audio', 'sarvam_live', 'sarvam_cache', 'text_only')),
  needs_review boolean not null default false,
  ip_hash text not null,
  created_day text not null,
  created_at timestamptz not null default now()
);

create index if not exists concierge_question_logs_day_idx
  on public.concierge_question_logs (created_day, created_at desc);

create index if not exists concierge_question_logs_normalized_idx
  on public.concierge_question_logs (question_normalized);

create index if not exists concierge_question_logs_review_idx
  on public.concierge_question_logs (needs_review, created_at desc);

alter table public.concierge_question_logs enable row level security;

revoke all on public.concierge_question_logs from public, anon, authenticated;
grant all on public.concierge_question_logs to service_role;
