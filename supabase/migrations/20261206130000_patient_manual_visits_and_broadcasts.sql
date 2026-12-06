-- Phase 3+: Manual/Local Appointment Feeding & Rich Clinic Broadcast Categories

CREATE TABLE IF NOT EXISTS public.patient_manual_appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  family_member_id uuid REFERENCES public.patient_family_members(id) ON DELETE SET NULL,
  clinic_name text NOT NULL,
  doctor_name text NOT NULL,
  department text DEFAULT '',
  starts_at timestamptz NOT NULL,
  fee_inr integer,
  notes text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_manual_appts_account
  ON public.patient_manual_appointments(account_id, starts_at DESC);

ALTER TABLE public.patient_manual_appointments ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.clinic_patient_resources
  ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'general',
  ADD COLUMN IF NOT EXISTS is_highlighted boolean NOT NULL DEFAULT false;
