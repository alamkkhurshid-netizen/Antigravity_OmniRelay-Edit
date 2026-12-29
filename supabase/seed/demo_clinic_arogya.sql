-- ============================================================================
-- Synthycon Complete Clinic Demo Seed & 1-Click Reset
-- Demo Clinic: Arogya Care Polyclinic & Diagnostics (2 Branches)
-- Owner Login: demo@synthycon.com / Demo@2026!
-- Visiting Doctor Login: demo-doctor@synthycon.com / Demo@2026!
-- Sample Live Patient Mobile: +919330483304 (Rajeshwari Devi)
-- Safe to re-run anytime before a client demo to reset to clean state.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_org_id uuid := '11111111-1111-4111-8111-111111111111';
  v_owner_id uuid;
  v_doc_user_id uuid;
  v_res_id uuid;
  v_loc_id uuid;
  v_svc_id uuid;
  v_net_doc_id uuid := '22222222-2222-4222-8222-222222222221';
  v_pat_rajeshwari uuid := '33333333-3333-4333-8333-333333333301';
  v_pat_siddharth uuid := '33333333-3333-4333-8333-333333333302';
  v_pat_ananya uuid := '33333333-3333-4333-8333-333333333303';
  v_doc_r1 uuid := '44444444-4444-4444-8444-444444444401';
  v_doc_r2 uuid := '44444444-4444-4444-8444-444444444402';
  v_doc_sid uuid := '44444444-4444-4444-8444-444444444403';
  v_appt_rajeshwari uuid := '55555555-5555-4555-8555-555555555501';
  v_appt_cancelled uuid := '55555555-5555-4555-8555-555555555502';
  v_appt_sid uuid := '55555555-5555-4555-8555-555555555503';
  v_care_session jsonb;
  v_now timestamptz := now();
  v_90d timestamptz := now() - interval '90 days';
