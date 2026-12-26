-- Quick Actions: Daily Auto-Expiring Live Queue State, Action Audit/Idempotency, and Utility Event Types

CREATE TABLE IF NOT EXISTS public.live_queue_state (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  resource_id uuid NOT NULL REFERENCES public.booking_resources(id) ON DELETE CASCADE,
  location_id uuid REFERENCES public.business_locations(id) ON DELETE CASCADE,
  location_key text GENERATED ALWAYS AS (COALESCE(location_id::text, 'all')) STORED,
  queue_date date NOT NULL,
  delay_minutes integer NOT NULL DEFAULT 0 CHECK (delay_minutes BETWEEN -60 AND 360),
  delay_reason text,
  now_serving_token integer NOT NULL DEFAULT 0 CHECK (now_serving_token >= 0),
  manual_walkin_ahead integer NOT NULL DEFAULT 0 CHECK (manual_walkin_ahead BETWEEN 0 AND 200),
  pace_note text,
  updated_by uuid REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, resource_id, queue_date, location_key)
);

CREATE INDEX IF NOT EXISTS idx_live_queue_state_lookup
  ON public.live_queue_state (organization_id, queue_date, resource_id);

ALTER TABLE public.live_queue_state ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members read live queue state" ON public.live_queue_state;
CREATE POLICY "members read live queue state"
  ON public.live_queue_state FOR SELECT TO authenticated
  USING (private.is_organization_member(organization_id, 'member'));

DROP POLICY IF EXISTS "admins manage live queue state" ON public.live_queue_state;
CREATE POLICY "admins manage live queue state"
  ON public.live_queue_state FOR ALL TO authenticated
  USING (private.is_organization_member(organization_id, 'admin'))
  WITH CHECK (private.is_organization_member(organization_id, 'admin'));

GRANT SELECT, INSERT, UPDATE ON public.live_queue_state TO authenticated;
GRANT ALL ON public.live_queue_state TO service_role;

CREATE TABLE IF NOT EXISTS public.quick_action_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  actor_user_id uuid NOT NULL REFERENCES auth.users(id),
  action_type text NOT NULL CHECK (action_type IN (
    'opd_delay',
    'emergency_leave',
    'extra_slots_waitlist',
    'substitute_doctor',
    'clinic_closure',
    'health_camp',
    'queue_nudge',
    'walk_in_token',
    'care_pass_blast'
  )),
  scope text NOT NULL DEFAULT 'single_doctor' CHECK (scope IN ('single_doctor', 'department', 'clinic')),
  idempotency_key text NOT NULL,
  request_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  result_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  affected_count integer NOT NULL DEFAULT 0,
  wa_sent_count integer NOT NULL DEFAULT 0,
  callback_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_quick_action_runs_org_created
  ON public.quick_action_runs (organization_id, created_at DESC);

ALTER TABLE public.quick_action_runs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "members read quick action runs" ON public.quick_action_runs;
CREATE POLICY "members read quick action runs"
  ON public.quick_action_runs FOR SELECT TO authenticated
  USING (private.is_organization_member(organization_id, 'member'));

DROP POLICY IF EXISTS "admins insert quick action runs" ON public.quick_action_runs;
CREATE POLICY "admins insert quick action runs"
  ON public.quick_action_runs FOR INSERT TO authenticated
  WITH CHECK (private.is_organization_member(organization_id, 'admin'));

GRANT SELECT, INSERT ON public.quick_action_runs TO authenticated;
GRANT ALL ON public.quick_action_runs TO service_role;

-- Permit strict-UTILITY OPD delay and live queue patient alert template events
ALTER TABLE public.channel_message_templates
  DROP CONSTRAINT IF EXISTS channel_message_templates_event_type_check;

ALTER TABLE public.channel_message_templates
  ADD CONSTRAINT channel_message_templates_event_type_check
  CHECK (event_type IN (
    'confirmation', 'reminder_24h', 'reminder_2h', 'follow_up', 'cancellation', 'reschedule',
    'care_campaign', 'marketing_campaign', 'emergency_notice', 'booking_otp', 'doctor_queue',
    'care_reminder', 'payment_action', 'payment_confirmation',
    'care_pass_invite', 'express_followup_reminder', 'doctor_doc_id_welcome',
    'doctor_daily_roster_summary', 'doctor_patient_message_alert', 'booking_resume',
    'opd_delay_notice', 'queue_turn_alert'
  ));
