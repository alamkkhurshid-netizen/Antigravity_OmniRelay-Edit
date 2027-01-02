-- =============================================================================
-- Slice 3: Expand-Only Durable Copilot Workflow Engine, Budgets, Memory & Prefs
-- =============================================================================
-- SAFETY GUARANTEE:
--   - 100% additive (CREATE TABLE IF NOT EXISTS / CREATE OR REPLACE FUNCTION).
--   - ZERO modifications to ANY existing table, column, trigger, policy, or cron.
--   - Existing booking, WhatsApp, Voice, Billing, Quick Actions, and Care Pass flows
--     remain completely untouched.
--   - Policies D5 & D6 honored:
--       D5: Care Voice calls queue for 08:00 IST when confirmed outside 08:00-20:30 IST.
--       D6: Prepaid visits on Doctor Leave offer free reschedule first; refunds remain
--           separate Owner Tier-2 actions (never auto-refunded by workflows).
-- =============================================================================

-- 1. Durable multi-step workflow runs (refresh-safe Mission Cards)
CREATE TABLE IF NOT EXISTS public.copilot_workflow_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL,
  doctor_scope_id uuid NULL,
  playbook text NOT NULL CHECK (playbook IN (
    'p1_doctor_leave',
    'p2_branch_closure',
    'p3_opd_delay',
    'p5_abandoned_recovery',
    'p7_substitute_handover',
    'p9_broadcast_campaign',
    'p12_executive_report'
  )),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending',
    'running',
    'waiting_window',
    'held_low_balance',
    'paused',
    'completed',
    'completed_with_exceptions',
    'cancelled',
    'failed'
  )),
  snapshot_hash text NOT NULL,
  policy_version text NOT NULL DEFAULT 'slice3_v1',
  max_voice_calls integer NOT NULL DEFAULT 0 CHECK (max_voice_calls >= 0 AND max_voice_calls <= 500),
  max_llm_calls integer NOT NULL DEFAULT 0 CHECK (max_llm_calls >= 0 AND max_llm_calls <= 500),
  idempotency_key text NOT NULL UNIQUE,
  summary_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz NULL,
  UNIQUE (id, organization_id)
);

CREATE INDEX IF NOT EXISTS idx_copilot_wf_runs_org_created
  ON public.copilot_workflow_runs (organization_id, created_at DESC);

ALTER TABLE public.copilot_workflow_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS copilot_wf_runs_select_authorized ON public.copilot_workflow_runs;
CREATE POLICY copilot_wf_runs_select_authorized
  ON public.copilot_workflow_runs
  FOR SELECT
  TO authenticated
  USING (
    public.is_organization_member(organization_id, 'admin')
    OR (
      doctor_scope_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.doctor_clinic_links dcl
        JOIN public.network_doctors nd ON nd.id = dcl.doctor_id
        WHERE dcl.organization_id = copilot_workflow_runs.organization_id
          AND dcl.resource_id = copilot_workflow_runs.doctor_scope_id
          AND dcl.status = 'active'
          AND nd.user_id = auth.uid()
      )
    )
  );

REVOKE ALL ON TABLE public.copilot_workflow_runs FROM public, anon, authenticated;
GRANT SELECT ON TABLE public.copilot_workflow_runs TO authenticated;
GRANT ALL ON TABLE public.copilot_workflow_runs TO service_role;

-- 2. Individual durable workflow steps (idempotent dispatch & reconciliation)
CREATE TABLE IF NOT EXISTS public.copilot_workflow_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_id uuid NOT NULL,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  step_type text NOT NULL CHECK (step_type IN (
    'whatsapp_notice',
    'voice_call',
    'email_report',
    'desk_task',
    'rebook_followup'
  )),
  patient_id uuid NULL,
  appointment_id uuid NULL,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'voice', 'email', 'desk')),
  scheduled_for timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending',
    'claimed',
    'queued',
    'submitted',
    'accepted',
    'delivered',
    'read',
    'completed',
    'skipped',
    'held_low_balance',
    'held_quiet_hours',
    'held_budget_cap',
    'paused_by_kill_switch',
    'unknown_pending_reconcile',
    'failed',
    'cancelled'
  )),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  max_attempts integer NOT NULL DEFAULT 3 CHECK (max_attempts >= 1 AND max_attempts <= 10),
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  provider_msg_id text NULL,
  last_error_code text NULL,
  skip_reason text NULL,
  idempotency_key text NOT NULL UNIQUE,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  result_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  locked_at timestamptz NULL,
  locked_by text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (run_id, organization_id)
    REFERENCES public.copilot_workflow_runs(id, organization_id)
    ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_copilot_wf_steps_due
  ON public.copilot_workflow_steps (scheduled_for, next_attempt_at)
  WHERE status IN ('pending', 'held_quiet_hours', 'claimed');

