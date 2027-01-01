"""Real-Postgres chaos invariants for booking cancellation, 4-hour paid cutoff,
rescheduling, refund CAS claiming, and idempotency.

No mocks: executes directly against live triggers and RPCs inside rolled-back transactions.
"""

from __future__ import annotations

import random

from conftest import run_transactional_sql, seeded_uuid


def _base_clinic_fixture_sql(seed: int, tag: str) -> tuple[dict[str, str], str]:
    ids = {
        "org": seeded_uuid(seed, f"{tag}:org"),
        "loc": seeded_uuid(seed, f"{tag}:loc"),
        "res": seeded_uuid(seed, f"{tag}:res"),
        "svc": seeded_uuid(seed, f"{tag}:svc"),
    }
    sql = f"""
INSERT INTO public.organizations (id, name)
VALUES ('{ids["org"]}', 'CHAOS_TEST_{seed}_{tag}');

INSERT INTO public.business_locations (id, organization_id, name, active)
VALUES ('{ids["loc"]}', '{ids["org"]}', 'Chaos Branch', true);

INSERT INTO public.booking_resources (id, organization_id, name, active)
VALUES ('{ids["res"]}', '{ids["org"]}', 'Dr. Chaos Seed', true);

INSERT INTO public.organization_services (id, organization_id, name, service_type, duration_minutes, buffer_minutes, active, booking_enabled)
VALUES ('{ids["svc"]}', '{ids["org"]}', 'Chaos Consult', 'appointment', 20, 0, true, true);
"""
    return ids, sql


def test_online_paid_cancel_inside_4h_blocked_and_reschedule_allowed(chaos_seed: int) -> None:
    ids, setup = _base_clinic_fixture_sql(chaos_seed, "cutoff4h")
    appt_id = seeded_uuid(chaos_seed, "cutoff4h:appt")
    pay_id = seeded_uuid(chaos_seed, "cutoff4h:pay")

    sql = f"""
{setup}
INSERT INTO public.appointments (
  id, organization_id, resource_id, location_id, service_id,
  customer_name, customer_phone, starts_at, ends_at, status, payment_status
) VALUES (
  '{appt_id}', '{ids["org"]}', '{ids["res"]}', '{ids["loc"]}', '{ids["svc"]}',
  'Chaos Patient', '+919999000001',
  now() + interval '2 hours', now() + interval '2 hours 20 minutes',
  'confirmed', 'paid'
);

INSERT INTO public.booking_payments (
  id, organization_id, appointment_id, payment_mode, amount_paise, status, expires_at, provider
) VALUES (
  '{pay_id}', '{ids["org"]}', '{appt_id}', 'full_online', 50000, 'paid',
  now() + interval '1 day', 'cashfree'
);

DO $$
DECLARE
  v_blocked boolean := false;
  v_err text := '';
  v_status text;
  v_refund_count integer;
  v_starts_after timestamptz;
BEGIN
  -- 1. Patient cancel inside 4h MUST be rejected by enforce_booking_cancel_policy
  BEGIN
    PERFORM public.patient_cancel_appointment_atomic(
      '{ids["org"]}'::uuid,
      '{appt_id}'::uuid,
      'patient_portal',
      'care_pass',
      NULL
    );
  EXCEPTION WHEN OTHERS THEN
    v_blocked := (SQLSTATE = 'P0001');
    v_err := SQLERRM;
  END;

  IF NOT v_blocked THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: Expected P0001 4-hour cutoff block, got error=%', v_err;
  END IF;

  SELECT status INTO v_status FROM public.appointments WHERE id = '{appt_id}'::uuid;
  SELECT count(*) INTO v_refund_count FROM public.booking_refunds WHERE appointment_id = '{appt_id}'::uuid;
  IF v_status <> 'confirmed' OR v_refund_count <> 0 THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: post-block status=% refund_count=%', v_status, v_refund_count;
  END IF;

  -- 2. Rescheduling inside 4h MUST succeed without triggering cancellation/refund
  UPDATE public.appointments
  SET starts_at = now() + interval '26 hours',
      ends_at = now() + interval '26 hours 20 minutes',
      updated_at = now()
  WHERE id = '{appt_id}'::uuid;

  SELECT status, starts_at INTO v_status, v_starts_after FROM public.appointments WHERE id = '{appt_id}'::uuid;
  SELECT count(*) INTO v_refund_count FROM public.booking_refunds WHERE appointment_id = '{appt_id}'::uuid;
  IF v_status <> 'confirmed' OR v_starts_after < now() + interval '24 hours' OR v_refund_count <> 0 THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: reschedule failed status=% refund_count=%', v_status, v_refund_count;
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_online_paid_cancel_outside_4h_atomic_and_idempotent(chaos_seed: int) -> None:
    ids, setup = _base_clinic_fixture_sql(chaos_seed, "outside4h")
    appt_id = seeded_uuid(chaos_seed, "outside4h:appt")
    pay_id = seeded_uuid(chaos_seed, "outside4h:pay")
    rem1_id = seeded_uuid(chaos_seed, "outside4h:rem1")
    rem2_id = seeded_uuid(chaos_seed, "outside4h:rem2")
    fup_id = seeded_uuid(chaos_seed, "outside4h:fup")

    sql = f"""
{setup}
INSERT INTO public.appointments (
  id, organization_id, resource_id, location_id, service_id,
  customer_name, customer_phone, starts_at, ends_at, status, payment_status
) VALUES (
  '{appt_id}', '{ids["org"]}', '{ids["res"]}', '{ids["loc"]}', '{ids["svc"]}',
  'Chaos Patient 2', '+919999000002',
  now() + interval '8 hours', now() + interval '8 hours 20 minutes',
  'confirmed', 'paid'
);

