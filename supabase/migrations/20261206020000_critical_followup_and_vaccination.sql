-- Critical Follow-Up & Vaccination Reminder Queue
CREATE TABLE IF NOT EXISTS public.patient_followups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  patient_name text NOT NULL,
  patient_phone text NOT NULL,
  doctor_name text,
  followup_type text NOT NULL CHECK (followup_type IN ('critical_followup', 'vaccination')),
  vaccine_name text,
  dose_number text,
  reason text,
  due_at timestamptz NOT NULL,
  priority text NOT NULL DEFAULT 'high' CHECK (priority IN ('normal', 'high', 'critical')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'notified', 'booked', 'completed', 'cancelled')),
  appointment_id uuid REFERENCES public.appointments(id) ON DELETE SET NULL,
  last_called_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_followups_due
  ON public.patient_followups (status, due_at);

CREATE INDEX IF NOT EXISTS idx_patient_followups_org_due
  ON public.patient_followups (organization_id, status, due_at);

ALTER TABLE public.patient_followups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS patient_followups_member_read ON public.patient_followups;
CREATE POLICY patient_followups_member_read ON public.patient_followups
  FOR SELECT TO authenticated
  USING (private.is_organization_member(organization_id, 'member'));

DROP POLICY IF EXISTS patient_followups_member_insert ON public.patient_followups;
CREATE POLICY patient_followups_member_insert ON public.patient_followups
  FOR INSERT TO authenticated
  WITH CHECK (private.is_organization_member(organization_id, 'member'));

DROP POLICY IF EXISTS patient_followups_member_update ON public.patient_followups;
CREATE POLICY patient_followups_member_update ON public.patient_followups
  FOR UPDATE TO authenticated
  USING (private.is_organization_member(organization_id, 'member'))
  WITH CHECK (private.is_organization_member(organization_id, 'member'));
