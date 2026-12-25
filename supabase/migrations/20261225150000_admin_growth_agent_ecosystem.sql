-- Admin Agent & Growth Officer Closed-Loop Automation Schema
-- Idempotent migration for:
-- 1. Atomic processing lock + dedupe_key on ai_agent_drafts
-- 2. patient_touchbase_logs to prevent duplicate post-visit / repeat-lab / vitals recalls
-- 3. Clinic owner brief preferences & scanner watermarks on organizations

-- 1) Extend ai_agent_drafts for atomic claim locks & deduplication
ALTER TABLE public.ai_agent_drafts
  ADD COLUMN IF NOT EXISTS dedupe_key text,
  ADD COLUMN IF NOT EXISTS impact_summary jsonb,
  ADD COLUMN IF NOT EXISTS approved_by uuid REFERENCES auth.users(id),
  ADD COLUMN IF NOT EXISTS executed_at timestamptz;

DO $$
DECLARE
  v_constraint_name text;
BEGIN
  SELECT con.conname INTO v_constraint_name
  FROM pg_constraint con
  JOIN pg_class rel ON rel.oid = con.conrelid
  JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
  WHERE nsp.nspname = 'public'
    AND rel.relname = 'ai_agent_drafts'
    AND con.contype = 'c'
    AND pg_get_constraintdef(con.oid) ILIKE '%status%';

  IF v_constraint_name IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.ai_agent_drafts DROP CONSTRAINT %I', v_constraint_name);
  END IF;
END $$;

ALTER TABLE public.ai_agent_drafts
  ADD CONSTRAINT ai_agent_drafts_status_check
  CHECK (status IN ('pending_approval', 'processing', 'approved', 'edited', 'rejected'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_ai_agent_drafts_active_dedupe
  ON public.ai_agent_drafts (organization_id, dedupe_key)
  WHERE dedupe_key IS NOT NULL AND status IN ('pending_approval', 'processing');

-- 2) Longitudinal Patient Touchbase & Recall Deduplication Log
CREATE TABLE IF NOT EXISTS public.patient_touchbase_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  patient_id uuid REFERENCES public.patient_profiles(id) ON DELETE SET NULL,
  patient_phone text,
  source_type text NOT NULL CHECK (source_type IN ('visit', 'lab', 'rx', 'vitals', 'missed_visit', 'waitlist')),
  source_id text NOT NULL,
  stage text NOT NULL CHECK (stage IN ('day_14', 'day_30', 'day_90', 'day_180', 'missed_winback', 'lab_90', 'vitals_nudge', 'rx_refill', 'waitlist_offer')),
  draft_id uuid REFERENCES public.ai_agent_drafts(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES public.campaigns(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'skipped', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_patient_touchbase_unique_stage
  ON public.patient_touchbase_logs (
    organization_id,
    stage,
    source_id,
    COALESCE(patient_id::text, patient_phone, '')
  );

CREATE INDEX IF NOT EXISTS idx_patient_touchbase_org_created
  ON public.patient_touchbase_logs (organization_id, created_at DESC);

ALTER TABLE public.patient_touchbase_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members read patient_touchbase_logs" ON public.patient_touchbase_logs;
CREATE POLICY "members read patient_touchbase_logs"
  ON public.patient_touchbase_logs FOR SELECT TO authenticated
  USING (private.is_organization_member(organization_id, 'member'));

DROP POLICY IF EXISTS "admins manage patient_touchbase_logs" ON public.patient_touchbase_logs;
CREATE POLICY "admins manage patient_touchbase_logs"
  ON public.patient_touchbase_logs FOR ALL TO authenticated
  USING (private.is_organization_member(organization_id, 'admin'))
  WITH CHECK (private.is_organization_member(organization_id, 'admin'));

-- 3) Organization Morning Brief Preferences & Agent Scan Watermarks
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS morning_brief_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS owner_whatsapp_phone text,
  ADD COLUMN IF NOT EXISTS last_admin_scan_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_growth_scan_at timestamptz;

-- Activate the Executive Agent Suite flags for existing active workspaces so pilot clinics can test immediately
UPDATE public.organizations
SET
  premium_support_agent_active = true,
  premium_cto_agent_active = true,
  premium_growth_agent_active = true,
  premium_admin_agent_active = true
WHERE (
  premium_support_agent_active = false
  OR premium_cto_agent_active = false
  OR premium_growth_agent_active = false
  OR premium_admin_agent_active = false
);
