-- Expand patient_followups to support all clinical follow-up & vaccination case types
ALTER TABLE public.patient_followups
  ADD COLUMN IF NOT EXISTS patient_id uuid REFERENCES public.patient_profiles(id) ON DELETE SET NULL;

ALTER TABLE public.patient_followups
  DROP CONSTRAINT IF EXISTS patient_followups_followup_type_check;

ALTER TABLE public.patient_followups
  ADD CONSTRAINT patient_followups_followup_type_check
  CHECK (followup_type IN (
    'critical_followup',
    'vaccination',
    'routine_followup',
    'lab_review',
    'chronic_care',
    'post_procedure'
  ));

CREATE INDEX IF NOT EXISTS idx_patient_followups_patient
  ON public.patient_followups (organization_id, patient_id, status);
