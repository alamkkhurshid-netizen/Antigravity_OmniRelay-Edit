-- Phase 1: Cross-Clinic DigiYatra-Style Patient Workspace v2
-- Adds phone-anchored patient_accounts, family profiles, medicine reminders,
-- clinic patient resources/broadcasts, and DPDP-compliant consent records.

CREATE TABLE IF NOT EXISTS public.patient_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 text NOT NULL UNIQUE,
  full_name text NOT NULL DEFAULT '',
  age integer CHECK (age IS NULL OR (age >= 0 AND age <= 125)),
  gender text DEFAULT '',
  email text DEFAULT '',
  pin_code text DEFAULT '',
  abha_id text,
  profile_completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.patient_family_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  full_name text NOT NULL,
  relation text NOT NULL DEFAULT 'self',
  age integer CHECK (age IS NULL OR (age >= 0 AND age <= 125)),
  gender text DEFAULT '',
  blood_group text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_patient_family_account
  ON public.patient_family_members(account_id);

CREATE TABLE IF NOT EXISTS public.medicine_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  family_member_id uuid REFERENCES public.patient_family_members(id) ON DELETE SET NULL,
  prescription_id uuid,
  medicine_name text NOT NULL,
  dosage text DEFAULT '',
  schedule_times jsonb NOT NULL DEFAULT '["08:00","20:00"]'::jsonb,
  channel text NOT NULL DEFAULT 'push',
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_medicine_reminders_account
  ON public.medicine_reminders(account_id, active);

CREATE TABLE IF NOT EXISTS public.clinic_patient_resources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  title text NOT NULL,
  resource_type text NOT NULL DEFAULT 'broadcast',
  description text DEFAULT '',
  file_url text,
  external_link text,
  published_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_clinic_patient_resources_org
  ON public.clinic_patient_resources(organization_id, published_at DESC);

CREATE TABLE IF NOT EXISTS public.patient_consents (
  account_id uuid PRIMARY KEY REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  analytics_cookies boolean NOT NULL DEFAULT false,
  personalized_wellness_offers boolean NOT NULL DEFAULT false,
  whatsapp_reminders boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.patient_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.medicine_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.clinic_patient_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_consents ENABLE ROW LEVEL SECURITY;

-- Service role full access policies (patient portal routes authenticate via HttpOnly signed session cookie)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'clinic_patient_resources' AND policyname = 'clinic_resources_org_member_manage') THEN
    CREATE POLICY clinic_resources_org_member_manage
      ON public.clinic_patient_resources
      FOR ALL
      USING (
        EXISTS (
          SELECT 1 FROM public.organization_members om
          WHERE om.organization_id = clinic_patient_resources.organization_id
            AND om.user_id = auth.uid()
        )
      )
      WITH CHECK (
        EXISTS (
          SELECT 1 FROM public.organization_members om
          WHERE om.organization_id = clinic_patient_resources.organization_id
            AND om.user_id = auth.uid()
        )
      );
  END IF;
END $$;
