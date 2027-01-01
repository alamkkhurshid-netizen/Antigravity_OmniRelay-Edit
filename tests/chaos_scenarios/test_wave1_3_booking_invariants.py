"""Real-Postgres Chaos Invariant Suite for Wave 1–3 Booking, Cancel, Refund & Opt-Out Fixes.

Every assertion runs inside a rolled-back transaction (BEGIN ... ROLLBACK) against the real
linked Supabase Postgres database via run_transactional_sql (zero mocking, zero prod mutation).
"""

from __future__ import annotations

from conftest import run_transactional_sql, seeded_uuid


def test_care_pass_atomic_rpcs_are_service_role_only() -> None:
    rows = run_transactional_sql(
        """
        SELECT p.proname,
               has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_exec,
               has_function_privilege('authenticated', p.oid, 'EXECUTE') AS auth_exec,
               has_function_privilege('service_role', p.oid, 'EXECUTE') AS srv_exec
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname = 'public'
          AND p.proname IN (
            'patient_cancel_appointment_atomic',
            'patient_reschedule_appointment_atomic',
            'patient_request_holiday_refund_atomic',
            'process_booking_refund_webhook_v2'
          )
        ORDER BY p.proname;
        """
    )
    assert len(rows) == 4, f"Expected 4 hardened RPCs, got {rows}"
    for r in rows:
        assert r["anon_exec"] is False, f"{r['proname']} must not be executable by anon"
        assert r["auth_exec"] is False, f"{r['proname']} must not be executable by authenticated"
        assert r["srv_exec"] is True, f"{r['proname']} must be executable by service_role"


def test_reschedule_blocks_holiday_and_closes_refund_bypass(chaos_seed: int) -> None:
    org_id = seeded_uuid(chaos_seed, "w4-org")
    loc_id = seeded_uuid(chaos_seed, "w4-loc")
    res_id = seeded_uuid(chaos_seed, "w4-res")
    svc_id = seeded_uuid(chaos_seed, "w4-svc")
    appt_id = seeded_uuid(chaos_seed, "w4-appt")
    exc_id = seeded_uuid(chaos_seed, "w4-exc")

    rows = run_transactional_sql(
        f"""
        INSERT INTO public.organizations (id, name)
        VALUES ('{org_id}', 'Wave4 Chaos Clinic')
        ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.business_locations (id, organization_id, name, timezone, active)
        VALUES ('{loc_id}', '{org_id}', 'Main Branch', 'Asia/Kolkata', true);

        INSERT INTO public.booking_resources (id, organization_id, name, timezone, active)
        VALUES ('{res_id}', '{org_id}', 'Dr. Chaos Tester', 'Asia/Kolkata', true);

        INSERT INTO public.organization_services (id, organization_id, name, service_type, duration_minutes, buffer_minutes, active, booking_enabled)
        VALUES ('{svc_id}', '{org_id}', 'OPD Consult', 'consultation', 20, 10, true, true);

        INSERT INTO public.availability_rules (organization_id, resource_id, location_id, weekday, start_time, end_time, slot_interval_minutes, active)
        SELECT '{org_id}', '{res_id}', '{loc_id}', d, '08:00', '20:00', 30, true
        FROM generate_series(0, 6) AS d;

        INSERT INTO public.appointments (
          id, organization_id, resource_id, location_id, service_id,
          customer_name, customer_phone, starts_at, ends_at,
          status, reschedule_status, source
        ) VALUES (
          '{appt_id}', '{org_id}', '{res_id}', '{loc_id}', '{svc_id}',
          'Chaos Patient', '+919900001122',
          date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' + interval '2 days 10 hours',
          date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' + interval '2 days 10 hours 30 minutes',
          'pending', 'awaiting_patient_choice', 'whatsapp'
        );

        -- Active holiday block covering +3 days 11:00 IST
        INSERT INTO public.schedule_exceptions (
          id, organization_id, resource_id, location_id, starts_at, ends_at, exception_type, reason, status
        ) VALUES (
          '{exc_id}', '{org_id}', '{res_id}', '{loc_id}',
          date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' + interval '3 days 10 hours',
          date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' + interval '3 days 14 hours',
          'holiday', 'Chaos holiday test', 'active'
        );

        DROP TABLE IF EXISTS _w4_resched_out;
        CREATE TEMP TABLE _w4_resched_out (step text, res jsonb);

        INSERT INTO _w4_resched_out
        SELECT 'holiday', public.patient_reschedule_appointment_atomic(
          '{org_id}', '{appt_id}',
          date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' + interval '3 days 11 hours',
          'patient_portal', 'chaos_test'
        );

        INSERT INTO _w4_resched_out
        SELECT 'valid', public.patient_reschedule_appointment_atomic(
          '{org_id}', '{appt_id}',
          date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata' + interval '4 days 11 hours',
          'patient_portal', 'chaos_test'
        );

        INSERT INTO _w4_resched_out
        SELECT 'refund', public.patient_request_holiday_refund_atomic(
          '{org_id}', '{appt_id}', 'patient_portal', 'chaos_test'
        );

        SELECT
          (SELECT res FROM _w4_resched_out WHERE step = 'holiday') AS holiday_res,
          (SELECT res FROM _w4_resched_out WHERE step = 'valid') AS valid_res,
          (SELECT res FROM _w4_resched_out WHERE step = 'refund') AS refund_res,
          a.status AS final_status,
          a.reschedule_status AS final_resched_status
        FROM public.appointments a
        WHERE a.id = '{appt_id}';
        """
    )
    assert len(rows) == 1
    row = rows[0]
    assert row["holiday_res"]["ok"] is False and row["holiday_res"]["reason"] == "doctor_unavailable", row
    assert row["valid_res"]["ok"] is True and row["valid_res"]["status"] == "pending", row
    assert row["final_status"] == "pending", "Pending visit must stay pending on reschedule"
    assert row["final_resched_status"] == "rescheduled", "awaiting_patient_choice must reset to rescheduled"
    assert row["refund_res"]["ok"] is False and row["refund_res"]["reason"] == "not_holiday_affected", row


