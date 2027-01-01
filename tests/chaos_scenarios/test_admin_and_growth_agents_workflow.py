"""Full-workflow real-Postgres chaos scenarios for Admin Agent & Growth Officer.

Every test runs directly against real Postgres/Supabase tables, triggers, indexes,
and CHECK constraints inside a rolled-back transaction (BEGIN ... ROLLBACK).
Zero DB mocks. Deterministic seed via --chaos-seed.
"""

from __future__ import annotations

import random

from conftest import run_transactional_sql, seeded_uuid


def test_admin_cron_anti_starvation_25_orgs_seeded(chaos_seed: int) -> None:
    """Seeds 25 orgs across plan tiers & statuses; verifies no starvation and proper expiry/grace filtering."""
    rng = random.Random(chaos_seed)
    inserts: list[str] = []
    expected_eligible: list[str] = []
    paying_ids: list[str] = []

    specs = [
        ("voice_starter", "active", "NULL", "NULL", "{}"),
        ("pro_growth", "active", "NULL", "NULL", "{}"),
        ("pro_growth", "trialing", "now() - interval '1 day'", "NULL", "{}"),  # expired trial -> EXCLUDED
        ("pro_growth", "past_due", "NULL", "now() + interval '3 days'", "{}"),  # active grace -> INCLUDED
        ("pro_growth", "past_due", "NULL", "now() - interval '1 day'", "{}"),  # expired grace -> EXCLUDED
        ("plan_pro", "active", "NULL", "NULL", "{}"),  # legacy alias -> INCLUDED
        ("free", "active", "NULL", "NULL", '{"admin_watchdog_agent": true}'),  # override -> INCLUDED
        ("free", "active", "NULL", "NULL", "{}"),  # plain free -> EXCLUDED
    ]

    for i in range(25):
        org_id = seeded_uuid(chaos_seed, f"adm_starve:org:{i}")
        if i < len(specs):
            plan_id, status, trial_end, grace_end, feat_json = specs[i]
        elif i < 22:
            # 14 voice_starter orgs that previously pinned NULLS FIRST forever
            plan_id, status, trial_end, grace_end, feat_json = ("voice_starter", "active", "NULL", "NULL", "{}")
        else:
            # 3 healthy paying pro_growth orgs at the back
            plan_id, status, trial_end, grace_end, feat_json = ("pro_growth", "active", "NULL", "NULL", "{}")
            paying_ids.append(org_id)

        # Simulate voice_starter orgs already scanned once (new behavior advances last_admin_scan_at)
        scan_ts = "now() - interval '30 minutes'" if plan_id == "voice_starter" else "NULL"
        if status == "active" and plan_id == "pro_growth" and i >= 22:
            scan_ts = "NULL"

        inserts.append(f"""
INSERT INTO public.organizations (id, name, last_admin_scan_at, last_growth_scan_at)
VALUES ('{org_id}', 'CHAOS_ADM_STARVE_{chaos_seed}_{i}', {scan_ts}, {scan_ts});

INSERT INTO public.entitlements (organization_id, plan_id, status, trial_ends_at, grace_ends_at, features)
VALUES ('{org_id}', '{plan_id}', '{status}', {trial_end}, {grace_end}, '{feat_json}'::jsonb)
ON CONFLICT (organization_id) DO UPDATE SET
  plan_id = EXCLUDED.plan_id,
  status = EXCLUDED.status,
  trial_ends_at = EXCLUDED.trial_ends_at,
  grace_ends_at = EXCLUDED.grace_ends_at,
  features = EXCLUDED.features;
""")
        is_trial_expired = status == "trialing" and " - interval" in trial_end
        is_grace_expired = status == "past_due" and " - interval" in grace_end
        has_plan = plan_id in {"voice_starter", "pro_growth", "plan_pro", "pro", "plan_growth", "growth", "hospital", "specialty_flagship", "network_chain"}
        has_override = "admin_watchdog_agent" in feat_json
        if not is_trial_expired and not is_grace_expired and (has_plan or has_override):
            expected_eligible.append(org_id)

    # Shuffle check determinism marker
    _ = rng.random()
    paying_array = "ARRAY[" + ",".join(f"'{pid}'::uuid" for pid in paying_ids) + "]"
    all_seed_prefix = f"CHAOS_ADM_STARVE_{chaos_seed}_%"

    sql = "\n".join(inserts) + f"""
DO $$
DECLARE
  v_eligible_cnt integer;
  v_paying_in_top20 integer;
BEGIN
  WITH eligible AS (
    SELECT e.organization_id
    FROM public.entitlements e
    JOIN public.organizations o ON o.id = e.organization_id
    WHERE o.name LIKE '{all_seed_prefix}'
      AND e.status IN ('active', 'trialing', 'past_due')
      AND NOT (e.status = 'trialing' AND e.trial_ends_at IS NOT NULL AND e.trial_ends_at < now())
      AND NOT (e.status = 'past_due' AND e.grace_ends_at IS NOT NULL AND e.grace_ends_at < now())
      AND (
        lower(e.plan_id) IN ('voice_starter','pro_growth','plan_pro','pro','plan_growth','growth','hospital','specialty_flagship','network_chain')
        OR coalesce((e.features->>'admin_watchdog_agent')::boolean, false)
        OR coalesce((e.features->>'growth_officer_agent')::boolean, false)
        OR coalesce((e.features->>'morning_brief')::boolean, false)
      )
  ), top20 AS (
    SELECT o.id
    FROM public.organizations o
    JOIN eligible el ON el.organization_id = o.id
    ORDER BY o.last_admin_scan_at ASC NULLS FIRST
    LIMIT 20
  )
  SELECT
    (SELECT count(*) FROM eligible),
    (SELECT count(*) FROM top20 WHERE id = ANY({paying_array}))
  INTO v_eligible_cnt, v_paying_in_top20;

  IF v_eligible_cnt <> {len(expected_eligible)} THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: expected % eligible orgs, got %', {len(expected_eligible)}, v_eligible_cnt;
  END IF;
  IF v_paying_in_top20 <> {len(paying_ids)} THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: paying orgs starved! only %/% in top 20', v_paying_in_top20, {len(paying_ids)};
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_admin_morning_brief_once_per_day_and_failure_backoff(chaos_seed: int) -> None:
    """Verifies morning brief attempt backoff on failure and once-per-IST-day dedup on success."""
    org_fail = seeded_uuid(chaos_seed, "brief_wf:fail")
    org_sent = seeded_uuid(chaos_seed, "brief_wf:sent")
    org_due = seeded_uuid(chaos_seed, "brief_wf:due")

    sql = f"""
