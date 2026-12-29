-- ============================================================================
-- Self-Improving Onboarding Manager (Aarav) Knowledge Base & Gap Queue
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.onboarding_agent_kb (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_pattern text NOT NULL,
  verified_answer text,
  step_id text,
  status text NOT NULL DEFAULT 'gap_pending'
    CHECK (status IN ('gap_pending', 'approved', 'dismissed')),
  asked_count integer NOT NULL DEFAULT 1,
  sample_org_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  sample_user_phone text,
  approved_by uuid,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.onboarding_agent_kb ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "onboarding_kb_oem_all" ON public.onboarding_agent_kb;
CREATE POLICY "onboarding_kb_oem_all"
  ON public.onboarding_agent_kb
  FOR ALL
  USING (public.is_oem_operator())
  WITH CHECK (public.is_oem_operator());

CREATE INDEX IF NOT EXISTS onboarding_agent_kb_status_idx
  ON public.onboarding_agent_kb (status, asked_count DESC, updated_at DESC);