CREATE INDEX IF NOT EXISTS idx_copilot_wf_steps_run
  ON public.copilot_workflow_steps (run_id, status);

CREATE INDEX IF NOT EXISTS idx_copilot_wf_steps_org_status
  ON public.copilot_workflow_steps (organization_id, status, created_at DESC);

ALTER TABLE public.copilot_workflow_steps ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS copilot_wf_steps_select_authorized ON public.copilot_workflow_steps;
CREATE POLICY copilot_wf_steps_select_authorized
  ON public.copilot_workflow_steps
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.copilot_workflow_runs r
      WHERE r.id = copilot_workflow_steps.run_id
        AND r.organization_id = copilot_workflow_steps.organization_id
        AND (
          public.is_organization_member(r.organization_id, 'admin')
          OR (
            r.doctor_scope_id IS NOT NULL
            AND EXISTS (
              SELECT 1
              FROM public.doctor_clinic_links dcl
              JOIN public.network_doctors nd ON nd.id = dcl.doctor_id
              WHERE dcl.organization_id = r.organization_id
                AND dcl.resource_id = r.doctor_scope_id
                AND dcl.status = 'active'
                AND nd.user_id = auth.uid()
            )
          )
        )
    )
  );

REVOKE ALL ON TABLE public.copilot_workflow_steps FROM public, anon, authenticated;
GRANT SELECT ON TABLE public.copilot_workflow_steps TO authenticated;
GRANT ALL ON TABLE public.copilot_workflow_steps TO service_role;

-- 3. Inner-wall per-clinic daily AI & Voice budgets (guards shared spend bucket)
CREATE TABLE IF NOT EXISTS public.copilot_clinic_budgets (
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  usage_date date NOT NULL,
  daily_llm_limit integer NOT NULL DEFAULT 300 CHECK (daily_llm_limit >= 0),
  used_llm_reserved integer NOT NULL DEFAULT 0 CHECK (used_llm_reserved >= 0),
  used_llm_actual integer NOT NULL DEFAULT 0 CHECK (used_llm_actual >= 0),
  daily_voice_limit integer NOT NULL DEFAULT 50 CHECK (daily_voice_limit >= 0),
  used_voice_count integer NOT NULL DEFAULT 0 CHECK (used_voice_count >= 0),
  paused_reason text NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (organization_id, usage_date)
);

ALTER TABLE public.copilot_clinic_budgets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS copilot_budgets_select_admin ON public.copilot_clinic_budgets;
CREATE POLICY copilot_budgets_select_admin
  ON public.copilot_clinic_budgets
  FOR SELECT
  TO authenticated
  USING (public.is_organization_member(organization_id, 'admin'));

REVOKE ALL ON TABLE public.copilot_clinic_budgets FROM public, anon, authenticated;
GRANT SELECT ON TABLE public.copilot_clinic_budgets TO authenticated;
GRANT ALL ON TABLE public.copilot_clinic_budgets TO service_role;

-- 4. Scoped 90-day conversation memory (strictly separate from Zero-PHI RAG)
CREATE TABLE IF NOT EXISTS public.copilot_memory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  entity_type text NOT NULL CHECK (entity_type IN ('patient', 'doctor', 'appointment', 'campaign', 'ops_incident')),
  entity_id uuid NOT NULL,
  doctor_scope_id uuid NULL,
  allowed_min_role text NOT NULL DEFAULT 'admin' CHECK (allowed_min_role IN ('member', 'admin', 'owner')),
  summary_text text NOT NULL,
  source_href text NOT NULL CHECK (source_href LIKE '/%' AND source_href NOT LIKE '//%' AND source_href NOT LIKE '/\\%'),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '90 days'),
  CHECK (expires_at > created_at AND expires_at <= created_at + interval '90 days')
);

CREATE INDEX IF NOT EXISTS idx_copilot_memory_org_entity
  ON public.copilot_memory_items (organization_id, entity_type, entity_id, expires_at DESC);

CREATE INDEX IF NOT EXISTS idx_copilot_memory_expiry
  ON public.copilot_memory_items (expires_at);

ALTER TABLE public.copilot_memory_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS copilot_memory_select_scoped ON public.copilot_memory_items;
CREATE POLICY copilot_memory_select_scoped
  ON public.copilot_memory_items
  FOR SELECT
  TO authenticated
  USING (
    expires_at > now()
    AND (
      (allowed_min_role = 'owner' AND public.is_organization_member(organization_id, 'owner'))
      OR (allowed_min_role = 'admin' AND public.is_organization_member(organization_id, 'admin'))
      OR (
        allowed_min_role = 'member'
        AND (
          public.is_organization_member(organization_id, 'member')
          OR (
            doctor_scope_id IS NOT NULL
            AND EXISTS (
              SELECT 1
              FROM public.doctor_clinic_links dcl
              JOIN public.network_doctors nd ON nd.id = dcl.doctor_id
              WHERE dcl.organization_id = copilot_memory_items.organization_id
                AND dcl.resource_id = copilot_memory_items.doctor_scope_id
                AND dcl.status = 'active'
                AND nd.user_id = auth.uid()
            )
          )
        )
      )
    )
  );