BEGIN
  -- 1. Create or reset demo@synthycon.com (Clinic Owner) & demo-doctor@synthycon.com (Visiting Doctor)
  SELECT id INTO v_owner_id FROM auth.users WHERE email = 'demo@synthycon.com' LIMIT 1;
  IF v_owner_id IS NULL THEN
    v_owner_id := '00000000-0000-4000-8000-00000000d001';
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at
    ) VALUES (
      v_owner_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'demo@synthycon.com', crypt('Demo@2026!', gen_salt('bf')), v_now,
      '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Arogya Care Admin"}'::jsonb, false, v_now, v_now
    );
  ELSE
    UPDATE auth.users
    SET encrypted_password = crypt('Demo@2026!', gen_salt('bf')),
        email_confirmed_at = COALESCE(email_confirmed_at, v_now),
        confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change = COALESCE(email_change, ''),
        updated_at = v_now
    WHERE id = v_owner_id;
  END IF;

  INSERT INTO auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  ) VALUES (
    v_owner_id, v_owner_id, v_owner_id::text,
    jsonb_build_object('sub', v_owner_id::text, 'email', 'demo@synthycon.com', 'email_verified', true, 'phone_verified', false),
    'email', v_now, v_now, v_now
  )
  ON CONFLICT (provider_id, provider) DO NOTHING;

  SELECT id INTO v_doc_user_id FROM auth.users WHERE email = 'demo-doctor@synthycon.com' LIMIT 1;
  IF v_doc_user_id IS NULL THEN
    v_doc_user_id := '00000000-0000-4000-8000-00000000d002';
    INSERT INTO auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      raw_app_meta_data, raw_user_meta_data, is_super_admin, created_at, updated_at
    ) VALUES (
      v_doc_user_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      'demo-doctor@synthycon.com', crypt('Demo@2026!', gen_salt('bf')), v_now,
      '', '', '', '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      '{"full_name":"Dr. Aarav Sengupta"}'::jsonb, false, v_now, v_now
    );
  ELSE
    UPDATE auth.users
    SET encrypted_password = crypt('Demo@2026!', gen_salt('bf')),
        email_confirmed_at = COALESCE(email_confirmed_at, v_now),
        confirmation_token = COALESCE(confirmation_token, ''),
        recovery_token = COALESCE(recovery_token, ''),
        email_change_token_new = COALESCE(email_change_token_new, ''),
        email_change = COALESCE(email_change, ''),
        updated_at = v_now
    WHERE id = v_doc_user_id;
  END IF;

  INSERT INTO auth.identities (
    id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at
  ) VALUES (
    v_doc_user_id, v_doc_user_id, v_doc_user_id::text,
    jsonb_build_object('sub', v_doc_user_id::text, 'email', 'demo-doctor@synthycon.com', 'email_verified', true, 'phone_verified', false),
    'email', v_now, v_now, v_now
  )
  ON CONFLICT (provider_id, provider) DO NOTHING;

  -- Set transaction-local auth.uid() so workspace initialization triggers (business_locations.created_by) succeed in SQL Editor
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config(
    'request.jwt.claims',
    json_build_object('sub', v_owner_id::text, 'role', 'authenticated')::text,
    true
  );

  -- 2. Demo Organization
  INSERT INTO public.organizations (id, name, cln_code, created_at, updated_at)
  VALUES (v_org_id, 'Arogya Care Polyclinic & Diagnostics', 'CLN-DEMO01', v_now, v_now)
  ON CONFLICT (id) DO UPDATE
    SET name = EXCLUDED.name,
        cln_code = EXCLUDED.cln_code,
        updated_at = v_now;

  -- 3. Agents (Owner + Visiting Doctor — never delete last owner; upsert cleanly)
  IF EXISTS (SELECT 1 FROM public.agents WHERE organization_id = v_org_id AND user_id = v_owner_id) THEN
    UPDATE public.agents
    SET name = 'Arogya Care Admin', ai = false, extra = '{"role":"owner","status":"active"}'::jsonb, updated_at = v_now
    WHERE organization_id = v_org_id AND user_id = v_owner_id;
  ELSE
    INSERT INTO public.agents (organization_id, user_id, name, ai, extra, created_at, updated_at)
    VALUES (v_org_id, v_owner_id, 'Arogya Care Admin', false, '{"role":"owner","status":"active"}'::jsonb, v_now, v_now);
  END IF;

  IF EXISTS (SELECT 1 FROM public.agents WHERE organization_id = v_org_id AND user_id = v_doc_user_id) THEN
    UPDATE public.agents
    SET name = 'Dr. Aarav Sengupta', ai = false, extra = '{"role":"member","status":"active"}'::jsonb, updated_at = v_now
    WHERE organization_id = v_org_id AND user_id = v_doc_user_id;
  ELSE
    INSERT INTO public.agents (organization_id, user_id, name, ai, extra, created_at, updated_at)
    VALUES (v_org_id, v_doc_user_id, 'Dr. Aarav Sengupta', false, '{"role":"member","status":"active"}'::jsonb, v_now, v_now);
  END IF;

  -- 4. Active Pro Growth + GEO Entitlement
  INSERT INTO public.entitlements (
    organization_id, plan_id, status, mandate_status, current_period_end, updated_at
  ) VALUES (
    v_org_id, 'pro_growth', 'active', 'authorized', v_now + interval '30 days', v_now
  )
  ON CONFLICT (organization_id) DO UPDATE
    SET plan_id = 'pro_growth',
        status = 'active',
        mandate_status = 'authorized',
        current_period_end = v_now + interval '30 days',
        updated_at = v_now;

  -- 5. Completed Onboarding Profile (2 Branches)
  INSERT INTO public.onboarding_profiles (
    organization_id, business_name, business_category, primary_phone, onboarding_state, updated_at
  ) VALUES (
    v_org_id,
    'Arogya Care Polyclinic & Diagnostics',
    'healthcare',
    '+919330483304',
    jsonb_build_object(
      'status', 'completed',
      'step', 6,
      'selected_plan', 'pro_growth',
      'include_geo_addon', true,
      'branch_count', 2
    ),
    v_now
  )
  ON CONFLICT (organization_id) DO UPDATE
    SET business_name = EXCLUDED.business_name,
        primary_phone = EXCLUDED.primary_phone,
        onboarding_state = EXCLUDED.onboarding_state,
        updated_at = v_now;

  -- 6. Resolve / label default booking_resources & business_locations & link Visiting Doctor
  SELECT id INTO v_loc_id FROM public.business_locations WHERE organization_id = v_org_id ORDER BY created_at ASC LIMIT 1;
  IF v_loc_id IS NOT NULL THEN
    UPDATE public.business_locations
    SET name = 'Santoshpur Main Branch',
        active = true,
        updated_at = v_now
    WHERE id = v_loc_id;
  END IF;

  SELECT id INTO v_res_id FROM public.booking_resources WHERE organization_id = v_org_id ORDER BY created_at ASC LIMIT 1;
  IF v_res_id IS NOT NULL THEN
    UPDATE public.booking_resources
    SET name = 'Dr. Aarav Sengupta',
        active = true,
        updated_at = v_now
    WHERE id = v_res_id;
  END IF;

  SELECT id INTO v_svc_id FROM public.organization_services WHERE organization_id = v_org_id ORDER BY created_at ASC LIMIT 1;

  INSERT INTO public.network_doctors (id, user_id, full_name, specialty, created_at, updated_at)
  VALUES (v_net_doc_id, v_doc_user_id, 'Dr. Aarav Sengupta', 'General Medicine & Diabetology', v_now, v_now)
  ON CONFLICT (id) DO UPDATE
    SET user_id = EXCLUDED.user_id,
        full_name = EXCLUDED.full_name,
        specialty = EXCLUDED.specialty,
        updated_at = v_now;

  INSERT INTO public.doctor_clinic_links (doctor_id, organization_id, status, created_at, updated_at)
  VALUES (v_net_doc_id, v_org_id, 'active', v_now, v_now)
  ON CONFLICT (doctor_id, organization_id) DO UPDATE
    SET status = 'active', updated_at = v_now;

  -- 7. Demo Patients (Rajeshwari uses 9330483304 for live Care Pass / WhatsApp demo)
  INSERT INTO public.patient_profiles (id, organization_id, full_name, phone, identity_status, source, created_at, updated_at)
  VALUES
    (v_pat_rajeshwari, v_org_id, 'Rajeshwari Devi', '+919330483304', 'verified', 'demo_seed', v_90d, v_now),
    (v_pat_siddharth, v_org_id, 'Siddharth Roy', '+919000000002', 'verified', 'demo_seed', v_90d, v_now),
    (v_pat_ananya, v_org_id, 'Ananya Chatterjee', '+919000000003', 'verified', 'demo_seed', v_now - interval '7 days', v_now)
  ON CONFLICT (id) DO UPDATE
    SET full_name = EXCLUDED.full_name,
        phone = EXCLUDED.phone,
        identity_status = 'verified',
        updated_at = v_now;

  -- 8. Demo Appointments (Confirmed OPD + Cancelled 4PM Slot for No-Show Backfill + Completed)
  INSERT INTO public.appointments (
    id, organization_id, resource_id, location_id, service_id, patient_id, network_doctor_id, customer_name, customer_phone,
    starts_at, ends_at, status, notes, created_at, updated_at
  ) VALUES
    (
      v_appt_rajeshwari, v_org_id, v_res_id, v_loc_id, v_svc_id, v_pat_rajeshwari, v_net_doc_id, 'Rajeshwari Devi', '+919330483304',
      v_now + interval '2 hours', v_now + interval '2 hours 20 minutes', 'confirmed',
      'T2DM + HTN follow-up · Blood report uploaded via Care Pass', v_now, v_now
    ),
    (
      v_appt_cancelled, v_org_id, v_res_id, v_loc_id, v_svc_id, v_pat_ananya, v_net_doc_id, 'Ananya Chatterjee', '+919000000003',
      v_now + interval '4 hours', v_now + interval '4 hours 20 minutes', 'cancelled',
      'Cancelled 4 hrs before slot — eligible for No-Show Waitlist Auto-Backfill', v_now, v_now
    ),
    (
      v_appt_sid, v_org_id, v_res_id, v_loc_id, v_svc_id, v_pat_siddharth, v_net_doc_id, 'Siddharth Roy', '+919000000002',
      v_now - interval '1 day', v_now - interval '23 hours 40 minutes', 'completed',
      'Routine annual health check — Digital Rx issued', v_now - interval '1 day', v_now
    )
  ON CONFLICT (id) DO UPDATE
    SET status = EXCLUDED.status,
        starts_at = EXCLUDED.starts_at,
        ends_at = EXCLUDED.ends_at,
        notes = EXCLUDED.notes,
        updated_at = v_now;

  -- 9. Clean old demo messages & insert 2-Report Smart Blood Reports (so sparklines work immediately!)
  DELETE FROM public.patient_doctor_messages WHERE organization_id = v_org_id AND document_id IN (v_doc_r1, v_doc_r2, v_doc_sid);
  DELETE FROM public.patient_lab_observations WHERE organization_id = v_org_id AND document_id IN (v_doc_r1, v_doc_r2, v_doc_sid);

  INSERT INTO public.patient_documents (
    id, organization_id, patient_id, network_doctor_id, appointment_id, doctor_name,
    document_type, title, storage_bucket, storage_path, mime_type, file_size_bytes,
    uploaded_by, ocr_status, ocr_provider, ocr_confidence, abnormal_count, critical_flag,
    reviewed_by, reviewed_at, doctor_verified_at, parsed_at, parsed_summary, created_at
  ) VALUES
    (
      v_doc_r1, v_org_id, v_pat_rajeshwari, v_net_doc_id, v_appt_rajeshwari, 'Dr. Aarav Sengupta',
      'lab_report', 'Metabolic & Kidney Panel (3 Months Ago)', 'clinical-vault', 'demo/rajeshwari-r1.pdf', 'application/pdf', 420100,
      v_owner_id, 'completed', 'gemini-2.5-flash', 0.96, 4, false,
      'Dr. Aarav Sengupta', v_90d, v_90d, v_90d,
      jsonb_build_object(
        'version', 1, 'kind', 'lab_report', 'headline', 'Prior baseline metabolic & kidney panel',
        'clinician_digest', 'Creatinine 1.60, HbA1c 6.9%, Hb 10.4, TG 320, HDL 25.',
        'overall_confidence', 0.96, 'provider', 'gemini-2.5-flash', 'analyzed_at', v_90d,
        'lab', jsonb_build_object(
          'report_date', to_char(v_90d, 'YYYY-MM-DD'),
          'parameters', jsonb_build_array(
            jsonb_build_object('key','creatinine','name','Serum Creatinine','value_numeric',1.60,'value_display','1.60 mg/dL','unit','mg/dL','ref_low',0.6,'ref_high',1.2,'reference_range','0.6–1.2 mg/dL','status','high','severity_tier','attention','system_group','kidney'),
            jsonb_build_object('key','hba1c','name','HbA1c','value_numeric',6.9,'value_display','6.9 %','unit','%','ref_low',4.0,'ref_high',5.6,'reference_range','4.0–5.6 %','status','high','severity_tier','attention','system_group','diabetes'),
            jsonb_build_object('key','hemoglobin','name','Haemoglobin','value_numeric',10.4,'value_display','10.4 g/dL','unit','g/dL','ref_low',12.0,'ref_high',15.5,'reference_range','12.0–15.5 g/dL','status','low','severity_tier','borderline','system_group','cbc'),
            jsonb_build_object('key','triglycerides','name','Triglycerides','value_numeric',320,'value_display','320 mg/dL','unit','mg/dL','ref_low',0,'ref_high',150,'reference_range','< 150 mg/dL','status','high','severity_tier','critical','system_group','lipids'),
            jsonb_build_object('key','hdl_cholesterol','name','HDL Cholesterol','value_numeric',25,'value_display','25 mg/dL','unit','mg/dL','ref_low',40,'ref_high',80,'reference_range','>= 40 mg/dL','status','low','severity_tier','attention','system_group','lipids'),
            jsonb_build_object('key','tsh','name','TSH Ultrasensitive','value_numeric',2.90,'value_display','2.90 uIU/mL','unit','uIU/mL','ref_low',0.55,'ref_high',4.78,'reference_range','0.55–4.78','status','normal','severity_tier','normal','system_group','thyroid')
          )
        )
      ),
      v_90d
    ),
    (
      v_doc_r2, v_org_id, v_pat_rajeshwari, v_net_doc_id, v_appt_rajeshwari, 'Dr. Aarav Sengupta',
      'lab_report', 'Complete Blood & Renal Follow-Up (Today)', 'clinical-vault', 'demo/rajeshwari-r2.pdf', 'application/pdf', 518400,
      v_owner_id, 'completed', 'gemini-2.5-flash', 0.97, 5, true,
      NULL, NULL, NULL, v_now,
      jsonb_build_object(
        'version', 1, 'kind', 'lab_report',
        'headline', '5 markers outside range — Creatinine rose +26% vs prior report',
        'clinician_digest', 'Creatinine 2.02 ↑ (vs 1.60), Hb 9.7 ↓, HbA1c 6.5% ↑, TG 291 ↑, HDL 28 ↓.',
        'overall_confidence', 0.97, 'provider', 'gemini-2.5-flash', 'analyzed_at', v_now,
        'lab', jsonb_build_object(
          'report_date', to_char(v_now, 'YYYY-MM-DD'),
          'pre_draft_patient_message', 'Rajeshwari ji, I reviewed your latest blood report. Your sugar (HbA1c 6.5%) improved, while kidney markers (Creatinine 2.02) and haemoglobin (9.7) need a calm review. Please do not change any medicines on your own — let us review together at your scheduled OPD slot.',
          'organ_scorecards', jsonb_build_array(
            jsonb_build_object('system_group','kidney','label','Kidney Health','status','discuss','abnormal_count',1,'total_count',1),
            jsonb_build_object('system_group','diabetes','label','Sugar & Energy','status','slight','abnormal_count',1,'total_count',1),
            jsonb_build_object('system_group','lipids','label','Heart & Lipids','status','slight','abnormal_count',2,'total_count',2),
            jsonb_build_object('system_group','cbc','label','Blood Counts','status','slight','abnormal_count',1,'total_count',1),
            jsonb_build_object('system_group','thyroid','label','Thyroid','status','steady','abnormal_count',0,'total_count',1)
          ),
          'lifestyle_tips', jsonb_build_array(
            'Walk 15 minutes after dinner to help steady post-meal sugar and triglycerides.',
            'Pair rice or roti with extra dal, paneer, or green sabzi this week.',
            'Drink water steadily as advised and avoid taking over-the-counter painkillers before doctor review.'
          ),
          'pattern_clusters', jsonb_build_array(
            jsonb_build_object(
              'title', 'Kidney + blood/sugar pattern — needs clinical correlation',
              'summary', 'Creatinine rose +26% alongside mild anaemia (Hb 9.7) and T2DM.',
              'supporting', jsonb_build_array('Serum Creatinine 2.02 mg/dL', 'Haemoglobin 9.7 g/dL', 'HbA1c 6.5 %'),
              'missing_expected_tests', jsonb_build_array('Urine routine & microscopy', 'eGFR', 'Iron studies')
            )
          ),
          'parameters', jsonb_build_array(
            jsonb_build_object('key','creatinine','name','Serum Creatinine','value_numeric',2.02,'value_display','2.02 mg/dL','unit','mg/dL','ref_low',0.6,'ref_high',1.2,'reference_range','0.6–1.2 mg/dL','status','critical','severity_tier','critical','pct_out_of_range',68.3,'system_group','kidney'),
            jsonb_build_object('key','hba1c','name','HbA1c','value_numeric',6.5,'value_display','6.5 %','unit','%','ref_low',4.0,'ref_high',5.6,'reference_range','4.0–5.6 %','status','high','severity_tier','attention','pct_out_of_range',16.1,'system_group','diabetes'),
            jsonb_build_object('key','hemoglobin','name','Haemoglobin','value_numeric',9.7,'value_display','9.7 g/dL','unit','g/dL','ref_low',12.0,'ref_high',15.5,'reference_range','12.0–15.5 g/dL','status','low','severity_tier','attention','pct_out_of_range',19.2,'system_group','cbc'),
            jsonb_build_object('key','triglycerides','name','Triglycerides','value_numeric',291,'value_display','291 mg/dL','unit','mg/dL','ref_low',0,'ref_high',150,'reference_range','< 150 mg/dL','status','high','severity_tier','critical','pct_out_of_range',94.0,'system_group','lipids'),
            jsonb_build_object('key','hdl_cholesterol','name','HDL Cholesterol','value_numeric',28,'value_display','28 mg/dL','unit','mg/dL','ref_low',40,'ref_high',80,'reference_range','>= 40 mg/dL','status','low','severity_tier','attention','pct_out_of_range',30.0,'system_group','lipids'),
            jsonb_build_object('key','tsh','name','TSH Ultrasensitive','value_numeric',2.77,'value_display','2.77 uIU/mL','unit','uIU/mL','ref_low',0.55,'ref_high',4.78,'reference_range','0.55–4.78','status','normal','severity_tier','normal','pct_out_of_range',0,'system_group','thyroid')
          )
        )
      ),
      v_now
    ),
    (
      v_doc_sid, v_org_id, v_pat_siddharth, v_net_doc_id, v_appt_sid, 'Dr. Aarav Sengupta',
      'lab_report', 'Annual Wellness Panel (All Steady)', 'clinical-vault', 'demo/siddharth-r1.pdf', 'application/pdf', 298000,
      v_owner_id, 'completed', 'gemini-2.5-flash', 0.98, 0, false,
      'Dr. Aarav Sengupta', v_now - interval '1 day', v_now - interval '1 day', v_now - interval '1 day',
      jsonb_build_object(
        'version', 1, 'kind', 'lab_report',
        'headline', 'All checked markers look steady',
        'clinician_digest', 'Hb 14.2, HbA1c 5.2%, TSH 2.1 — all in range.',
        'overall_confidence', 0.98, 'provider', 'gemini-2.5-flash', 'analyzed_at', v_now - interval '1 day',
        'lab', jsonb_build_object(
          'report_date', to_char(v_now - interval '1 day', 'YYYY-MM-DD'),
          'parameters', jsonb_build_array(
            jsonb_build_object('key','hemoglobin','name','Haemoglobin','value_numeric',14.2,'value_display','14.2 g/dL','unit','g/dL','ref_low',13.0,'ref_high',17.0,'reference_range','13.0–17.0 g/dL','status','normal','severity_tier','normal','system_group','cbc'),
            jsonb_build_object('key','hba1c','name','HbA1c','value_numeric',5.2,'value_display','5.2 %','unit','%','ref_low',4.0,'ref_high',5.6,'reference_range','4.0–5.6 %','status','normal','severity_tier','normal','system_group','diabetes')
          )
        )
      ),
      v_now - interval '1 day'
    )
  ON CONFLICT (id) DO UPDATE
    SET reviewed_by = EXCLUDED.reviewed_by,
        reviewed_at = EXCLUDED.reviewed_at,
        doctor_verified_at = EXCLUDED.doctor_verified_at,
        parsed_summary = EXCLUDED.parsed_summary,
        ocr_status = 'completed',
        created_at = EXCLUDED.created_at;

  -- Longitudinal observations for 2nd-report Sparklines
  INSERT INTO public.patient_lab_observations (
    organization_id, patient_id, document_id, canonical_code, raw_name_normalized, system_group,
    value_numeric, value_display, unit_canonical, ref_low, ref_high, severity_tier, pct_out_of_range, observed_at
  ) VALUES
    (v_org_id, v_pat_rajeshwari, v_doc_r1, 'creatinine', 'creatinine', 'kidney', 1.60, '1.60 mg/dL', 'mg/dL', 0.6, 1.2, 'attention', 33.3, v_90d),
    (v_org_id, v_pat_rajeshwari, v_doc_r1, 'hba1c', 'hba1c', 'diabetes', 6.9, '6.9 %', '%', 4.0, 5.6, 'attention', 23.2, v_90d),
    (v_org_id, v_pat_rajeshwari, v_doc_r1, 'hemoglobin', 'hemoglobin', 'cbc', 10.4, '10.4 g/dL', 'g/dL', 12.0, 15.5, 'borderline', 13.3, v_90d),
    (v_org_id, v_pat_rajeshwari, v_doc_r1, 'triglycerides', 'triglycerides', 'lipids', 320, '320 mg/dL', 'mg/dL', 0, 150, 'critical', 113.3, v_90d),
    (v_org_id, v_pat_rajeshwari, v_doc_r1, 'hdl_cholesterol', 'hdl_cholesterol', 'lipids', 25, '25 mg/dL', 'mg/dL', 40, 80, 'attention', 37.5, v_90d),
    (v_org_id, v_pat_rajeshwari, v_doc_r1, 'tsh', 'tsh', 'thyroid', 2.90, '2.90 uIU/mL', 'uIU/mL', 0.55, 4.78, 'normal', 0, v_90d),
    (v_org_id, v_pat_rajeshwari, v_doc_r2, 'creatinine', 'creatinine', 'kidney', 2.02, '2.02 mg/dL', 'mg/dL', 0.6, 1.2, 'critical', 68.3, v_now),
    (v_org_id, v_pat_rajeshwari, v_doc_r2, 'hba1c', 'hba1c', 'diabetes', 6.5, '6.5 %', '%', 4.0, 5.6, 'attention', 16.1, v_now),
    (v_org_id, v_pat_rajeshwari, v_doc_r2, 'hemoglobin', 'hemoglobin', 'cbc', 9.7, '9.7 g/dL', 'g/dL', 12.0, 15.5, 'attention', 19.2, v_now),
    (v_org_id, v_pat_rajeshwari, v_doc_r2, 'triglycerides', 'triglycerides', 'lipids', 291, '291 mg/dL', 'mg/dL', 0, 150, 'critical', 94.0, v_now),
    (v_org_id, v_pat_rajeshwari, v_doc_r2, 'hdl_cholesterol', 'hdl_cholesterol', 'lipids', 28, '28 mg/dL', 'mg/dL', 40, 80, 'attention', 30.0, v_now),
    (v_org_id, v_pat_rajeshwari, v_doc_r2, 'tsh', 'tsh', 'thyroid', 2.77, '2.77 uIU/mL', 'uIU/mL', 0.55, 4.78, 'normal', 0, v_now);

  -- 10. Notifications for Clinic Owner & Visiting Doctor
  DELETE FROM public.app_notifications WHERE organization_id = v_org_id AND entity_id IN (v_doc_r2, v_appt_cancelled);
  INSERT INTO public.app_notifications (
    organization_id, recipient_user_id, notification_type, priority, title, body, href, entity_type, entity_id, escalation_level
  ) VALUES
    (
      v_org_id, v_doc_user_id, 'system', 'high',
      'Lab Report Ready for Review: Rajeshwari Devi (Creatinine 2.02 ↑)',
      '2nd-report sparklines computed (+26% Creatinine shift). Tap to review & send calm Care Pass summary.',
      '/app/contacts?patient=' || v_pat_rajeshwari || '&tab=summary',
      'patient_document', v_doc_r2, 1
    ),
    (
      v_org_id, v_owner_id, 'task_assigned', 'normal',
      'No-Show Recovery Ready: 4:00 PM Slot Cancelled',
      '3 waitlisted patients queued for WhatsApp + Voice AI backfill.',
      '/app/appointments', 'demo_recovery', v_appt_cancelled, 0
    );

  -- 11. Generate Rajeshwari Devi's live Care Pass URL
  v_care_session := public.create_patient_portal_session(v_org_id, '919330483304', NULL, 'all');
  RAISE NOTICE 'DEMO SEED COMPLETE! Care Pass short_code=%, URL=https://synthycon.com/p/%',
    v_care_session->>'short_code',
    v_care_session->>'short_code';
END $$;
