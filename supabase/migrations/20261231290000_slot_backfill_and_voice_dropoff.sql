-- ============================================================================
-- Unified Recovery System:
-- 1. slot_backfill_offers: tracks freed-slot WhatsApp wave (stage 1) ->
--    45-minute AI Voice escalation (stage 2) -> booked (3) / taken (4).
-- 2. voice_call_logs drop-off columns for mid-call (>=35s) recovery.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.slot_backfill_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  cancelled_appointment_id uuid NOT NULL,
  resource_id uuid,
  location_id uuid,
  slot_starts_at timestamptz NOT NULL,
  patient_phone text NOT NULL,
  doctor_name text,
  branch_name text,
  stage integer NOT NULL DEFAULT 1,
  wa_sent_at timestamptz NOT NULL DEFAULT now(),
  voice_attempted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cancelled_appointment_id, patient_phone)
);

ALTER TABLE public.slot_backfill_offers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "slot_backfill_org_read" ON public.slot_backfill_offers;
CREATE POLICY "slot_backfill_org_read"
  ON public.slot_backfill_offers
  FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.agents a
      WHERE a.organization_id = slot_backfill_offers.organization_id
        AND a.user_id = auth.uid()
        AND a.ai = false
    )
  );

CREATE INDEX IF NOT EXISTS slot_backfill_stage_wa_idx
  ON public.slot_backfill_offers (stage, wa_sent_at, slot_starts_at);

ALTER TABLE public.voice_call_logs
  ADD COLUMN IF NOT EXISTS dropoff_recovery_stage integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS dropoff_wa_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS dropoff_voice_attempted_at timestamptz;

CREATE INDEX IF NOT EXISTS voice_call_logs_dropoff_idx
  ON public.voice_call_logs (dropoff_recovery_stage, created_at)
  WHERE direction = 'inbound' AND duration_seconds >= 35;
