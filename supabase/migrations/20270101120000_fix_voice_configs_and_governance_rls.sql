-- Gate 2 C1: Fix CRITICAL live RLS drift on voice_agent_configs & ai_governance_queue
-- Verified read-only before applying:
--   1. public.voice_agent_configs has 0 browser/anon callers and VM has SUPABASE_SERVICE_ROLE_KEY=SET.
--   2. Proper tenant-scoped policies ("Admins manage own voice_agent_configs" and
--      "Tenants view own voice_agent_configs") already exist; dropping the two stale permissive
--      policies restores strict multi-tenant isolation immediately.
--   3. public.ai_governance_queue has 0 tenant callers (platform error/patch queue only).

DROP POLICY IF EXISTS "Users can manage their organization voice config" ON public.voice_agent_configs;
DROP POLICY IF EXISTS "Voice engine can resolve active configs by virtual number" ON public.voice_agent_configs;

DROP POLICY IF EXISTS "Admins can view the queue for dashboard monitoring" ON public.ai_governance_queue;
CREATE POLICY "Admins can view the queue for dashboard monitoring"
  ON public.ai_governance_queue
  FOR SELECT
  TO authenticated
  USING (COALESCE((SELECT private.is_platform_operator()), false) = true);