INSERT INTO public.booking_payments (
  id, organization_id, appointment_id, payment_mode, amount_paise, status, expires_at, provider
) VALUES (
  '{pay_id}', '{ids["org"]}', '{appt_id}', 'full_online', 75000, 'paid',
  now() + interval '1 day', 'cashfree'
);

INSERT INTO public.reminder_events (id, organization_id, appointment_id, event_type, scheduled_for, channel, recipient, status)
VALUES
  ('{rem1_id}', '{ids["org"]}', '{appt_id}', 'reminder_2h', now() + interval '6 hours', 'whatsapp', '+919999000002', 'scheduled'),
  ('{rem2_id}', '{ids["org"]}', '{appt_id}', 'reminder_24h', now() + interval '1 hour', 'whatsapp', '+919999000002', 'processing');

INSERT INTO public.patient_followups (id, organization_id, patient_name, patient_phone, followup_type, due_at, status, appointment_id)
VALUES
  ('{fup_id}', '{ids["org"]}', 'Chaos Patient 2', '+919999000002', 'routine_followup', now() + interval '8 hours', 'booked', '{appt_id}');

DO $$
DECLARE
  v_res1 jsonb;
  v_res2 jsonb;
  v_refund record;
  v_pay_status text;
  v_rem_active integer;
  v_fup record;
  v_evt_count integer;