def test_refund_webhook_v2_blocks_org_mismatch_and_succeeded_downgrade(chaos_seed: int) -> None:
    org_a = seeded_uuid(chaos_seed, "w4-ref-org-a")
    org_b = seeded_uuid(chaos_seed, "w4-ref-org-b")
    loc_id = seeded_uuid(chaos_seed, "w4-ref-loc")
    res_id = seeded_uuid(chaos_seed, "w4-ref-res")
    svc_id = seeded_uuid(chaos_seed, "w4-ref-svc")
    appt_id = seeded_uuid(chaos_seed, "w4-ref-appt")
    pay_id = seeded_uuid(chaos_seed, "w4-ref-pay")
    ref_id = seeded_uuid(chaos_seed, "w4-ref-row")
    order_id = f"ORD_W4_{chaos_seed}"

    rows = run_transactional_sql(
        f"""
        INSERT INTO public.organizations (id, name) VALUES
          ('{org_a}', 'Org A'),
          ('{org_b}', 'Org B');

        INSERT INTO public.business_locations (id, organization_id, name, timezone, active)
        VALUES ('{loc_id}', '{org_a}', 'Branch A', 'Asia/Kolkata', true);

        INSERT INTO public.booking_resources (id, organization_id, name, timezone, active)
        VALUES ('{res_id}', '{org_a}', 'Dr. Refund', 'Asia/Kolkata', true);

        INSERT INTO public.organization_services (id, organization_id, name, service_type, duration_minutes, buffer_minutes, active, booking_enabled)
        VALUES ('{svc_id}', '{org_a}', 'Consult', 'consultation', 20, 10, true, true);

        INSERT INTO public.appointments (
          id, organization_id, resource_id, location_id, service_id,
          customer_name, customer_phone, starts_at, ends_at,
          status, payment_status, source
        ) VALUES (
          '{appt_id}', '{org_a}', '{res_id}', '{loc_id}', '{svc_id}',
          'Refund Tester', '+919900002233',
          now() + interval '2 days', now() + interval '2 days 30 minutes',
          'cancelled', 'paid', 'whatsapp'
        );

        INSERT INTO public.booking_payments (
          id, organization_id, appointment_id, provider, provider_order_id, payment_mode, amount_paise, currency, status, expires_at
        ) VALUES (
          '{pay_id}', '{org_a}', '{appt_id}', 'cashfree', '{order_id}', 'full_online', 50000, 'INR', 'refund_pending', now() + interval '15 minutes'
        );

        INSERT INTO public.booking_refunds (
          id, organization_id, appointment_id, booking_payment_id, provider, provider_refund_id, amount_paise, status, initiated_by
        ) VALUES (
          '{ref_id}', '{org_a}', '{appt_id}', '{pay_id}', 'cashfree', 'CF_REF_1', 50000, 'processing', 'patient'
        );

        DROP TABLE IF EXISTS _w4_ref_out;
        CREATE TEMP TABLE _w4_ref_out (step text, res jsonb);

        INSERT INTO _w4_ref_out
        SELECT 'wrong_org', public.process_booking_refund_webhook_v2('CF_REF_1', '{order_id}', 'SUCCESS', NULL, '{org_b}');

        INSERT INTO _w4_ref_out
        SELECT 'success', public.process_booking_refund_webhook_v2('CF_REF_1', '{order_id}', 'PROCESSED', NULL, '{org_a}');

        INSERT INTO _w4_ref_out
        SELECT 'late_fail', public.process_booking_refund_webhook_v2('CF_REF_1', '{order_id}', 'FAILED', 'Delayed timeout', '{org_a}');

        SELECT
          (SELECT res FROM _w4_ref_out WHERE step = 'wrong_org') AS wrong_org_res,
          (SELECT res FROM _w4_ref_out WHERE step = 'success') AS success_res,
          (SELECT res FROM _w4_ref_out WHERE step = 'late_fail') AS late_fail_res,
          r.status AS final_refund_status
        FROM public.booking_refunds r
        WHERE r.id = '{ref_id}';
        """
    )
    assert len(rows) == 1
    row = rows[0]
    assert row["wrong_org_res"].get("org_mismatch") is True, row
    assert row["success_res"].get("found") is True, row
    assert row["late_fail_res"].get("already_succeeded") is True, row
    assert row["final_refund_status"] == "succeeded", f"Delayed FAILED must never downgrade succeeded: {row}"


