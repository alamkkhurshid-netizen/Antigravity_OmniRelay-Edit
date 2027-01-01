-- Ensure public.system_runtime_controls has expires_at column
-- Fixes live runtime error 42703 logged by /api/cron/reminders:
--   column system_runtime_controls.expires_at does not exist
ALTER TABLE public.system_runtime_controls
  ADD COLUMN IF NOT EXISTS expires_at timestamptz;
