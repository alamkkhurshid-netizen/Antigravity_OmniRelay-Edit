-- Family AI Voice Reminders: verified family phone whitelist + target routing
ALTER TABLE public.patient_family_members
  ADD COLUMN IF NOT EXISTS phone_e164 text,
  ADD COLUMN IF NOT EXISTS phone_verified_at timestamptz,
  ADD COLUMN IF NOT EXISTS consent_otp_hash text,
  ADD COLUMN IF NOT EXISTS consent_otp_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS opted_out_at timestamptz;

CREATE INDEX IF NOT EXISTS idx_patient_family_members_phone
  ON public.patient_family_members (account_id, phone_e164)
  WHERE phone_e164 IS NOT NULL;

ALTER TABLE public.patient_ai_voice_reminders
  ADD COLUMN IF NOT EXISTS target_family_member_id uuid REFERENCES public.patient_family_members(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS target_phone_e164 text;
