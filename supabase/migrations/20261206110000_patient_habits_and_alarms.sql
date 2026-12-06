-- Phase 2: Erly-style Wake-Up Mission & Daily Healthy Habit Streak Logs

CREATE TABLE IF NOT EXISTS public.patient_habit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  log_date date NOT NULL DEFAULT CURRENT_DATE,
  alarm_time text NOT NULL DEFAULT '06:00',
  alarm_enabled boolean NOT NULL DEFAULT true,
  mission_type text NOT NULL DEFAULT 'math',
  completed_habits jsonb NOT NULL DEFAULT '[]'::jsonb,
  mission_completed boolean NOT NULL DEFAULT false,
  streak_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, log_date)
);

CREATE INDEX IF NOT EXISTS idx_patient_habit_logs_account_date
  ON public.patient_habit_logs(account_id, log_date DESC);

ALTER TABLE public.patient_habit_logs ENABLE ROW LEVEL SECURITY;
