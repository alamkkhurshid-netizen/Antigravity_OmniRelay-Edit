-- ============================================================================
-- Harden RLS for patient_lab_observations & ai_usage_ledger
-- ============================================================================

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
        AND coalesce(a.extra->>'role', 'member') IN ('owner', 'admin')
        AND coalesce(a.extra->>'status', 'active') <> 'inactive'
    )
    OR EXISTS (
      SELECT 1
      FROM public.patient_documents pd
      JOIN public.network_doctors nd ON nd.id = pd.network_doctor_id
      WHERE pd.id = patient_lab_observations.document_id
        AND pd.organization_id = patient_lab_observations.organization_id
        AND nd.user_id = auth.uid()
    )
    OR EXISTS (
      SELECT 1
      FROM public.appointments ap
      JOIN public.network_doctors nd ON nd.id = ap.network_doctor_id
      WHERE ap.organization_id = patient_lab_observations.organization_id
        AND ap.patient_id = patient_lab_observations.patient_id
        AND ap.status <> 'cancelled'
        AND nd.user_id = auth.uid()
    )
  );

CREATE INDEX IF NOT EXISTS patient_lab_obs_org_patient_code_idx
  ON public.patient_lab_observations (organization_id, patient_id, canonical_code, observed_at DESC);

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
        AND coalesce(a.extra->>'role', 'member') IN ('owner', 'admin')
        AND coalesce(a.extra->>'status', 'active') <> 'inactive'
    )
  );
