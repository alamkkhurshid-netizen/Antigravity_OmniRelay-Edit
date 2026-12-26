-- ============================================================================
-- Multilingual MoM -> Follow-Up Scheduling + Pre-Visit Tests + AI Voice Booking
-- ============================================================================
-- Extends patient_followups with outbound AI Voice booking metadata, preferred
-- patient language, diagnostic prep instructions, and deduplication indexes.
-- Idempotent & audit-hardened: CHECK constraints, tenant integrity, consent gate.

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

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_patient_followups_booked_appointment_id'
  ) THEN
    ALTER TABLE public.patient_followups
      ADD CONSTRAINT fk_patient_followups_booked_appointment_id
      FOREIGN KEY (booked_appointment_id) REFERENCES public.appointments(id) ON DELETE SET NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_patient_followups_ai_call_status'
  ) THEN
    ALTER TABLE public.patient_followups
      ADD CONSTRAINT chk_patient_followups_ai_call_status
      CHECK (ai_call_status IN ('none', 'pending', 'dialing', 'retry_pending', 'booked', 'declined', 'unreachable', 'completed', 'cancelled'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_patient_followups_ai_call_attempts'
  ) THEN
    ALTER TABLE public.patient_followups
      ADD CONSTRAINT chk_patient_followups_ai_call_attempts
      CHECK (ai_call_attempts >= 0 AND ai_call_attempts <= 10);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_patient_followups_recommended_tests_array'
  ) THEN
    ALTER TABLE public.patient_followups
      ADD CONSTRAINT chk_patient_followups_recommended_tests_array
      CHECK (jsonb_typeof(recommended_tests) = 'array');
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_patient_followups_ai_voice_due
  ON public.patient_followups (organization_id, ai_call_enabled, status, due_at)
  WHERE ai_call_enabled = true;

CREATE UNIQUE INDEX IF NOT EXISTS idx_patient_followups_encounter_unique
  ON public.patient_followups (organization_id, source_encounter_id)
  WHERE source_encounter_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.enforce_followup_voice_consent()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_consent boolean;
BEGIN
  IF NEW.ai_call_enabled IS TRUE AND NEW.patient_id IS NOT NULL THEN
    SELECT care_communications_consent INTO v_consent
    FROM public.patient_profiles
    WHERE id = NEW.patient_id AND organization_id = NEW.organization_id;

    IF v_consent IS DISTINCT FROM TRUE THEN
      NEW.ai_call_enabled := FALSE;
      NEW.ai_call_status := 'none';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_patient_followups_enforce_consent ON public.patient_followups;
CREATE TRIGGER trg_patient_followups_enforce_consent
  BEFORE INSERT OR UPDATE ON public.patient_followups
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_followup_voice_consent();