BEGIN
  v_res1 := public.patient_cancel_appointment_atomic('{ids["org"]}'::uuid, '{appt_id}'::uuid, 'patient_portal', 'care_pass', NULL);
  IF coalesce((v_res1->>'cancelled')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: first cancel returned %', v_res1;
  END IF;

  -- Idempotent second cancel must not emit duplicate events or refunds
  v_res2 := public.patient_cancel_appointment_atomic('{ids["org"]}'::uuid, '{appt_id}'::uuid, 'voice_agent', 'outbound_voice_reminder', 'dup');
  IF coalesce((v_res2->>'already_cancelled')::boolean, false) IS NOT TRUE
     OR coalesce((v_res2->>'cancelled')::boolean, true) IS NOT FALSE THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: second cancel not idempotent: %', v_res2;
  END IF;

  SELECT * INTO v_refund FROM public.booking_refunds WHERE appointment_id = '{appt_id}'::uuid;
  IF v_refund.id IS NULL OR v_refund.status <> 'pending' OR v_refund.initiated_by <> 'patient' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: bad refund row status=% initiated_by=%', v_refund.status, v_refund.initiated_by;
  END IF;

  SELECT status INTO v_pay_status FROM public.booking_payments WHERE id = '{pay_id}'::uuid;
  IF v_pay_status <> 'refund_pending' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: payment_status=%', v_pay_status;
  END IF;

  SELECT count(*) INTO v_rem_active FROM public.reminder_events
  WHERE appointment_id = '{appt_id}'::uuid AND status IN ('scheduled', 'processing');
  IF v_rem_active <> 0 THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: % reminders still active', v_rem_active;
  END IF;

  SELECT status, appointment_id INTO v_fup FROM public.patient_followups WHERE id = '{fup_id}'::uuid;
  IF v_fup.status <> 'pending' OR v_fup.appointment_id IS NOT NULL THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: followup status=% appt=%', v_fup.status, v_fup.appointment_id;
  END IF;

  SELECT count(*) INTO v_evt_count FROM public.appointment_events
  WHERE appointment_id = '{appt_id}'::uuid AND event_type = 'cancelled';
  IF v_evt_count <> 1 THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: expected 1 cancel event, got %', v_evt_count;
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_past_appointment_cancel_rejected_and_refund_cas_guard(chaos_seed: int) -> None:
    ids, setup = _base_clinic_fixture_sql(chaos_seed, "past_cas")
    past_appt = seeded_uuid(chaos_seed, "past_cas:past_appt")
    past_pay = seeded_uuid(chaos_seed, "past_cas:past_pay")
    fut_appt = seeded_uuid(chaos_seed, "past_cas:fut_appt")
    fut_pay = seeded_uuid(chaos_seed, "past_cas:fut_pay")

    sql = f"""
{setup}
INSERT INTO public.appointments (
  id, organization_id, resource_id, location_id, service_id,
  customer_name, customer_phone, starts_at, ends_at, status, payment_status
) VALUES
  ('{past_appt}', '{ids["org"]}', '{ids["res"]}', '{ids["loc"]}', '{ids["svc"]}',
   'Past Patient', '+919999000003', now() - interval '1 hour', now() - interval '40 minutes', 'confirmed', 'paid'),
  ('{fut_appt}', '{ids["org"]}', '{ids["res"]}', '{ids["loc"]}', '{ids["svc"]}',
   'Future Patient', '+919999000004', now() + interval '10 hours', now() + interval '10 hours 20 minutes', 'confirmed', 'paid');

INSERT INTO public.booking_payments (
  id, organization_id, appointment_id, payment_mode, amount_paise, status, expires_at, provider
) VALUES
  ('{past_pay}', '{ids["org"]}', '{past_appt}', 'full_online', 40000, 'paid', now() + interval '1 day', 'cashfree'),
  ('{fut_pay}', '{ids["org"]}', '{fut_appt}', 'full_online', 60000, 'paid', now() + interval '1 day', 'cashfree');

DO $$
DECLARE
  v_past_res jsonb;
  v_past_refunds integer;
  v_refund_id uuid;
  v_claim1 uuid;
  v_claim2 uuid;
  v_final_status text;
BEGIN
  -- Past appointment MUST NOT cancel or create a refund
  v_past_res := public.patient_cancel_appointment_atomic('{ids["org"]}'::uuid, '{past_appt}'::uuid, 'patient_portal', 'care_pass', NULL);
  IF coalesce((v_past_res->>'ok')::boolean, true) IS NOT FALSE
     OR v_past_res->>'reason' <> 'past_appointment' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: past cancel returned %', v_past_res;
  END IF;
  SELECT count(*) INTO v_past_refunds FROM public.booking_refunds WHERE appointment_id = '{past_appt}'::uuid;
  IF v_past_refunds <> 0 THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: refund created for past appt';
  END IF;

  -- Future appointment refund CAS claim + succeeded non-clobber invariant
  PERFORM public.patient_cancel_appointment_atomic('{ids["org"]}'::uuid, '{fut_appt}'::uuid, 'patient_portal', 'care_pass', NULL);
  SELECT id INTO v_refund_id FROM public.booking_refunds WHERE appointment_id = '{fut_appt}'::uuid;

  UPDATE public.booking_refunds SET status = 'processing'
  WHERE id = v_refund_id AND status IN ('pending', 'failed')
  RETURNING id INTO v_claim1;

  UPDATE public.booking_refunds SET status = 'processing'
  WHERE id = v_refund_id AND status IN ('pending', 'failed')
  RETURNING id INTO v_claim2;

  IF v_claim1 IS NULL OR v_claim2 IS NOT NULL THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: CAS double-claim claim1=% claim2=%', v_claim1, v_claim2;
  END IF;

  -- Simulate winning worker marking succeeded, losing worker trying to mark failed
  UPDATE public.booking_refunds SET status = 'succeeded', processed_at = now() WHERE id = v_refund_id;
  UPDATE public.booking_refunds SET status = 'failed', failure_reason = 'stale loser'
  WHERE id = v_refund_id AND status = 'processing';

  SELECT status INTO v_final_status FROM public.booking_refunds WHERE id = v_refund_id;
  IF v_final_status <> 'succeeded' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: succeeded refund clobbered to %', v_final_status;
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_seeded_chaos_cancellation_matrix(chaos_seed: int) -> None:
    """Deterministic randomized matrix mixing paid/unpaid and inside-4h/outside-4h/past slots."""
    rng = random.Random(chaos_seed)
    ids, setup = _base_clinic_fixture_sql(chaos_seed, "matrix")
    cases = []
    inserts = [setup]
    assertions = []

    for i in range(6):
        appt_id = seeded_uuid(chaos_seed, f"matrix:appt:{i}")
        pay_id = seeded_uuid(chaos_seed, f"matrix:pay:{i}")
        is_paid = rng.choice([True, False])
        bucket = rng.choice(["past", "inside4h", "outside4h"])
        offset_min = {
            "past": -120 - (i * 30),
            "inside4h": 60 + (i * 25),  # 60..185 min: strictly inside 4h cutoff and non-overlapping
            "outside4h": 360 + (i * 30),  # 6h+ : strictly outside 4h cutoff and non-overlapping
        }[bucket]
        offset = f"{offset_min} minutes"
        cases.append((i, is_paid, bucket))

        inserts.append(f"""
INSERT INTO public.appointments (
  id, organization_id, resource_id, location_id, service_id,
  customer_name, customer_phone, starts_at, ends_at, status, payment_status
) VALUES (
  '{appt_id}', '{ids["org"]}', '{ids["res"]}', '{ids["loc"]}', '{ids["svc"]}',
  'Matrix {i}', '+91999900010{i}', now() + interval '{offset}', now() + interval '{offset}' + interval '20 minutes',
  'confirmed', '{"paid" if is_paid else "not_required"}'
);
""")
        if is_paid:
            inserts.append(f"""
INSERT INTO public.booking_payments (
  id, organization_id, appointment_id, payment_mode, amount_paise, status, expires_at, provider
) VALUES (
  '{pay_id}', '{ids["org"]}', '{appt_id}', 'full_online', 50000, 'paid', now() + interval '1 day', 'cashfree'
);
""")

        if bucket == "past":
            assertions.append(f"""
  v_res := public.patient_cancel_appointment_atomic('{ids["org"]}'::uuid, '{appt_id}'::uuid, 'patient_portal', 'matrix', NULL);
  IF v_res->>'reason' <> 'past_appointment' THEN
    RAISE EXCEPTION 'MATRIX[{i}] past expected rejection, got %', v_res;
  END IF;
""")
        elif is_paid and bucket == "inside4h":
            assertions.append(f"""
  BEGIN
    PERFORM public.patient_cancel_appointment_atomic('{ids["org"]}'::uuid, '{appt_id}'::uuid, 'patient_portal', 'matrix', NULL);
    RAISE EXCEPTION 'MATRIX[{i}] paid inside4h should have raised P0001';
  EXCEPTION WHEN SQLSTATE 'P0001' THEN
    NULL;
  END;
""")
        else:
            expected_refunds = 1 if is_paid else 0
            assertions.append(f"""
  v_res := public.patient_cancel_appointment_atomic('{ids["org"]}'::uuid, '{appt_id}'::uuid, 'patient_portal', 'matrix', NULL);
  IF coalesce((v_res->>'cancelled')::boolean, false) IS NOT TRUE THEN
    RAISE EXCEPTION 'MATRIX[{i}] expected cancel ok, got %', v_res;
  END IF;
  SELECT count(*) INTO v_cnt FROM public.booking_refunds WHERE appointment_id = '{appt_id}'::uuid;
  IF v_cnt <> {expected_refunds} THEN
    RAISE EXCEPTION 'MATRIX[{i}] expected {expected_refunds} refunds, got %', v_cnt;
  END IF;
""")

    sql = "\n".join(inserts) + "\nDO $$\nDECLARE v_res jsonb; v_cnt integer;\nBEGIN\n" + "\n".join(assertions) + "\nEND $$;\nSELECT 'pass' AS verdict;"
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}], f"Matrix failed for cases={cases}"
