-- ============================================================================
-- Synthycon Full 3-Month Operational Polyclinic Demo Seed & 1-Click Reset
-- Demo Clinic: Arogya Care Polyclinic & Diagnostics (2 Branches, 15 Doctors, 28 Patients)
-- Owner Login: demo@synthycon.com / Demo@2026!
-- Visiting Doctor Login: demo-doctor@synthycon.com / Demo@2026!
-- Live Patient Mobile: +919330483304 (Rajeshwari Devi)
-- Safe to re-run anytime before a client demo to reset to clean 3-month state.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

DO $$
DECLARE
  v_org_id uuid := '11111111-1111-4111-8111-111111111111';
  v_owner_id uuid;
  v_doc_user_id uuid;
  v_loc1_id uuid;
  v_loc2_id uuid := '11111111-1111-4111-8111-111111111202';
  v_svc_id uuid;
  v_net_doc_id uuid := '22222222-2222-4222-8222-222222222221';
  v_pat_rajeshwari uuid := '33333333-3333-4333-8333-333333333301';
  v_doc_r1 uuid := '44444444-4444-4444-8444-444444444401';
  v_doc_r2 uuid := '44444444-4444-4444-8444-444444444402';
  v_appt_rajeshwari uuid := '55555555-5555-4555-8555-555555555501';
  v_appt_cancelled uuid := '55555555-5555-4555-8555-555555555502';
  v_care_session jsonb;
  v_now timestamptz := now();
  v_90d timestamptz := now() - interval '90 days';
  v_doc_ids uuid[];
  v_pat_ids uuid[];
  v_pat_names text[] := ARRAY[
    'Rajeshwari Devi','Siddharth Roy','Ananya Chatterjee','Ramesh Kulkarni','Priyanka Nair',
    'Subhajit Sen','Kavita Sharma','Arvind Mehta','Nandini Iyer','Deepak Joshi',
    'Sunita Banerjee','Vikramaditya Rao','Meenakshi Pillai','Harishankar Tiwari','Shreya Ghosh',
    'Prakash Agarwal','Ritu Malhotra','Suresh Nambiar','Anjali Deshmukh','Manoj Verma',
    'Swati Kulkarni','Rajeev Menon','Pallavi Bose','Gaurav Khanna','madhuri Patel',
    'Ashok Reddy','Tanvi Kapoor','Nikhil Choudhary'
  ];
  v_doc_names text[] := ARRAY[
    'Dr. Aarav Sengupta (General Medicine)',
    'Dr. Priya Nair (Gynaecology & Obstetrics)',
    'Dr. Vikram Bose (Cardiology)',
    'Dr. Anirban Dasgupta (Orthopaedics)',
    'Dr. Meera Krishnan (Paediatrics)',
    'Dr. Rohan Deshmukh (Dermatology)',
    'Dr. Sneha Mukherjee (ENT)',
    'Dr. Arjun Verma (Neurology)',
    'Dr. Kavita Iyer (Ophthalmology)',
    'Dr. Siddhartha Sen (Pulmonology)',
    'Dr. Neha Kapoor (Endocrinology)',
    'Dr. Rajeshwari Rao (Nephrology)',
    'Dr. Kabir Malhotra (Gastroenterology)',
    'Dr. Pooja Sharma (Psychiatry)',
    'Dr. Debashis Roy (Urology)'
  ];
  v_statuses text[] := ARRAY['completed','completed','completed','confirmed','confirmed','cancelled','no_show','pending'];
  v_outcomes text[] := ARRAY['booking_confirmed','booking_confirmed','rescheduled','inquiry','missed','caller_hung_up'];
  v_i int;
  v_res_i uuid;
  v_pat_i uuid;
  v_appt_i uuid;
  v_loc_i uuid;
  v_status_i text;
  v_start_i timestamptz;
  v_fee_paise int;
