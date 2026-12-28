-- ============================================================================
-- Clinic KYC, B2B Clickwrap DPA, and 7-Day Verification Lifecycle
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.organization_kyc_verifications (
  organization_id uuid PRIMARY KEY REFERENCES public.organizations(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'not_submitted'
    CHECK (status IN ('not_submitted', 'submitted', 'approved', 'rejected')),
  docs jsonb NOT NULL DEFAULT '{}'::jsonb,
  dpa_accepted_at timestamptz,
  dpa_accepted_by uuid,
  dpa_ip text,
  dpa_version text DEFAULT '2026-12-v1',
  due_at timestamptz NOT NULL DEFAULT (now() + interval '7 days'),
  reminder_days_sent integer[] NOT NULL DEFAULT '{}'::integer[],
  reviewed_by uuid,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.organization_kyc_verifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kyc_select_org_members" ON public.organization_kyc_verifications;
CREATE POLICY "kyc_select_org_members"
  ON public.organization_kyc_verifications
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.agents a
      WHERE a.organization_id = organization_kyc_verifications.organization_id
        AND a.user_id = auth.uid()
        AND a.ai = false
    )
    OR public.is_oem_operator()
  );

DROP POLICY IF EXISTS "kyc_oem_manage" ON public.organization_kyc_verifications;
CREATE POLICY "kyc_oem_manage"
  ON public.organization_kyc_verifications
  FOR ALL
  USING (public.is_oem_operator())
  WITH CHECK (public.is_oem_operator());

CREATE INDEX IF NOT EXISTS org_kyc_status_due_idx
  ON public.organization_kyc_verifications (status, due_at);