REVOKE ALL ON TABLE public.copilot_memory_items FROM public, anon, authenticated;
GRANT SELECT ON TABLE public.copilot_memory_items TO authenticated;
GRANT ALL ON TABLE public.copilot_memory_items TO service_role;

-- 5. Per-user AI Home & workflow preferences (role_scope strictly bound to caller role)
CREATE TABLE IF NOT EXISTS public.copilot_user_preferences (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  role_scope text NOT NULL CHECK (role_scope IN ('owner', 'admin', 'member', 'visiting_doctor')),
  landing_view text NOT NULL DEFAULT 'ai_home' CHECK (landing_view IN ('ai_home', 'classic_crm')),
  default_leave_channel text NOT NULL DEFAULT 'whatsapp_voice' CHECK (default_leave_channel IN ('whatsapp', 'whatsapp_voice', 'substitute')),
  preferred_substitute_id uuid NULL,
  weekly_digest_opt_in boolean NOT NULL DEFAULT false,
  monthly_digest_opt_in boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, organization_id, role_scope)
);

ALTER TABLE public.copilot_user_preferences ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS copilot_prefs_self_all ON public.copilot_user_preferences;
CREATE POLICY copilot_prefs_self_all
  ON public.copilot_user_preferences
  FOR ALL
  TO authenticated
  USING (
    user_id = auth.uid()
    AND (
      (role_scope = 'owner' AND public.is_organization_member(organization_id, 'owner'))
      OR (role_scope = 'admin' AND public.is_organization_member(organization_id, 'admin'))
      OR (role_scope = 'member' AND public.is_organization_member(organization_id, 'member'))
      OR (
        role_scope = 'visiting_doctor'
        AND EXISTS (
          SELECT 1
          FROM public.doctor_clinic_links dcl
          JOIN public.network_doctors nd ON nd.id = dcl.doctor_id
          WHERE dcl.organization_id = copilot_user_preferences.organization_id
            AND dcl.status = 'active'
            AND nd.user_id = auth.uid()
        )
      )
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND (
      (role_scope = 'owner' AND public.is_organization_member(organization_id, 'owner'))
      OR (role_scope = 'admin' AND public.is_organization_member(organization_id, 'admin'))
      OR (role_scope = 'member' AND public.is_organization_member(organization_id, 'member'))
      OR (
        role_scope = 'visiting_doctor'
        AND EXISTS (
          SELECT 1
          FROM public.doctor_clinic_links dcl
          JOIN public.network_doctors nd ON nd.id = dcl.doctor_id
          WHERE dcl.organization_id = copilot_user_preferences.organization_id
            AND dcl.status = 'active'
            AND nd.user_id = auth.uid()
        )
      )
    )
  );

REVOKE ALL ON TABLE public.copilot_user_preferences FROM public, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.copilot_user_preferences TO authenticated;
GRANT ALL ON TABLE public.copilot_user_preferences TO service_role;

-- =============================================================================
-- Atomic service_role-only RPCs (SET search_path = '')
-- =============================================================================

CREATE OR REPLACE FUNCTION public.claim_copilot_workflow_steps(
  p_worker_id text,
  p_limit integer DEFAULT 20
)
RETURNS SETOF public.copilot_workflow_steps
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_safe_limit integer := GREATEST(1, LEAST(COALESCE(p_limit, 20), 100));
BEGIN
  RETURN QUERY
  WITH ranked AS (
    SELECT
      s.id,
      s.scheduled_for,
      s.created_at,
      ROW_NUMBER() OVER (PARTITION BY s.organization_id ORDER BY s.scheduled_for ASC, s.created_at ASC) AS org_rank
    FROM public.copilot_workflow_steps s
    WHERE (
      (s.status IN ('pending', 'held_quiet_hours') AND s.scheduled_for <= now() AND s.next_attempt_at <= now())
      OR (s.status = 'claimed' AND s.locked_at < now() - interval '5 minutes')
    )
      AND s.attempts < s.max_attempts
  ),
  claimable AS (
    SELECT s.id
    FROM public.copilot_workflow_steps s
    JOIN ranked r ON r.id = s.id
    WHERE (
      (s.status IN ('pending', 'held_quiet_hours') AND s.scheduled_for <= now() AND s.next_attempt_at <= now())
      OR (s.status = 'claimed' AND s.locked_at < now() - interval '5 minutes')
    )
      AND s.attempts < s.max_attempts
    ORDER BY r.org_rank ASC, r.scheduled_for ASC, r.created_at ASC
    LIMIT v_safe_limit
    FOR UPDATE OF s SKIP LOCKED
  )
  UPDATE public.copilot_workflow_steps s
  SET
    status = 'claimed',
    locked_at = now(),
    locked_by = LEFT(COALESCE(p_worker_id, 'worker'), 80),
    attempts = s.attempts + 1,
    updated_at = now()
  FROM claimable c
  WHERE s.id = c.id
    AND (
      (s.status IN ('pending', 'held_quiet_hours') AND s.scheduled_for <= now() AND s.next_attempt_at <= now())
      OR (s.status = 'claimed' AND s.locked_at < now() - interval '5 minutes')
    )
    AND s.attempts < s.max_attempts
  RETURNING s.*;
END;
$$;

REVOKE ALL ON FUNCTION public.claim_copilot_workflow_steps(text, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_copilot_workflow_steps(text, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.reserve_copilot_clinic_budget(
  p_organization_id uuid,
  p_usage_date date,
  p_llm_delta integer DEFAULT 0,
  p_voice_delta integer DEFAULT 0,
  p_default_llm_limit integer DEFAULT 300,
  p_default_voice_limit integer DEFAULT 50
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.copilot_clinic_budgets%ROWTYPE;
  v_llm integer := GREATEST(0, COALESCE(p_llm_delta, 0));
  v_voice integer := GREATEST(0, COALESCE(p_voice_delta, 0));
  v_date date := COALESCE(p_usage_date, (now() AT TIME ZONE 'Asia/Kolkata')::date);
BEGIN
  INSERT INTO public.copilot_clinic_budgets (
    organization_id, usage_date, daily_llm_limit, daily_voice_limit
  ) VALUES (
    p_organization_id,
    v_date,
    GREATEST(0, COALESCE(p_default_llm_limit, 300)),
    GREATEST(0, COALESCE(p_default_voice_limit, 50))
  )
  ON CONFLICT (organization_id, usage_date) DO NOTHING;

  SELECT * INTO v_row
  FROM public.copilot_clinic_budgets
  WHERE organization_id = p_organization_id
    AND usage_date = v_date
  FOR UPDATE;

  IF NOT FOUND OR v_row.paused_reason IS NOT NULL THEN
    RETURN false;
  END IF;

  IF v_row.used_llm_reserved + v_row.used_llm_actual + v_llm > v_row.daily_llm_limit THEN
    RETURN false;
  END IF;

  IF v_row.used_voice_count + v_voice > v_row.daily_voice_limit THEN
    RETURN false;
  END IF;

  UPDATE public.copilot_clinic_budgets
  SET
    used_llm_reserved = used_llm_reserved + v_llm,
    used_voice_count = used_voice_count + v_voice,
    updated_at = now()
  WHERE organization_id = v_row.organization_id
    AND usage_date = v_row.usage_date;

  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_copilot_clinic_budget(uuid, date, integer, integer, integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_copilot_clinic_budget(uuid, date, integer, integer, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.release_copilot_clinic_budget(
  p_organization_id uuid,
  p_usage_date date,
  p_llm_refund integer DEFAULT 0,
  p_voice_refund integer DEFAULT 0
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  UPDATE public.copilot_clinic_budgets
  SET
    used_llm_reserved = GREATEST(0, used_llm_reserved - GREATEST(0, COALESCE(p_llm_refund, 0))),
    used_voice_count = GREATEST(0, used_voice_count - GREATEST(0, COALESCE(p_voice_refund, 0))),
    updated_at = now()
  WHERE organization_id = p_organization_id
    AND usage_date = COALESCE(p_usage_date, (now() AT TIME ZONE 'Asia/Kolkata')::date);
END;
$$;

REVOKE ALL ON FUNCTION public.release_copilot_clinic_budget(uuid, date, integer, integer) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_copilot_clinic_budget(uuid, date, integer, integer) TO service_role;

CREATE OR REPLACE FUNCTION public.purge_expired_copilot_memory()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_deleted integer := 0;
BEGIN
  DELETE FROM public.copilot_memory_items
  WHERE expires_at <= now();
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.purge_expired_copilot_memory() FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.purge_expired_copilot_memory() TO service_role;

-- Safe DB-internal daily memory purge cron (zero external HTTP calls, zero risk to existing crons)
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    IF NOT EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge-expired-copilot-memory-daily') THEN
      PERFORM cron.schedule(
        'purge-expired-copilot-memory-daily',
        '15 21 * * *',
        'SELECT public.purge_expired_copilot_memory();'
      );
    END IF;
  END IF;
END
$$;

NOTIFY pgrst, 'reload schema';
