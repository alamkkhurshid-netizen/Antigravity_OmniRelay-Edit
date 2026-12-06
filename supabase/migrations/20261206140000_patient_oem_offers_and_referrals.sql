-- Phase 3+: OEM Wellness/Affiliate Offers & Task-Gated Exclusive Share Pass Invites

CREATE TABLE IF NOT EXISTS public.oem_wellness_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text DEFAULT '',
  category text NOT NULL DEFAULT 'supplement',
  cta_label text NOT NULL DEFAULT 'Explore',
  affiliate_url text NOT NULL,
  badge_text text DEFAULT 'Synthycon OEM Pick',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.patient_share_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  invite_code text NOT NULL UNIQUE,
  week_key text NOT NULL,
  max_uses integer NOT NULL DEFAULT 2,
  used_count integer NOT NULL DEFAULT 0,
  unlocked_reason text DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, week_key)
);

CREATE TABLE IF NOT EXISTS public.patient_referral_progress (
  account_id uuid PRIMARY KEY REFERENCES public.patient_accounts(id) ON DELETE CASCADE,
  clinic_referrals_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.oem_wellness_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_share_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.patient_referral_progress ENABLE ROW LEVEL SECURITY;
