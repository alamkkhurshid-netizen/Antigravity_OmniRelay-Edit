-- Phase 2+: Hydration counter, Rest/Sick Day skip, 0-100% Habit Strength Score, and Between-Visit Vitals Logs

ALTER TABLE public.patient_habit_logs
  ADD COLUMN IF NOT EXISTS water_glasses integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_rest_day boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS habit_score integer NOT NULL DEFAULT 60;

CREATE TABLE IF NOT EXISTS public.patient_vitals_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  family_member_id uuid REFERENCES public.patient_family_members(id) ON DELETE SET NULL,
  bp_systolic integer,
  bp_diastolic integer,
  blood_sugar_mg_dl integer,
  weight_kg numeric(5, 2),
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_vitals_account_recorded
  ON public.patient_vitals_logs(account_id, recorded_at DESC);

ALTER TABLE public.patient_vitals_logs ENABLE ROW LEVEL SECURITY;
