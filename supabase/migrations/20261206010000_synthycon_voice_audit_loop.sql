-- Synthycon Voice Engine Audit & Continuous Learning Loop
-- Tables: voice_audit_runs, voice_clinic_weekly_audits, voice_audit_suggestions,
--         voice_audit_global_proposals, platform_voice_rules

CREATE TABLE IF NOT EXISTS public.voice_audit_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_scope TEXT NOT NULL CHECK (run_scope IN ('weekly_cron', 'manual_oem', 'manual_clinic')),
  triggered_by UUID,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  clinics_scanned INTEGER NOT NULL DEFAULT 0,
  calls_scanned INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('running', 'completed', 'failed')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  completed_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS public.voice_clinic_weekly_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES public.voice_audit_runs(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  clinic_name TEXT NOT NULL DEFAULT 'Clinic',
  quality_score SMALLINT NOT NULL CHECK (quality_score BETWEEN 0 AND 100),
  risk_tier TEXT NOT NULL CHECK (risk_tier IN ('green', 'amber', 'red')),
  total_calls INTEGER NOT NULL DEFAULT 0,
  flagged_calls INTEGER NOT NULL DEFAULT 0,
  booking_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  short_hangup_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
  avg_latency_ms INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL,
  top_friction_points JSONB NOT NULL DEFAULT '[]'::JSONB,
  unmet_patient_intents JSONB NOT NULL DEFAULT '[]'::JSONB,
  digest_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voice_clinic_weekly_audits_org_created
  ON public.voice_clinic_weekly_audits (organization_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_voice_clinic_weekly_audits_run
  ON public.voice_clinic_weekly_audits (run_id, risk_tier, quality_score ASC);

CREATE TABLE IF NOT EXISTS public.voice_audit_suggestions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  audit_id UUID NOT NULL REFERENCES public.voice_clinic_weekly_audits(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  track TEXT NOT NULL DEFAULT 'clinic_config' CHECK (track IN ('clinic_config')),
  category TEXT NOT NULL CHECK (category IN (
    'custom_faq',
    'doctor_alias',
    'diagnostic_prep',
    'greeting_tweak',
    'language_mode',
    'package_tweak'
  )),
  title TEXT NOT NULL,
  reason TEXT NOT NULL,
  evidence_count INTEGER NOT NULL DEFAULT 1,
  proposed_patch JSONB NOT NULL,
  approval_token TEXT UNIQUE NOT NULL,
  approval_token_expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved_applied', 'dismissed', 'rolled_back')),
  approved_by UUID,
  approved_via TEXT CHECK (approved_via IN ('dashboard', 'email_link', 'whatsapp_link', 'oem_concierge')),
  applied_at TIMESTAMPTZ,
  previous_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voice_audit_suggestions_org_status
  ON public.voice_audit_suggestions (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_voice_audit_suggestions_token
  ON public.voice_audit_suggestions (approval_token)
  WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.voice_audit_global_proposals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id UUID NOT NULL REFERENCES public.voice_audit_runs(id) ON DELETE CASCADE,
  proposal_type TEXT NOT NULL CHECK (proposal_type IN ('global_config', 'code_fix')),
  title TEXT NOT NULL,
  affected_clinics_count INTEGER NOT NULL DEFAULT 0,
  affected_calls_count INTEGER NOT NULL DEFAULT 0,
  anonymized_summary TEXT NOT NULL,
  proposed_rule_patch JSONB,
  antigravity_brief TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved_deployed', 'exported', 'dismissed')),
  approved_by UUID,
  deployed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voice_audit_global_proposals_status
  ON public.voice_audit_global_proposals (status, affected_clinics_count DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.platform_voice_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_key TEXT UNIQUE NOT NULL CHECK (rule_key IN ('global_keyterms', 'global_prompt_addenda', 'global_diagnostics_tips')),
  rule_value JSONB NOT NULL DEFAULT '[]'::JSONB,
  version INTEGER NOT NULL DEFAULT 1,
  updated_by UUID,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Enable Row-Level Security on all new tables
ALTER TABLE public.voice_audit_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_clinic_weekly_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_audit_suggestions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_audit_global_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_voice_rules ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.voice_audit_runs TO service_role;
GRANT SELECT ON public.voice_clinic_weekly_audits TO authenticated;
GRANT ALL ON public.voice_clinic_weekly_audits TO service_role;
GRANT SELECT, UPDATE ON public.voice_audit_suggestions TO authenticated;
GRANT ALL ON public.voice_audit_suggestions TO service_role;
GRANT ALL ON public.voice_audit_global_proposals TO service_role;
GRANT SELECT ON public.platform_voice_rules TO service_role;
GRANT ALL ON public.platform_voice_rules TO service_role;

DROP POLICY IF EXISTS voice_clinic_weekly_audits_member_read ON public.voice_clinic_weekly_audits;
CREATE POLICY voice_clinic_weekly_audits_member_read ON public.voice_clinic_weekly_audits
  FOR SELECT TO authenticated
  USING (private.is_organization_member(organization_id, 'member'));

DROP POLICY IF EXISTS voice_audit_suggestions_member_read ON public.voice_audit_suggestions;
CREATE POLICY voice_audit_suggestions_member_read ON public.voice_audit_suggestions
  FOR SELECT TO authenticated
  USING (private.is_organization_member(organization_id, 'member'));

DROP POLICY IF EXISTS voice_audit_suggestions_member_update ON public.voice_audit_suggestions;
CREATE POLICY voice_audit_suggestions_member_update ON public.voice_audit_suggestions
  FOR UPDATE TO authenticated
  USING (private.is_organization_member(organization_id, 'member'))
  WITH CHECK (private.is_organization_member(organization_id, 'member'));
