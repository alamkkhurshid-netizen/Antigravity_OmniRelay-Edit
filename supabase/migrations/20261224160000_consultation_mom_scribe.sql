-- Migration: Doctor-Patient Consultation MOM Voice Scribe (Option A Zero-Bloat Text-Only)
-- Stores structured Consultation MOM summary + collapsed verbatim transcript text cleanly on patient_encounters.
-- Raw audio chunks are NEVER persisted.

alter table public.patient_encounters
  add column if not exists mom_summary jsonb,
  add column if not exists transcript_text text,
  add column if not exists transcript_duration_sec integer,
  add column if not exists share_mom_with_patient boolean not null default false;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'patient_encounters_transcript_duration_nonnegative'
      and conrelid = 'public.patient_encounters'::regclass
  ) then
    alter table public.patient_encounters
      add constraint patient_encounters_transcript_duration_nonnegative
      check (transcript_duration_sec is null or transcript_duration_sec >= 0);
  end if;
end $$;

comment on column public.patient_encounters.mom_summary is 'Structured Gemini-distilled Consultation MOM (chief_complaint, clinical_reasoning, verbal_advice_lifestyle, warning_signs_explained, follow_up_plan).';
comment on column public.patient_encounters.transcript_text is 'Private clinic/doctor verbatim timestamped transcript; never exposed to patient portal.';
comment on column public.patient_encounters.share_mom_with_patient is 'Explicit doctor toggle to share sanitized mom_summary with patient portal.';
