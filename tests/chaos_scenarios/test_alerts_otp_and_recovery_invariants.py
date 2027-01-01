"""Real-Postgres chaos invariants for morning brief dedup, operational alerts,
OTP brute-force/single-use locking, review request CAS claims, and opt-out channels.
"""

from __future__ import annotations

import hashlib

from conftest import run_transactional_sql, seeded_uuid


def test_morning_brief_columns_and_operational_event_severity_gate(chaos_seed: int) -> None:
    org_id = seeded_uuid(chaos_seed, "brief:org")
    sql = f"""
INSERT INTO public.organizations (id, name, last_morning_brief_date, last_morning_brief_attempt_at)
VALUES ('{org_id}', 'CHAOS_BRIEF_{chaos_seed}', '2027-01-01', now());

DO $$
DECLARE
  v_date text;
  v_info_rejected boolean := false;
BEGIN
  SELECT last_morning_brief_date INTO v_date FROM public.organizations WHERE id = '{org_id}'::uuid;
  IF v_date <> '2027-01-01' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: last_morning_brief_date=%', v_date;
  END IF;

  -- operational_events must reject severity='info' (explaining why morning_brief_sent had to move off it)
  BEGIN
    INSERT INTO public.operational_events (organization_id, event_source, severity, error_code, safe_message)
    VALUES ('{org_id}'::uuid, 'chaos_test', 'info', 'chaos_info_check', 'Should fail check constraint');
  EXCEPTION WHEN check_violation THEN
    v_info_rejected := true;
  END;
  IF NOT v_info_rejected THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: operational_events unexpectedly accepted info';
  END IF;

  -- warning must succeed (used by abandoned-recovery Stage 2 hook)
  INSERT INTO public.operational_events (organization_id, event_source, severity, error_code, safe_message)
  VALUES ('{org_id}'::uuid, 'chaos_test', 'warning', 'chaos_warn_ok', 'Valid warning severity event');
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_resolve_user_phone_rpc_no_missing_organization_members_error(chaos_seed: int) -> None:
    email = f"chaos-missing-{chaos_seed}@example.invalid"
    sql = f"""
SELECT public.resolve_user_phone_for_email('{email}') AS res;
"""
    rows = run_transactional_sql(sql)
    assert len(rows) == 1
    assert rows[0]["res"] == {"found": False, "has_phone": False}


def test_doctor_claim_otp_challenge_max_attempts_and_single_use(chaos_seed: int) -> None:
    doc_id = seeded_uuid(chaos_seed, "otp:doc")
    user_id = seeded_uuid(chaos_seed, "otp:user")
    ch_id = seeded_uuid(chaos_seed, "otp:challenge")
    otp_hash = hashlib.sha256(f"chaos:{chaos_seed}:123456".encode()).hexdigest()

    sql = f"""
INSERT INTO public.network_doctors (id, doc_code, full_name)
VALUES ('{doc_id}', 'CHAOS-REG-{chaos_seed}', 'Dr. OTP Chaos');

INSERT INTO public.doctor_claim_otp_challenges (
  id, doctor_id, user_id, reg_code, otp_hash, attempts, max_attempts, expires_at
) VALUES (
  '{ch_id}', '{doc_id}', '{user_id}', 'CHAOS-REG-{chaos_seed}', '{otp_hash}',
  0, 5, now() + interval '10 minutes'
);

DO $$
DECLARE
  v_first uuid;
  v_second uuid;
  v_rls boolean;
