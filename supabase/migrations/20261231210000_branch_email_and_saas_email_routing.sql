-- ============================================================================
-- Add branch-level desk email column onto business_locations for multi-branch
-- hospitals & clinics so branch receptions receive direct booking notifications
-- ============================================================================

ALTER TABLE public.business_locations
  ADD COLUMN IF NOT EXISTS email text;