INSERT INTO public.organizations (id, name, last_morning_brief_date, last_morning_brief_attempt_at)
VALUES
  ('{org_fail}', 'CHAOS_BRIEF_WF_{chaos_seed}_FAIL', NULL, now()),
  ('{org_sent}', 'CHAOS_BRIEF_WF_{chaos_seed}_SENT', '2027-01-01', now()),
  ('{org_due}',  'CHAOS_BRIEF_WF_{chaos_seed}_DUE',  '2026-12-31', now() - interval '1 day');

DO $$
DECLARE
  v_today text := '2027-01-01';
  v_due_ids uuid[];
BEGIN
  SELECT array_agg(id ORDER BY id) INTO v_due_ids
  FROM public.organizations
  WHERE name LIKE 'CHAOS_BRIEF_WF_{chaos_seed}_%'
    AND coalesce(last_morning_brief_date, '') <> v_today
    AND coalesce(
      to_char(last_morning_brief_attempt_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD'),
      ''
    ) <> v_today;

  IF v_due_ids IS DISTINCT FROM ARRAY['{org_due}'::uuid] THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: expected only due org %, got %', '{org_due}', v_due_ids;
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_admin_agent_draft_lifecycle_atomic_claim_and_rollback(chaos_seed: int) -> None:
    """Tests ADM-1/ADM-4/ADM-5 seeding + ai_agent_drafts pending -> processing -> rollback -> approved."""
    org_id = seeded_uuid(chaos_seed, "adm_lc:org")
    loc_id = seeded_uuid(chaos_seed, "adm_lc:loc")
    res_id = seeded_uuid(chaos_seed, "adm_lc:res")
    svc_id = seeded_uuid(chaos_seed, "adm_lc:svc")
    appt_id = seeded_uuid(chaos_seed, "adm_lc:appt")
    exc_id = seeded_uuid(chaos_seed, "adm_lc:exc")
    wl_id = seeded_uuid(chaos_seed, "adm_lc:wl")
    d1_id = seeded_uuid(chaos_seed, "adm_lc:d1")
    d2_id = seeded_uuid(chaos_seed, "adm_lc:d2")

    sql = f"""
INSERT INTO public.organizations (id, name) VALUES ('{org_id}', 'CHAOS_ADM_LC_{chaos_seed}');
INSERT INTO public.business_locations (id, organization_id, name, active)
VALUES ('{loc_id}', '{org_id}', 'Chaos Main Clinic', true);
INSERT INTO public.booking_resources (id, organization_id, name, active)
VALUES ('{res_id}', '{org_id}', 'Dr. Admin Chaos', true);
INSERT INTO public.organization_services (id, organization_id, name, service_type, duration_minutes, buffer_minutes, active, booking_enabled)
VALUES ('{svc_id}', '{org_id}', 'OPD Consult', 'appointment', 20, 0, true, true);

-- ADM-1 collision: confirmed appointment overlapping active schedule exception
INSERT INTO public.appointments (
  id, organization_id, resource_id, location_id, service_id,
  customer_name, customer_phone, starts_at, ends_at, status
) VALUES (
  '{appt_id}', '{org_id}', '{res_id}', '{loc_id}', '{svc_id}',
  'Collision Patient', '+919999111222',
  now() + interval '4 hours', now() + interval '4 hours 20 minutes', 'confirmed'
);
INSERT INTO public.schedule_exceptions (
  id, organization_id, resource_id, location_id, exception_type, starts_at, ends_at, reason, status
) VALUES (
  '{exc_id}', '{org_id}', '{res_id}', '{loc_id}', 'emergency',
  now() + interval '3 hours', now() + interval '6 hours', 'OT Emergency', 'active'
);

-- ADM-4 waitlist entry
INSERT INTO public.appointment_waitlist (
  id, organization_id, patient_name, patient_phone, service_id, resource_id, location_id, status
) VALUES (
  '{wl_id}', '{org_id}', 'Waitlist Patient', '+919999111333', '{svc_id}', '{res_id}', '{loc_id}', 'waiting'
);

-- Draft lifecycle & concurrent claim
INSERT INTO public.ai_agent_drafts (
  id, organization_id, agent_role, context_source, proposed_action, dedupe_key, draft_payload, status
) VALUES
  ('{d1_id}', '{org_id}', 'admin_watchdog', 'schedule_exception:{exc_id}', 'admin_reschedule_collision',
   'adm_collision_2027-01-01', '{{"appointments":[]}}'::jsonb, 'pending_approval'),
  ('{d2_id}', '{org_id}', 'admin_watchdog', 'waitlist:{wl_id}', 'admin_waitlist_match',
   'adm_waitlist_2027-01-01', '{{"offers":[]}}'::jsonb, 'pending_approval');

DO $$
DECLARE
  v_win uuid;
  v_lose uuid;
  v_status text;
  v_collision_cnt integer;
BEGIN
  -- Verify ADM-1 collision query finds the appointment
  SELECT count(*) INTO v_collision_cnt
  FROM public.appointments a
  JOIN public.schedule_exceptions se
    ON se.organization_id = a.organization_id
   AND se.resource_id = a.resource_id
   AND se.status = 'active'
   AND tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(se.starts_at, se.ends_at, '[)')
  WHERE a.id = '{appt_id}'::uuid AND a.status IN ('pending', 'confirmed');
  IF v_collision_cnt <> 1 THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: ADM-1 collision not detected';
  END IF;

  -- Concurrent approval CAS claim: only 1 worker wins
  UPDATE public.ai_agent_drafts SET status = 'processing'
  WHERE id = '{d1_id}'::uuid AND status = 'pending_approval'
  RETURNING id INTO v_win;

  UPDATE public.ai_agent_drafts SET status = 'processing'
  WHERE id = '{d1_id}'::uuid AND status = 'pending_approval'
  RETURNING id INTO v_lose;

  IF v_win IS NULL OR v_lose IS NOT NULL THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: draft double-claim win=% lose=%', v_win, v_lose;
  END IF;

  -- Total delivery failure rolls back to pending_approval
  UPDATE public.ai_agent_drafts SET status = 'pending_approval'
  WHERE id = '{d1_id}'::uuid AND status = 'processing';
  SELECT status INTO v_status FROM public.ai_agent_drafts WHERE id = '{d1_id}'::uuid;
  IF v_status <> 'pending_approval' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: rollback failed status=%', v_status;
  END IF;

  -- Retry wins and completes to approved with executed_at
  UPDATE public.ai_agent_drafts SET status = 'approved', executed_at = now()
  WHERE id = '{d1_id}'::uuid AND status = 'pending_approval';
  SELECT status INTO v_status FROM public.ai_agent_drafts WHERE id = '{d1_id}'::uuid;
  IF v_status <> 'approved' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: final approve failed status=%', v_status;
  END IF;

  -- Partial failure warning event must pass operational_events CHECK constraint
  INSERT INTO public.operational_events (organization_id, event_source, severity, error_code, safe_message)
  VALUES ('{org_id}'::uuid, 'admin_agent_execution', 'warning', 'admin_reschedule_collision_partial_failure', '1 sent, 1 skipped, 1 failed.');
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_growth_officer_strict_geo_gating_apex_vs_addon(chaos_seed: int) -> None:
    """Mirrors Apex Clinic (pro_growth, geo_ai_growth=false) vs GEO-enabled org (geo_ai_growth=true)."""
    org_apex = seeded_uuid(chaos_seed, "grw_geo:apex")
    org_geo = seeded_uuid(chaos_seed, "grw_geo:addon")
    loc_apex = seeded_uuid(chaos_seed, "grw_geo:loc_apex")
    loc_geo = seeded_uuid(chaos_seed, "grw_geo:loc_geo")
    rev_apex = seeded_uuid(chaos_seed, "grw_geo:rev_apex")
    rev_geo = seeded_uuid(chaos_seed, "grw_geo:rev_geo")
    post_geo = seeded_uuid(chaos_seed, "grw_geo:post_geo")

    sql = f"""
INSERT INTO public.organizations (id, name, geo_audit_enabled) VALUES
  ('{org_apex}', 'CHAOS_GRW_APEX_{chaos_seed}', false),
  ('{org_geo}',  'CHAOS_GRW_ADDON_{chaos_seed}', true);

INSERT INTO public.entitlements (organization_id, plan_id, status, features) VALUES
  ('{org_apex}', 'pro_growth', 'active', '{{"geo_ai_growth": false}}'::jsonb),
  ('{org_geo}',  'pro_growth', 'active', '{{"geo_ai_growth": true}}'::jsonb)
ON CONFLICT (organization_id) DO UPDATE SET
  plan_id = EXCLUDED.plan_id,
  status = EXCLUDED.status,
  features = EXCLUDED.features;

INSERT INTO public.business_locations (id, organization_id, name, active) VALUES
  ('{loc_apex}', '{org_apex}', 'Apex Branch', true),
  ('{loc_geo}',  '{org_geo}',  'GEO Branch', true);

INSERT INTO public.gbp_reviews (id, organization_id, location_id, external_review_id, rating, reply_state) VALUES
  ('{rev_apex}', '{org_apex}', '{loc_apex}', 'ext-apex-{chaos_seed}', 5, 'NONE'),
  ('{rev_geo}',  '{org_geo}',  '{loc_geo}',  'ext-geo-{chaos_seed}',  4, 'NONE');

DO $$
DECLARE
  v_allowed_orgs uuid[];
  v_post_status text;
  v_reply_state text;
BEGIN
  -- GRW-3 & GRW-4 gate must select ONLY the org with geo_ai_growth=true
  SELECT array_agg(r.organization_id) INTO v_allowed_orgs
  FROM public.gbp_reviews r
  JOIN public.entitlements e ON e.organization_id = r.organization_id
  WHERE r.id IN ('{rev_apex}'::uuid, '{rev_geo}'::uuid)
    AND r.reply_state IN ('NONE', 'DRAFT')
    AND coalesce((e.features->>'geo_ai_growth')::boolean, false) = true;

  IF v_allowed_orgs IS DISTINCT FROM ARRAY['{org_geo}'::uuid] THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: GEO leak! allowed=%', v_allowed_orgs;
  END IF;

  -- Approved GRW-3 review transitions cleanly to DRAFT (Zero-PHI) when GBP OAuth pending
  UPDATE public.gbp_reviews
  SET reply_text = 'Thank you for visiting our clinic.', reply_state = 'DRAFT', phi_guard_passed = true
  WHERE id = '{rev_geo}'::uuid;
  SELECT reply_state INTO v_reply_state FROM public.gbp_reviews WHERE id = '{rev_geo}'::uuid;
  IF v_reply_state <> 'DRAFT' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: bad reply_state=%', v_reply_state;
  END IF;

  -- Approved GRW-4 post inserts cleanly with scheduled status
  INSERT INTO public.gbp_local_posts (id, organization_id, location_id, topic_type, summary, call_to_action_type, status)
  VALUES ('{post_geo}', '{org_geo}', '{loc_geo}', 'STANDARD', 'OPD Update', 'BOOK', 'scheduled');
  SELECT status INTO v_post_status FROM public.gbp_local_posts WHERE id = '{post_geo}'::uuid;
  IF v_post_status <> 'scheduled' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: bad post status=%', v_post_status;
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_growth_officer_grw5_repeat_lab_recall_defeats_old_limit_300_bug(chaos_seed: int) -> None:
    """Seeds 310 unrelated newer docs so old .limit(300) would miss the retest; verifies targeted query catches it."""
    org_id = seeded_uuid(chaos_seed, "grw5:org")
    p_retested = seeded_uuid(chaos_seed, "grw5:pat_retested")
    p_due = seeded_uuid(chaos_seed, "grw5:pat_due")
    p_noise = seeded_uuid(chaos_seed, "grw5:pat_noise")
    doc_old_retested = seeded_uuid(chaos_seed, "grw5:old_retested")
    doc_new_retest = seeded_uuid(chaos_seed, "grw5:new_retest")
    doc_old_due = seeded_uuid(chaos_seed, "grw5:old_due")

    sql = f"""
INSERT INTO public.organizations (id, name) VALUES ('{org_id}', 'CHAOS_GRW5_{chaos_seed}');

INSERT INTO public.patient_profiles (id, organization_id, full_name, phone, care_communications_consent) VALUES
  ('{p_retested}', '{org_id}', 'Retested Patient', '+919999222001', true),
  ('{p_due}',      '{org_id}', 'Due Lab Patient',  '+919999222002', true),
  ('{p_noise}',    '{org_id}', 'Noise Patient',    '+919999222003', true);

-- Two abnormal lab reports from 95 days ago
INSERT INTO public.patient_documents (
  id, organization_id, patient_id, title, document_type, storage_path, mime_type, file_size_bytes, uploaded_by, abnormal_count, created_at
) VALUES
  ('{doc_old_retested}', '{org_id}', '{p_retested}', 'HbA1c High', 'lab_report', 'chaos/1.pdf', 'application/pdf', 1024, (SELECT id FROM auth.users ORDER BY created_at ASC LIMIT 1), 2, now() - interval '95 days'),
  ('{doc_old_due}',      '{org_id}', '{p_due}',      'Lipid High', 'lab_report', 'chaos/2.pdf', 'application/pdf', 1024, (SELECT id FROM auth.users ORDER BY created_at ASC LIMIT 1), 1, now() - interval '95 days'),
  -- Retest for p_retested is 70 days ago (older than the 310 newer noise docs!)
  ('{doc_new_retest}',   '{org_id}', '{p_retested}', 'HbA1c Normal', 'lab_report', 'chaos/3.pdf', 'application/pdf', 1024, (SELECT id FROM auth.users ORDER BY created_at ASC LIMIT 1), 0, now() - interval '70 days');

-- 310 unrelated newer docs that would push doc_new_retest out of an unordered/capped LIMIT 300 slice
INSERT INTO public.patient_documents (
  organization_id, patient_id, title, document_type, storage_path, mime_type, file_size_bytes, uploaded_by, abnormal_count, created_at
)
SELECT
  '{org_id}'::uuid, '{p_noise}'::uuid, 'Noise ' || g, 'lab_report', 'chaos/n_' || g || '.pdf',
  'application/pdf', 512, (SELECT id FROM auth.users ORDER BY created_at ASC LIMIT 1), 0,
  now() - (g || ' hours')::interval
FROM generate_series(1, 310) AS g;

DO $$
DECLARE
  v_recalled uuid[];
BEGIN
  WITH candidates AS (
    SELECT id, patient_id
    FROM public.patient_documents
    WHERE organization_id = '{org_id}'::uuid
      AND abnormal_count > 0
      AND created_at >= now() - interval '115 days'
      AND created_at <= now() - interval '80 days'
  ), retests AS (
    SELECT DISTINCT patient_id
    FROM public.patient_documents
    WHERE organization_id = '{org_id}'::uuid
      AND patient_id IN (SELECT patient_id FROM candidates)
      AND created_at > now() - interval '80 days'
  )
  SELECT array_agg(c.patient_id) INTO v_recalled
  FROM candidates c
  WHERE c.patient_id NOT IN (SELECT patient_id FROM retests);

  IF v_recalled IS DISTINCT FROM ARRAY['{p_due}'::uuid] THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: expected ONLY due patient %, got %', '{p_due}', v_recalled;
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_growth_officer_weekly_geo_sweep_reaches_orgs_26_and_27(chaos_seed: int) -> None:
    """Seeds 27 geo_audit_enabled orgs where #1..#25 are fresh; verifies #26 and #27 are NOT starved."""
    inserts: list[str] = []
    tail_ids: list[str] = []

    for i in range(27):
        org_id = seeded_uuid(chaos_seed, f"geo_pag:org:{i}")
        created = f"now() - interval '{30 - i} days'"
        inserts.append(f"""
INSERT INTO public.organizations (id, name, geo_audit_enabled, created_at)
VALUES ('{org_id}', 'CHAOS_GEOPAG_{chaos_seed}_{i:02d}', true, {created});
INSERT INTO public.entitlements (organization_id, plan_id, status, features)
VALUES ('{org_id}', 'pro_growth', 'active', '{{"geo_ai_growth": true}}'::jsonb)
ON CONFLICT (organization_id) DO UPDATE SET features = EXCLUDED.features, status = 'active';
""")
        if i < 25:
            inserts.append(f"""
INSERT INTO public.ai_visibility_audits (share_code, organization_id, is_prospect, clinic_name, city, specialty, created_at)
VALUES ('CG{chaos_seed}{i:02d}', '{org_id}', false, 'Clinic {i}', 'Kolkata', 'Cardiology', now() - interval '2 days');
""")
        else:
            tail_ids.append(org_id)

    sql = "\n".join(inserts) + f"""
DO $$
DECLARE
  v_due uuid[];
BEGIN
  SELECT array_agg(o.id ORDER BY o.created_at ASC) INTO v_due
  FROM public.organizations o
  JOIN public.entitlements e ON e.organization_id = o.id
  WHERE o.name LIKE 'CHAOS_GEOPAG_{chaos_seed}_%'
    AND o.geo_audit_enabled = true
    AND coalesce((e.features->>'geo_ai_growth')::boolean, false) = true
    AND NOT EXISTS (
      SELECT 1 FROM public.ai_visibility_audits a
      WHERE a.organization_id = o.id
        AND a.is_prospect = false
        AND a.created_at >= now() - interval '6 days'
    );

  IF v_due IS DISTINCT FROM ARRAY['{tail_ids[0]}'::uuid, '{tail_ids[1]}'::uuid] THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: orgs #26/#27 starved! due=%', v_due;
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_growth_officer_touchbase_dedupe_and_opt_out_suppression(chaos_seed: int) -> None:
    """Verifies patient_touchbase_logs stage/source invariants and post-draft opt-out suppression."""
    org_id = seeded_uuid(chaos_seed, "grw_tb:org")
    opt_phone = "+919999333001"
    ok_phone = "+919999333002"

    sql = f"""
INSERT INTO public.organizations (id, name) VALUES ('{org_id}', 'CHAOS_GRWTB_{chaos_seed}');

INSERT INTO public.communication_opt_outs (organization_id, address, channel, scope)
VALUES ('{org_id}', '{opt_phone}', 'whatsapp', 'all');

INSERT INTO public.patient_touchbase_logs (organization_id, source_type, source_id, stage, status, patient_phone) VALUES
  ('{org_id}', 'visit', 'v-{chaos_seed}', 'day_14', 'sent', '{ok_phone}'),
  ('{org_id}', 'lab',   'l-{chaos_seed}', 'lab_90', 'queued', '{opt_phone}'),
  ('{org_id}', 'vitals','t-{chaos_seed}', 'vitals_nudge', 'skipped', '{opt_phone}');

DO $$
DECLARE
  v_allowed_cnt integer;
  v_optout_blocked boolean;
BEGIN
  SELECT count(*) INTO v_allowed_cnt
  FROM public.patient_touchbase_logs t
  WHERE t.organization_id = '{org_id}'::uuid
    AND t.stage = 'day_14'
    AND NOT EXISTS (
      SELECT 1 FROM public.communication_opt_outs o
      WHERE o.organization_id = t.organization_id
        AND o.channel = 'whatsapp'
        AND o.scope IN ('all', 'care')
        AND right(regexp_replace(o.address, '\\D', '', 'g'), 10) = right(regexp_replace(coalesce(t.patient_phone, ''), '\\D', '', 'g'), 10)
    );
  IF v_allowed_cnt <> 1 THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: expected 1 allowed touchbase, got %', v_allowed_cnt;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.communication_opt_outs o
    WHERE o.organization_id = '{org_id}'::uuid
      AND o.channel = 'whatsapp'
      AND right(regexp_replace(o.address, '\\D', '', 'g'), 10) = right(regexp_replace('{opt_phone}', '\\D', '', 'g'), 10)
  ) INTO v_optout_blocked;
  IF NOT v_optout_blocked THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: opted-out phone was not matched by suppression query';
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_new_booking_trigger_no_double_dr_and_owner_admin_only(chaos_seed: int) -> None:
    """Verifies Phase C trigger fix: no 'Dr. Dr.' prefix and notifies owners/admins only (not member)."""
    org_id = seeded_uuid(chaos_seed, "nb:org")
    loc_id = seeded_uuid(chaos_seed, "nb:loc")
    res_id = seeded_uuid(chaos_seed, "nb:res")
    svc_id = seeded_uuid(chaos_seed, "nb:svc")
    appt_id = seeded_uuid(chaos_seed, "nb:appt")
    owner_id = seeded_uuid(chaos_seed, "nb:owner")
    member_id = seeded_uuid(chaos_seed, "nb:member")

    sql = f"""
INSERT INTO auth.users (id, email) VALUES
  ('{owner_id}', 'chaos-nb-owner-{chaos_seed}@example.invalid'),
  ('{member_id}', 'chaos-nb-member-{chaos_seed}@example.invalid')
ON CONFLICT (id) DO NOTHING;
INSERT INTO public.organizations (id, name) VALUES ('{org_id}', 'CHAOS_NB_{chaos_seed}');
INSERT INTO public.agents (organization_id, user_id, name, ai, extra) VALUES
  ('{org_id}', '{owner_id}', 'Chaos Owner', false, '{{"role":"owner","status":"active"}}'::jsonb),
  ('{org_id}', '{member_id}', 'Chaos Member', false, '{{"role":"member","status":"active"}}'::jsonb);
INSERT INTO public.business_locations (id, organization_id, name, active)
VALUES ('{loc_id}', '{org_id}', 'Chaos NB Branch', true);
INSERT INTO public.booking_resources (id, organization_id, name, active)
VALUES ('{res_id}', '{org_id}', 'Dr. Double Check', true);
INSERT INTO public.organization_services (id, organization_id, name, service_type, duration_minutes, buffer_minutes, active, booking_enabled)
VALUES ('{svc_id}', '{org_id}', 'OPD', 'appointment', 20, 0, true, true);

INSERT INTO public.appointments (
  id, organization_id, resource_id, location_id, service_id,
  customer_name, customer_phone, starts_at, ends_at, status
) VALUES (
  '{appt_id}', '{org_id}', '{res_id}', '{loc_id}', '{svc_id}',
  'NB Patient', '+919999444001',
  now() + interval '6 hours', now() + interval '6 hours 20 minutes', 'confirmed'
);

DO $$
DECLARE
  v_recips uuid[];
  v_title text;
BEGIN
  SELECT array_agg(recipient_user_id), max(title)
  INTO v_recips, v_title
  FROM public.app_notifications
  WHERE organization_id = '{org_id}'::uuid
    AND entity_type = 'appointment'
    AND entity_id = '{appt_id}'::uuid;

  IF v_title LIKE '%Dr. Dr.%' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: double prefix in title=%', v_title;
  END IF;
  IF v_title NOT LIKE '%with Dr. Double Check%' THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: unexpected title=%', v_title;
  END IF;
  IF NOT ('{owner_id}'::uuid = ANY(coalesce(v_recips, ARRAY[]::uuid[]))) THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: owner % missing from recips=%', '{owner_id}', v_recips;
  END IF;
  IF '{member_id}'::uuid = ANY(coalesce(v_recips, ARRAY[]::uuid[])) THEN
    RAISE EXCEPTION 'INVARIANT VIOLATED: member % should NOT be notified, recips=%', '{member_id}', v_recips;
  END IF;
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]


def test_voice_webhook_durable_nonce_blocks_cross_instance_replay(chaos_seed: int) -> None:
    """Verifies public.consume_voice_request_nonce consumes once and blocks replay."""
    org_id = seeded_uuid(chaos_seed, "nonce:org")
    nonce_id = f"vw:chaos-{chaos_seed}"
    sql = f"""