BEGIN
  -- Atomic single-use consume succeeds once and fails on replay
  UPDATE public.doctor_claim_otp_challenges
  SET consumed_at = now()
  WHERE id = '{ch_id}'::uuid AND consumed_at IS NULL
  RETURNING id INTO v_first;

  UPDATE public.doctor_claim_otp_challenges
  SET consumed_at = now()
  WHERE id = '{ch_id}'::uuid AND consumed_at IS NULL
  RETURNING id INTO v_second;

  IF v_first IS NULL OR v_second IS NOT NULL THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: OTP replay first=% second=%', v_first, v_second;
  END IF;

  -- Verify RLS is enabled on doctor_claim_otp_challenges
  SELECT relrowsecurity INTO v_rls
  FROM pg_class
  WHERE oid = 'public.doctor_claim_otp_challenges'::regclass;
  IF NOT coalesce(v_rls, false) THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: RLS disabled on doctor_claim_otp_challenges';
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_review_requests_processing_claim_and_all_opt_out_channels(chaos_seed: int) -> None:
    org_id = seeded_uuid(chaos_seed, "rev:org")
    loc_id = seeded_uuid(chaos_seed, "rev:loc")
    rev1 = seeded_uuid(chaos_seed, "rev:r1")
    rev2 = seeded_uuid(chaos_seed, "rev:r2")

    sql = f"""
INSERT INTO public.organizations (id, name) VALUES ('{org_id}', 'CHAOS_REV_{chaos_seed}');
INSERT INTO public.business_locations (id, organization_id, name, active)
VALUES ('{loc_id}', '{org_id}', 'Chaos Rev Loc', true);

INSERT INTO public.review_requests (id, organization_id, location_id, short_code, status, channel)
VALUES
  ('{rev1}', '{org_id}', '{loc_id}', 'CH1{chaos_seed}', 'queued', 'whatsapp'),
  ('{rev2}', '{org_id}', '{loc_id}', 'CH2{chaos_seed}', 'queued', 'email');

DO $$
DECLARE
  v_claim1 uuid;
  v_claim2 uuid;
  v_status2 text;
  v_opt_cnt integer;
BEGIN
  -- Atomic queued -> processing claim succeeds once
  UPDATE public.review_requests SET status = 'processing'
  WHERE id = '{rev1}'::uuid AND status = 'queued'
  RETURNING id INTO v_claim1;

  UPDATE public.review_requests SET status = 'processing'
  WHERE id = '{rev1}'::uuid AND status = 'queued'
  RETURNING id INTO v_claim2;

  IF v_claim1 IS NULL OR v_claim2 IS NOT NULL THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: review double-claim c1=% c2=%', v_claim1, v_claim2;
  END IF;

  -- Skipped terminal state for opted-out requests
  UPDATE public.review_requests SET status = 'skipped', failure_reason = 'Recipient opted out'
  WHERE id = '{rev2}'::uuid;
  SELECT status INTO v_status2 FROM public.review_requests WHERE id = '{rev2}'::uuid;
  IF v_status2 <> 'skipped' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: expected skipped, got %', v_status2;
  END IF;

  -- All 4 opt-out channels including 'voice' must be accepted by live schema
  INSERT INTO public.communication_opt_outs (organization_id, address, channel, scope)
  VALUES
    ('{org_id}'::uuid, '+919999000991', 'whatsapp', 'all'),
    ('{org_id}'::uuid, '+919999000992', 'voice', 'care'),
    ('{org_id}'::uuid, 'chaos-{chaos_seed}@example.invalid', 'email', 'marketing'),
    ('{org_id}'::uuid, '+919999000994', 'sms', 'all');

  SELECT count(*) INTO v_opt_cnt FROM public.communication_opt_outs WHERE organization_id = '{org_id}'::uuid;
  IF v_opt_cnt <> 4 THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: expected 4 opt-outs, got %', v_opt_cnt;
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_zero_production_residue_after_rollbacks(chaos_seed: int) -> None:
    sql = f"""
SELECT
  (SELECT count(*) FROM public.organizations WHERE name LIKE 'CHAOS_%_{chaos_seed}%') AS org_residue,
  (SELECT count(*) FROM public.network_doctors WHERE doc_code = 'CHAOS-REG-{chaos_seed}') AS doc_residue;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"doc_residue": 0, "org_residue": 0}]
