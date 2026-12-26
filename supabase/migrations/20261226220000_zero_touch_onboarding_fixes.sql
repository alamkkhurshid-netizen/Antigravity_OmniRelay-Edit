-- Migration: Zero-Touch Onboarding Fixes
-- 1. Enable Admin, Growth, and Morning Brief defaults automatically on new organizations
-- 2. Backfill existing active/trialing organizations
-- 3. Allow clinic 'member' role to insert/update care_reminders when saving encounters

ALTER TABLE public.organizations
  ALTER COLUMN premium_admin_agent_active SET DEFAULT true,
  ALTER COLUMN premium_growth_agent_active SET DEFAULT true,
  ALTER COLUMN morning_brief_enabled SET DEFAULT true;

UPDATE public.organizations o
SET
  premium_admin_agent_active = true,
  premium_growth_agent_active = true,
  morning_brief_enabled = true
FROM public.entitlements e
WHERE e.organization_id = o.id
  AND e.status IN ('active', 'trialing')
  AND (
    o.premium_admin_agent_active = false
    OR o.premium_growth_agent_active = false
    OR o.morning_brief_enabled = false
  );

DROP POLICY IF EXISTS "admins create care reminders" ON public.care_reminders;
CREATE POLICY "admins create care reminders"
  ON public.care_reminders
  FOR INSERT
  TO authenticated
  WITH CHECK (
    private.is_organization_member(organization_id, 'member'::text)
    AND (created_by = auth.uid())
  );

DROP POLICY IF EXISTS "admins update care reminders" ON public.care_reminders;
CREATE POLICY "admins update care reminders"
  ON public.care_reminders
  FOR UPDATE
  TO authenticated
  USING (private.is_organization_member(organization_id, 'member'::text))
  WITH CHECK (
    private.is_organization_member(organization_id, 'member'::text)
    AND (created_by = auth.uid())
  );
