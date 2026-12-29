-- ============================================================================
-- Smart Blood Report: Atomic OCR Claiming, Longitudinal Observations & Metering
-- ============================================================================

ALTER TABLE public.patient_documents
  ADD COLUMN IF NOT EXISTS ocr_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS ocr_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS ocr_error text,
  ADD COLUMN IF NOT EXISTS doctor_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS doctor_verified_by uuid;

CREATE INDEX IF NOT EXISTS patient_documents_ocr_pending_idx
  ON public.patient_documents (ocr_status, ocr_started_at)
  WHERE ocr_status IN ('pending', 'processing');

CREATE TABLE IF NOT EXISTS public.patient_lab_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES public.patient_profiles(id) ON DELETE CASCADE,
  document_id uuid NOT NULL REFERENCES public.patient_documents(id) ON DELETE CASCADE,
  canonical_code text,
  raw_name_normalized text NOT NULL,
  system_group text NOT NULL DEFAULT 'other',
  value_numeric double precision,
  value_display text NOT NULL,
  unit_canonical text NOT NULL DEFAULT '',
  ref_low double precision,
  ref_high double precision,
  severity_tier text NOT NULL DEFAULT 'normal'
    CHECK (severity_tier IN ('critical', 'attention', 'borderline', 'normal')),
  pct_out_of_range double precision,
  observed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (document_id, raw_name_normalized)
);

ALTER TABLE public.patient_lab_observations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "lab_obs_select_org_members" ON public.patient_lab_observations;
CREATE POLICY "lab_obs_select_org_members"
  ON public.patient_lab_observations
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.agents a
      WHERE a.organization_id = patient_lab_observations.organization_id
        AND a.user_id = auth.uid()
        AND a.ai = false
    )
  );

CREATE INDEX IF NOT EXISTS patient_lab_obs_patient_code_idx
  ON public.patient_lab_observations (patient_id, canonical_code, observed_at DESC);

CREATE TABLE IF NOT EXISTS public.ai_usage_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES public.patient_profiles(id) ON DELETE SET NULL,
  document_id uuid REFERENCES public.patient_documents(id) ON DELETE SET NULL,
  event_type text NOT NULL DEFAULT 'ocr_extract',
  provider text NOT NULL DEFAULT 'gemini',
  model text,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  billable boolean NOT NULL DEFAULT true,
  billing_period text NOT NULL,
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.ai_usage_ledger ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "ai_usage_select_org_admins" ON public.ai_usage_ledger;
CREATE POLICY "ai_usage_select_org_admins"
  ON public.ai_usage_ledger
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.agents a
      WHERE a.organization_id = ai_usage_ledger.organization_id
        AND a.user_id = auth.uid()
        AND a.ai = false
    )
  );

CREATE INDEX IF NOT EXISTS ai_usage_ledger_org_period_idx
  ON public.ai_usage_ledger (organization_id, billing_period);