def test_handoff_v2_and_opt_out_parity_live() -> None:
    rows = run_transactional_sql(
        """
        SELECT
          exists(
            SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
            WHERE n.nspname='public' AND p.proname='complete_whatsapp_booking_handoff_v2'
          ) AS has_handoff_v2,
          exists(
            SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
            WHERE n.nspname='private' AND p.proname='capture_whatsapp_opt_out'
              AND pg_get_functiondef(p.oid) LIKE '%normalize_phone_identity(new.contact_address)%'
              AND pg_get_functiondef(p.oid) LIKE '%button_reply%'
          ) AS has_opt_out_parity,
          exists(
            SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
            WHERE n.nspname='public' AND p.proname='create_public_appointment'
              AND pg_get_functiondef(p.oid) LIKE '%schedule_exceptions%'
              AND pg_get_functiondef(p.oid) LIKE '%v_day_confirmed%'
          ) AS has_public_appt_cap_exc,
          exists(
            SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
            WHERE n.nspname='public' AND p.proname='book_express_slot'
              AND pg_get_functiondef(p.oid) LIKE '%v_cand_day_cnt%'
          ) AS has_express_fallforward_cap;
        """
    )
    assert len(rows) == 1
    assert all(rows[0].values()), f"Live parity check failed: {rows[0]}"
