-- ============================================================================
-- Multilingual MoM -> Follow-Up Scheduling + Pre-Visit Tests + AI Voice Booking
-- ============================================================================
-- Extends patient_followups with outbound AI Voice booking metadata, preferred
-- patient language, diagnostic prep instructions, and deduplication indexes.
-- Idempotent: safe to re-run in Supabase SQL Editor.

ALTER TABLE public.patient_followups
  ADD COLUMN IF NOT EXISTS patient_id uuid NULL REFERENCES public.patient_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS source_encounter_id uuid NULL REFERENCES public.patient_encounters(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS preferred_language text NULL,
  ADD COLUMN IF NOT EXISTS ai_call_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ai_call_status text NOT NULL DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS ai_call_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS last_call_sid text NULL,
  ADD COLUMN IF NOT EXISTS recommended_tests jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS sos_condition text NULL,
  ADD COLUMN IF NOT EXISTS booked_appointment_id uuid NULL;

CREATE INDEX IF NOT EXISTS idx_patient_followups_ai_voice_due
  ON public.patient_followups (organization_id, ai_call_enabled, status, due_at)
  WHERE ai_call_enabled = true;

CREATE INDEX IF NOT EXISTS idx_patient_followups_encounter
  ON public.patient_followups (source_encounter_id)
  WHERE source_encounter_id IS NOT NULL;