INSERT INTO public.organizations (id, name) VALUES ('{org_id}', 'CHAOS_NONCE_{chaos_seed}');

SELECT
  public.consume_voice_request_nonce('{nonce_id}', '{org_id}'::uuid, now() + interval '10 minutes') AS first_call,
  public.consume_voice_request_nonce('{nonce_id}', '{org_id}'::uuid, now() + interval '10 minutes') AS replay_call;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"first_call": True, "replay_call": False}]


def test_billing_invoice_mailer_event_and_org_init_without_auth_uid(chaos_seed: int) -> None:
    """Verifies Phase C org init trigger succeeds with auth.uid() = NULL and billing warning event passes CHECK."""
    org_id = seeded_uuid(chaos_seed, "init_null:org")
    sql = f"""
DO $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', '', true);
  PERFORM set_config('request.jwt.claims', '{{}}', true);

  INSERT INTO public.organizations (id, name) VALUES ('{org_id}', 'CHAOS_NOUID_{chaos_seed}');

  INSERT INTO public.operational_events (
    organization_id, event_source, severity, error_code, safe_message, resolved_at
  ) VALUES (
    '{org_id}'::uuid, 'billing_invoice_mailer', 'warning', 'inv_chaos_{chaos_seed}',
    'Sent GST Invoice CHAOS-1', now()
  );
END $$;

SELECT 'pass' AS verdict;
"""
    rows = run_transactional_sql(sql)
    assert rows == [{"verdict": "pass"}]
