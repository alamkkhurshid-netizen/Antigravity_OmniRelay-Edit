-- Phase 2 & 3: Structured Patient Feedback, Google Review Click Attribution & Call Recording Path
CREATE TABLE IF NOT EXISTS public.patient_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES public.appointments(id) ON DELETE SET NULL,
  call_sid TEXT,
  patient_name TEXT NOT NULL DEFAULT 'Valued Patient',
  patient_phone TEXT NOT NULL,
  doctor_name TEXT,
  sentiment TEXT NOT NULL CHECK (sentiment IN ('positive', 'neutral', 'negative')),
  rating SMALLINT CHECK (rating BETWEEN 1 AND 5),
  category_tags TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  follow_up_needed BOOLEAN NOT NULL DEFAULT FALSE,
  action_note TEXT,
  summary TEXT,
  google_review_sent BOOLEAN NOT NULL DEFAULT FALSE,
  review_token TEXT UNIQUE,
  google_review_url TEXT,
  review_link_clicked_at TIMESTAMPTZ,
  review_click_count INTEGER NOT NULL DEFAULT 0,
  escalation_status TEXT NOT NULL DEFAULT 'none' CHECK (escalation_status IN ('none', 'open', 'resolved')),
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_patient_feedback_org_created
  ON public.patient_feedback (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_patient_feedback_org_phone
  ON public.patient_feedback (organization_id, patient_phone);

CREATE INDEX IF NOT EXISTS idx_patient_feedback_review_token
  ON public.patient_feedback (review_token)
  WHERE review_token IS NOT NULL;

ALTER TABLE public.patient_feedback ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'patient_feedback' AND policyname = 'patient_feedback_org_read'
  ) THEN
    CREATE POLICY patient_feedback_org_read ON public.patient_feedback
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.organization_members om
          WHERE om.organization_id = patient_feedback.organization_id
            AND om.user_id = auth.uid()
        )
      );
  END IF;
END $$;

ALTER TABLE public.voice_call_logs
  ADD COLUMN IF NOT EXISTS recording_path TEXT,
  ADD COLUMN IF NOT EXISTS doctor_name TEXT,
  ADD COLUMN IF NOT EXISTS patient_name TEXT;