BEGIN
  -- 1. Auth Users (Owner + Visiting Doctor) with full GoTrue fields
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
      '{"full_name":"Arogya Care Admin"}'::jsonb, false, v_90d, v_now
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

  INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  VALUES (
    v_owner_id, v_owner_id, v_owner_id::text,
    jsonb_build_object('sub', v_owner_id::text, 'email', 'demo@synthycon.com', 'email_verified', true, 'phone_verified', false),
    'email', v_now, v_now, v_now
  ) ON CONFLICT (provider_id, provider) DO NOTHING;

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
      '{"full_name":"Dr. Aarav Sengupta"}'::jsonb, false, v_90d, v_now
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

  INSERT INTO auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  VALUES (
    v_doc_user_id, v_doc_user_id, v_doc_user_id::text,
    jsonb_build_object('sub', v_doc_user_id::text, 'email', 'demo-doctor@synthycon.com', 'email_verified', true, 'phone_verified', false),
    'email', v_now, v_now, v_now
  ) ON CONFLICT (provider_id, provider) DO NOTHING;

  -- Transaction-local auth.uid() for workspace triggers
  PERFORM set_config('request.jwt.claim.sub', v_owner_id::text, true);
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner_id::text, 'role', 'authenticated')::text, true);

  -- 2. Demo Organization
  INSERT INTO public.organizations (id, name, cln_code, created_at, updated_at)
  VALUES (v_org_id, 'Arogya Care Polyclinic & Diagnostics', 'CLN-DEMO01', v_90d, v_now)
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, cln_code = EXCLUDED.cln_code, updated_at = v_now;

  -- 3. Agents (Owner + Visiting Doctor — upsert safely)
  IF EXISTS (SELECT 1 FROM public.agents WHERE organization_id = v_org_id AND user_id = v_owner_id) THEN
    UPDATE public.agents SET name = 'Arogya Care Admin', ai = false, extra = '{"role":"owner","status":"active"}'::jsonb, updated_at = v_now
    WHERE organization_id = v_org_id AND user_id = v_owner_id;
  ELSE
    INSERT INTO public.agents (organization_id, user_id, name, ai, extra, created_at, updated_at)
    VALUES (v_org_id, v_owner_id, 'Arogya Care Admin', false, '{"role":"owner","status":"active"}'::jsonb, v_90d, v_now);
  END IF;

  IF EXISTS (SELECT 1 FROM public.agents WHERE organization_id = v_org_id AND user_id = v_doc_user_id) THEN
    UPDATE public.agents SET name = 'Dr. Aarav Sengupta', ai = false, extra = '{"role":"member","status":"active"}'::jsonb, updated_at = v_now
    WHERE organization_id = v_org_id AND user_id = v_doc_user_id;
  ELSE
    INSERT INTO public.agents (organization_id, user_id, name, ai, extra, created_at, updated_at)
    VALUES (v_org_id, v_doc_user_id, 'Dr. Aarav Sengupta', false, '{"role":"member","status":"active"}'::jsonb, v_90d, v_now);
  END IF;

  -- 4. Active Top-Tier Network Chain + GEO Entitlement (unlocks all features incl. visit_notes_scribe)
  INSERT INTO public.entitlements (organization_id, plan_id, status, mandate_status, features, current_period_end, updated_at)
  VALUES (v_org_id, 'network_chain', 'active', 'authorized', '{}'::jsonb, v_now + interval '30 days', v_now)
  ON CONFLICT (organization_id) DO UPDATE
    SET plan_id = 'network_chain', status = 'active', mandate_status = 'authorized', features = '{}'::jsonb, current_period_end = v_now + interval '30 days', updated_at = v_now;

  -- 5. Completed Onboarding Profile
  INSERT INTO public.onboarding_profiles (organization_id, business_name, business_category, primary_phone, onboarding_state, updated_at)
  VALUES (
    v_org_id, 'Arogya Care Polyclinic & Diagnostics', 'healthcare', '+919330483304',
    jsonb_build_object('status','completed','step',6,'selected_plan','network_chain','include_geo_addon',true,'branch_count',2),
    v_now
  )
  ON CONFLICT (organization_id) DO UPDATE
    SET business_name = EXCLUDED.business_name, primary_phone = EXCLUDED.primary_phone, onboarding_state = EXCLUDED.onboarding_state, updated_at = v_now;

  -- 6. 2 Physical Branches & Default Service
  SELECT id INTO v_loc1_id FROM public.business_locations WHERE organization_id = v_org_id ORDER BY created_at ASC LIMIT 1;
  IF v_loc1_id IS NOT NULL THEN
    UPDATE public.business_locations SET name = 'Santoshpur Main Branch', active = true, updated_at = v_now WHERE id = v_loc1_id;
  END IF;
  INSERT INTO public.business_locations (id, organization_id, name, location_type, timezone, active, created_by, created_at, updated_at)
  VALUES (v_loc2_id, v_org_id, 'Salt Lake Sector V Branch', 'clinic', 'Asia/Kolkata', true, v_owner_id, v_90d, v_now)
  ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, active = true, updated_at = v_now;

  SELECT id INTO v_svc_id FROM public.organization_services WHERE organization_id = v_org_id ORDER BY created_at ASC LIMIT 1;

  -- 7. 15 OPD Doctors (booking_resources) + Dr. Aarav Visiting Link
  v_doc_ids := ARRAY[]::uuid[];
  SELECT id INTO v_res_i FROM public.booking_resources WHERE organization_id = v_org_id ORDER BY created_at ASC LIMIT 1;
  FOR v_i IN 1..15 LOOP
    IF v_i = 1 AND v_res_i IS NOT NULL THEN
      UPDATE public.booking_resources SET name = v_doc_names[1], resource_type = 'doctor', location_id = v_loc1_id, active = true, updated_at = v_now WHERE id = v_res_i;
      v_doc_ids := array_append(v_doc_ids, v_res_i);
    ELSE
      v_res_i := ('20000000-0000-4000-8000-0000000000' || lpad(v_i::text, 2, '0'))::uuid;
      v_loc_i := CASE WHEN v_i % 2 = 1 THEN v_loc1_id ELSE v_loc2_id END;
      INSERT INTO public.booking_resources (id, organization_id, location_id, name, resource_type, timezone, active, created_at, updated_at)
      VALUES (v_res_i, v_org_id, v_loc_i, v_doc_names[v_i], 'doctor', 'Asia/Kolkata', true, v_90d, v_now)
      ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, location_id = EXCLUDED.location_id, resource_type = 'doctor', active = true, updated_at = v_now;
      v_doc_ids := array_append(v_doc_ids, v_res_i);
    END IF;
  END LOOP;

  INSERT INTO public.network_doctors (id, user_id, full_name, specialty, created_at, updated_at)
  VALUES (v_net_doc_id, v_doc_user_id, 'Dr. Aarav Sengupta', 'General Medicine & Diabetology', v_90d, v_now)
  ON CONFLICT (id) DO UPDATE SET user_id = EXCLUDED.user_id, full_name = EXCLUDED.full_name, specialty = EXCLUDED.specialty, updated_at = v_now;

  INSERT INTO public.doctor_clinic_links (doctor_id, organization_id, status, created_at, updated_at)
  VALUES (v_net_doc_id, v_org_id, 'active', v_90d, v_now)
  ON CONFLICT (doctor_id, organization_id) DO UPDATE SET status = 'active', updated_at = v_now;

  -- 8. 28 Realistic Patients over last 90 days
  v_pat_ids := ARRAY[]::uuid[];
  FOR v_i IN 1..28 LOOP
    v_pat_i := ('33333333-3333-4333-8333-3333333333' || lpad(v_i::text, 2, '0'))::uuid;
    INSERT INTO public.patient_profiles (id, organization_id, full_name, phone, identity_status, source, created_at, updated_at)
    VALUES (
      v_pat_i, v_org_id, v_pat_names[v_i],
      CASE WHEN v_i = 1 THEN '+919330483304' ELSE '+9190000000' || lpad(v_i::text, 2, '0') END,
      'verified', 'demo_seed', v_now - ((90 - v_i * 2) || ' days')::interval, v_now
    )
    ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, phone = EXCLUDED.phone, identity_status = 'verified', updated_at = v_now;
    v_pat_ids := array_append(v_pat_ids, v_pat_i);
  END LOOP;

  -- 9. 60 Appointments across 3 Months + Today's OPD + 38 Paid Online Payments (Revenue!)
  DELETE FROM public.booking_payments WHERE organization_id = v_org_id AND provider_order_id LIKE 'demo_ord_%';
  FOR v_i IN 1..60 LOOP
    v_appt_i := ('55555555-5555-4555-8555-5555555555' || lpad(v_i::text, 2, '0'))::uuid;
    v_pat_i := v_pat_ids[((v_i - 1) % 28) + 1];
    v_res_i := v_doc_ids[((v_i - 1) % 15) + 1];
    v_loc_i := CASE WHEN ((v_i - 1) % 15) % 2 = 0 THEN v_loc1_id ELSE v_loc2_id END;

    IF v_i = 1 THEN
      v_status_i := 'confirmed';
      v_start_i := v_now + interval '2 hours';
    ELSIF v_i = 2 THEN
      v_status_i := 'cancelled';
      v_start_i := v_now + interval '4 hours';
    ELSIF v_i <= 10 THEN
      -- Today's busy OPD queue
      v_status_i := CASE WHEN v_i % 3 = 0 THEN 'confirmed' WHEN v_i % 3 = 1 THEN 'completed' ELSE 'pending' END;
      v_start_i := v_now + ((v_i - 4) || ' hours')::interval;
    ELSE
      -- 3 months of historical appointments
      v_status_i := v_statuses[((v_i - 1) % 8) + 1];
      v_start_i := v_now - (((v_i * 1.5)::int) || ' days')::interval + ((9 + (v_i % 9)) || ' hours')::interval;
    END IF;

    INSERT INTO public.appointments (
      id, organization_id, resource_id, location_id, service_id, patient_id, network_doctor_id,
      customer_name, customer_phone, starts_at, ends_at, status, notes, created_at, updated_at
    ) VALUES (
      v_appt_i, v_org_id, v_res_i, v_loc_i, v_svc_id, v_pat_i,
      CASE WHEN ((v_i - 1) % 15) = 0 THEN v_net_doc_id ELSE NULL END,
      v_pat_names[((v_i - 1) % 28) + 1],
      CASE WHEN v_pat_i = v_pat_rajeshwari THEN '+919330483304' ELSE '+9190000000' || lpad((((v_i - 1) % 28) + 1)::text, 2, '0') END,
      v_start_i, v_start_i + interval '20 minutes', v_status_i,
      CASE
        WHEN v_i = 1 THEN 'T2DM + HTN follow-up · Blood report uploaded via Care Pass'
        WHEN v_i = 2 THEN 'Cancelled 4 hrs before slot — eligible for No-Show Waitlist Auto-Backfill'
        WHEN v_status_i = 'no_show' THEN 'Patient missed slot — queued for AI Voice + WhatsApp Recovery'
        ELSE 'OPD Consultation · ' || v_doc_names[((v_i - 1) % 15) + 1]
      END,
      v_start_i - interval '1 day', v_now
    )
    ON CONFLICT (id) DO UPDATE
      SET status = EXCLUDED.status, starts_at = EXCLUDED.starts_at, ends_at = EXCLUDED.ends_at, notes = EXCLUDED.notes, updated_at = v_now;

    IF v_status_i IN ('completed', 'confirmed') THEN
      v_fee_paise := (600 + ((v_i % 5) * 200)) * 100; -- Rs 600 to Rs 1,400
      INSERT INTO public.booking_payments (
        organization_id, appointment_id, provider, payment_mode, amount_paise, currency, status,
        provider_order_id, provider_payment_id, expires_at, paid_at, created_at, updated_at
      ) VALUES (
        v_org_id, v_appt_i, 'cashfree', 'full_online', v_fee_paise, 'INR', 'paid',
        'demo_ord_' || v_i, 'demo_pay_' || v_i, v_start_i, v_start_i - interval '12 hours', v_start_i - interval '12 hours', v_now
      );
    END IF;
  END LOOP;

  -- 10. 42 Voice Call Logs This Month (~95+ Voice Minutes, Missed-Call Recovery & 1 Emergency Alert)
  DELETE FROM public.voice_call_logs WHERE org_id = v_org_id AND exotel_call_sid LIKE 'demo_call_%';
  FOR v_i IN 1..42 LOOP
    INSERT INTO public.voice_call_logs (
      org_id, contact_phone, direction, agent_type, vertical, duration_seconds, cost_inr,
      outcome, exotel_call_sid, summary, emergency_flag, created_at, updated_at
    ) VALUES (
      v_org_id,
      CASE WHEN v_i = 1 THEN '+919330483304' ELSE '+9190000000' || lpad((((v_i - 1) % 28) + 1)::text, 2, '0') END,
      CASE WHEN v_i % 3 = 0 THEN 'outbound' ELSE 'inbound' END,
      CASE WHEN v_i % 3 = 0 THEN 'recovery_agent' ELSE 'receptionist' END,
      'clinic',
      CASE WHEN v_outcomes[((v_i - 1) % 6) + 1] = 'missed' THEN 0 ELSE 85 + (v_i * 4) % 140 END,
      CASE WHEN v_outcomes[((v_i - 1) % 6) + 1] = 'missed' THEN 0 ELSE 8.50 END,
      v_outcomes[((v_i - 1) % 6) + 1],
      'demo_call_' || v_i,
      CASE
        WHEN v_i = 5 THEN 'Chest discomfort reported — Maya escalated to 108 Emergency'
        WHEN v_outcomes[((v_i - 1) % 6) + 1] = 'booking_confirmed' THEN 'Recovered missed call into confirmed OPD booking via Maya Voice AI'
        WHEN v_outcomes[((v_i - 1) % 6) + 1] = 'missed' THEN 'Missed call — auto-queued for WhatsApp + AI callback recovery'
        ELSE 'Handled OPD timing & fee inquiry in EN/HI'
      END,
      (v_i = 5),
      v_now - (((v_i % 26)) || ' days')::interval - ((v_i % 8) || ' hours')::interval,
      v_now
    );
  END LOOP;

  -- 11. 10 Follow-Up / No-Show Recovery Queue Items
  DELETE FROM public.patient_followups WHERE organization_id = v_org_id AND reason LIKE '[DEMO]%';
  FOR v_i IN 1..10 LOOP
    INSERT INTO public.patient_followups (
      organization_id, patient_name, patient_phone, doctor_name, followup_type, reason,
      due_at, priority, status, appointment_id, created_at, updated_at
    ) VALUES (
      v_org_id,
      v_pat_names[v_i],
      CASE WHEN v_i = 1 THEN '+919330483304' ELSE '+9190000000' || lpad(v_i::text, 2, '0') END,
      v_doc_names[((v_i - 1) % 5) + 1],
      'critical_followup',
      CASE WHEN v_i <= 4 THEN '[DEMO] No-Show Backfill Offer for Cancelled 4:00 PM Slot' ELSE '[DEMO] Missed-Call AI Recovery Callback' END,
      v_now + ((v_i - 3) || ' hours')::interval,
      CASE WHEN v_i <= 3 THEN 'critical' ELSE 'high' END,
      CASE WHEN v_i <= 4 THEN 'pending' WHEN v_i <= 7 THEN 'notified' ELSE 'booked' END,
      ('55555555-5555-4555-8555-5555555555' || lpad(v_i::text, 2, '0'))::uuid,
      v_now - interval '2 days', v_now
    );
  END LOOP;

  -- 12. WhatsApp Channel Live + 16 Conversations + 32 Outgoing Messages + 28 Reminder Events
  INSERT INTO public.channel_connections (
    organization_id, channel, provider, status, display_name, display_address, last_verified_at, created_at, updated_at
  )
  SELECT v_org_id, 'whatsapp', 'meta_cloud', 'live', 'Arogya Care Polyclinic', '+919330483304', v_now, v_90d, v_now
  WHERE NOT EXISTS (
    SELECT 1 FROM public.channel_connections WHERE organization_id = v_org_id AND channel = 'whatsapp'
  );

  INSERT INTO public.organizations_addresses (organization_id, service, address, status, created_at, updated_at)
  VALUES (v_org_id, 'whatsapp', '+919330483304', 'connected', v_90d, v_now)
  ON CONFLICT DO NOTHING;

  DELETE FROM public.messages WHERE organization_id = v_org_id AND organization_address = '+919330483304';
  DELETE FROM public.reminder_events WHERE organization_id = v_org_id AND channel = 'whatsapp';
  DELETE FROM public.conversations WHERE organization_id = v_org_id AND organization_address = '+919330483304';
  FOR v_i IN 1..16 LOOP
    INSERT INTO public.conversations (
      id, organization_id, service, organization_address, contact_address, name, status, extra, created_at, updated_at
    ) VALUES (
      ('66666666-6666-4666-8666-6666666666' || lpad(v_i::text, 2, '0'))::uuid,
      v_org_id, 'whatsapp', '+919330483304',
      CASE WHEN v_i = 1 THEN '+919330483304' ELSE '+9190000000' || lpad(v_i::text, 2, '0') END,
      v_pat_names[v_i], 'active',
      jsonb_build_object('last_intent', CASE WHEN v_i % 3 = 0 THEN 'lab_report_uploaded' WHEN v_i % 2 = 0 THEN 'appointment_confirmed' ELSE 'no_show_recovery' END),
      v_now - ((v_i % 20) || ' days')::interval, v_now - ((v_i * 3) || ' hours')::interval
    );

    -- 2 outgoing WhatsApp replies per conversation this month (32 total)
    INSERT INTO public.messages (
      external_id, service, organization_address, contact_address, direction, content, status, timestamp, conversation_id, organization_id, created_at, updated_at
    ) VALUES
      (
        'demo_wamid_a_' || v_i, 'whatsapp', '+919330483304',
        CASE WHEN v_i = 1 THEN '+919330483304' ELSE '+9190000000' || lpad(v_i::text, 2, '0') END,
        'outgoing', jsonb_build_object('version','1','type','text','kind','text','body','Your OPD booking at Arogya Care Polyclinic is confirmed.'),
        jsonb_build_object('sent', v_now - (v_i || ' hours')::interval, 'delivered', v_now - (v_i || ' hours')::interval),
        v_now - ((v_i % 15) || ' days')::interval,
        ('66666666-6666-4666-8666-6666666666' || lpad(v_i::text, 2, '0'))::uuid, v_org_id, v_now, v_now
      ),
      (
        'demo_wamid_b_' || v_i, 'whatsapp', '+919330483304',
        CASE WHEN v_i = 1 THEN '+919330483304' ELSE '+9190000000' || lpad(v_i::text, 2, '0') END,
        'outgoing', jsonb_build_object('version','1','type','text','kind','text','body','Your Care Pass link & pre-visit instructions are ready.'),
        jsonb_build_object('sent', v_now - (v_i || ' hours')::interval, 'read', v_now - (v_i || ' hours')::interval),
        v_now - ((v_i % 12) || ' days')::interval,
        ('66666666-6666-4666-8666-6666666666' || lpad(v_i::text, 2, '0'))::uuid, v_org_id, v_now, v_now
      );
  END LOOP;

  -- 28 WhatsApp Reminders sent this month
  FOR v_i IN 1..28 LOOP
    INSERT INTO public.reminder_events (
      organization_id, appointment_id, event_type, scheduled_for, channel, recipient, status, attempts, sent_at, delivered_at, created_at, updated_at
    ) VALUES (
      v_org_id,
      ('55555555-5555-4555-8555-5555555555' || lpad(v_i::text, 2, '0'))::uuid,
      CASE WHEN v_i % 2 = 0 THEN 'reminder_2h' ELSE 'reminder_24h' END,
      v_now - ((v_i % 22) || ' days')::interval,
      'whatsapp',
      CASE WHEN v_i = 1 THEN '+919330483304' ELSE '+9190000000' || lpad(v_i::text, 2, '0') END,
      'sent', 1,
      v_now - ((v_i % 22) || ' days')::interval,
      v_now - ((v_i % 22) || ' days')::interval,
      v_now, v_now
    );
  END LOOP;

  -- 13. Smart Blood Reports + 2nd-Report Sparklines (Rajeshwari + Siddharth)
  DELETE FROM public.patient_doctor_messages WHERE organization_id = v_org_id AND document_id IN (v_doc_r1, v_doc_r2);
  DELETE FROM public.patient_lab_observations WHERE organization_id = v_org_id AND document_id IN (v_doc_r1, v_doc_r2);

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
          'abnormal_count', 4,
          'critical_flag', false,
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
          'abnormal_count', 5,
          'critical_flag', true,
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
    )
  ON CONFLICT (id) DO UPDATE
    SET reviewed_by = EXCLUDED.reviewed_by, reviewed_at = EXCLUDED.reviewed_at, doctor_verified_at = EXCLUDED.doctor_verified_at,
        parsed_summary = EXCLUDED.parsed_summary, ocr_status = 'completed', created_at = EXCLUDED.created_at;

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

  -- 14. Alarms, Emergency Escalation & Quick Analysis Notifications
  DELETE FROM public.app_notifications WHERE organization_id = v_org_id AND entity_id IN (v_doc_r2, v_appt_cancelled, v_appt_rajeshwari);
  INSERT INTO public.app_notifications (
    organization_id, recipient_user_id, notification_type, priority, title, body, href, entity_type, entity_id, escalation_level
  ) VALUES
    (
      v_org_id, v_doc_user_id, 'system', 'high',
      'Lab Report Ready: Rajeshwari Devi (Creatinine 2.02 ↑)',
      '2nd-report sparklines computed (+26% Creatinine shift). Tap to review & send calm Care Pass summary.',
      '/app/contacts?patient=' || v_pat_rajeshwari || '&tab=summary', 'patient_document', v_doc_r2, 1
    ),
    (
      v_org_id, v_owner_id, 'serious_action', 'critical',
      'CRITICAL: Voice 108 Emergency Escalation (+919000000005)',
      'Maya Voice AI detected severe chest discomfort & escalated to emergency protocol.',
      '/app/agents', 'voice_call_emergency', v_appt_rajeshwari, 3
    ),
    (
      v_org_id, v_owner_id, 'task_assigned', 'normal',
      'No-Show Recovery Ready: 4:00 PM Slot Cancelled',
      '4 waitlisted patients queued for WhatsApp + Voice AI backfill.',
      '/app/appointments', 'demo_recovery', v_appt_cancelled, 0
    );

  -- 15. Audio MoM Scribe Encounter + Digital Rx (Rajeshwari Devi)
  INSERT INTO public.patient_encounters (
    id, organization_id, patient_id, appointment_id, encounter_type, occurred_at,
    diagnosis, clinical_note, treatment_plan, follow_up_at, follow_up_status,
    mom_summary, transcript_text, transcript_duration_sec, share_mom_with_patient,
    created_by, created_at, updated_at
  ) VALUES (
    '88888888-8888-4888-8888-888888888801',
    v_org_id, v_pat_rajeshwari, v_appt_rajeshwari, 'consultation', v_now - interval '1 hour',
    'T2DM, Hypertension, Mild Renal Drift (Creatinine 2.02)',
    'Patient reports mild evening fatigue. Sugar improved (HbA1c 6.5%), Creatinine rose +26% vs 90 days ago.',
    'Continue Metformin/Amlodipine under supervision; order Urine R/M + eGFR; avoid NSAIDs; review in 7 days.',
    v_now + interval '7 days', 'scheduled',
    jsonb_build_object(
      'chief_complaint', 'Evening fatigue and 3-month renal/metabolic lab review',
      'clinical_reasoning', 'HbA1c improved from 6.9% to 6.5%, while serum creatinine rose +26% (1.60 to 2.02 mg/dL) with Hb 9.7 g/dL.',
      'verbal_advice_lifestyle', jsonb_build_array(
        'Walk 15 minutes after dinner to steady post-meal sugar and triglycerides.',
        'Pair rice or roti with extra dal, paneer, or green sabzi.',
        'Stay hydrated as advised and avoid over-the-counter painkillers.'
      ),
      'warning_signs_explained', jsonb_build_array(
        'Swelling in feet or ankles, reduced urine output, or sudden breathlessness',
        'Persistent dizziness or severe weakness'
      ),
      'follow_up_plan', 'Complete Urine R/M & eGFR and return for OPD review in 7 days.',
      'suggested_follow_up_days', 7,
      'follow_up_case_type', 'lab_review',
      'patient_spoken_language', 'en',
      'recommended_tests', jsonb_build_array(
        jsonb_build_object('test_name', 'Urine Routine & Microscopy', 'prep_days_before_visit', 1, 'prep_note', 'Morning mid-stream sample'),
        jsonb_build_object('test_name', 'eGFR & Serum Electrolytes', 'prep_days_before_visit', 1, 'prep_note', 'Normal hydration before blood draw')
      ),
      'vitals_to_monitor', jsonb_build_array('Home Blood Pressure (morning & evening)', 'Fasting Blood Sugar'),
      'sos_condition', 'Contact clinic or visit emergency if swelling, breathlessness, or severe dizziness occurs.',
      'generated_at', to_char(v_now, 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
      'model_used', 'gemini-2.5-flash'
    ),
    'Doctor: Rajeshwari ji, your HbA1c is better at 6.5%, which is encouraging. Your creatinine has drifted up to 2.02, so please avoid painkillers and do a urine routine test before next week.',
    145, true, v_owner_id, v_now, v_now
  )
  ON CONFLICT (id) DO UPDATE
    SET mom_summary = EXCLUDED.mom_summary,
        transcript_text = EXCLUDED.transcript_text,
        follow_up_status = EXCLUDED.follow_up_status,
        updated_at = v_now;

  INSERT INTO public.prescriptions (
    id, organization_id, patient_id, encounter_id, appointment_id, prescription_number,
    issued_at, status, diagnosis, advice, tests_requested, follow_up_at, version, created_by, created_at
  ) VALUES (
    '99999999-9999-4999-8999-999999999901',
    v_org_id, v_pat_rajeshwari, '88888888-8888-4888-8888-888888888801', v_appt_rajeshwari, 'RX-DEMO-2026-001',
    v_now, 'issued',
    'T2DM, Hypertension, Mild Renal Drift',
    'Avoid OTC NSAIDs/painkillers. Walk 15 min post-dinner. Keep hydration steady.',
    'Urine Routine & Microscopy, eGFR, Iron Studies',
    v_now + interval '7 days', 1, v_owner_id, v_now
  )
  ON CONFLICT (id) DO UPDATE
    SET diagnosis = EXCLUDED.diagnosis,
        advice = EXCLUDED.advice,
        tests_requested = EXCLUDED.tests_requested,
        follow_up_at = EXCLUDED.follow_up_at;

  -- 16. Generate Rajeshwari Devi's live Care Pass URL
  v_care_session := public.create_patient_portal_session(v_org_id, '919330483304', NULL, 'all');
  RAISE NOTICE '3-MONTH POLYCLINIC DEMO SEEDED! Care Pass URL=https://synthycon.com/p/%', v_care_session->>'short_code';
END $$;
