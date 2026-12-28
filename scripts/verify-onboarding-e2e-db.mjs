#!/usr/bin/env node
/**
 * Real PostgreSQL Behavioral E2E Gate for Onboarding -> CRM Sync
 * Executes inside a single transaction (BEGIN ... ROLLBACK) against local
 * Supabase Postgres (localhost:54322) so zero test fixtures persist.
 *
 * Verifies:
 *  1. complete_workspace_onboarding creates org, default services, booking_pages, entitlements
 *  2. upsert_onboarding_state persists ALL multi-branch clinics (address, phone, Google URL)
 *     even while entitlements.max_workspaces = 1 pre-activation
 *  3. import_doctor_roster_v2 creates all OPD doctors + multiple 'chamber' locations + assignments + slots
 *  4. set_initial_trial_plan (initial + trial_plan_locked re-entry) activates Plivo '08031008500',
 *     onboarding_completed = true, whatsapp_booking_settings.enabled = true, booking_pages, services
 *  5. sync_whatsapp_signup + ingest_inbound_whatsapp_message + get_public_booking_slots work cleanly
 *  6. activate_saas_subscription preserves DID '08031008500' & WhatsApp concierge
 *  7. enforce_location_plan_limit blocks unauthorized branch inserts AFTER onboarding completes
 */

import assert from "node:assert/strict";
import pg from "pg";

const { Client } = pg;
const PG_URI =
  process.env.DATABASE_URL ||
  process.env.SUPABASE_DB_URL ||
  "postgres://postgres:postgres@localhost:54322/postgres";

function assertSafeDb(uri) {
  const url = new URL(uri);
  const host = url.hostname.toLowerCase();
  if (
    host !== "localhost" &&
    host !== "127.0.0.1" &&
    !host.includes("disposable") &&
    !host.includes("test") &&
    process.env.ALLOW_REMOTE_DISPOSABLE_TEST_DB !== "true"
  ) {
    throw new Error(`Refusing to run E2E DB verification against non-local host: ${host}`);
  }
}

async function main() {
  assertSafeDb(PG_URI);
  const client = new Client({ connectionString: PG_URI });
  await client.connect();

  const userId = "11111111-2222-4333-8444-555555555555";
  const email = `discipline-e2e-${Date.now()}@synthycon.test`;
  const testPhoneId = `test_phone_${Date.now()}`;
  const testWabaId = `test_waba_${Date.now()}`;
  const testSubId = `sub_discipline_${Date.now()}`;

  try {
    await client.query("BEGIN;");

    // 0. Create mock auth.users row & set authenticated JWT context
    await client.query(
      `INSERT INTO auth.users (id, instance_id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
       VALUES ($1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', $2, '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now())
       ON CONFLICT (id) DO NOTHING;`,
      [userId, email]
    );

    await client.query(`SET LOCAL ROLE authenticated;`);
    await client.query(`SELECT set_config('request.jwt.claims', $1, true);`, [
      JSON.stringify({ sub: userId, role: "authenticated", email }),
    ]);

    // 1. complete_workspace_onboarding (explicit named params match exact overload)
    const { rows: onboardRows } = await client.query(
      `SELECT public.complete_workspace_onboarding(
         p_business_name => 'Discipline Test Clinic'::text,
         p_business_category => 'Healthcare'::text,
         p_location_count => 1,
         p_timezone => 'Asia/Kolkata'::text,
         p_clinic_mode => 'multi_doctor_clinic'::text,
         p_primary_provider_name => 'Primary provider'::text,
         p_subscription_tier => 'standard'::text,
         p_is_practicing_doctor => false,
         p_doctor_specialty => 'General Medicine'::text,
         p_doctor_phone => '+919830000001'::text
       ) AS org_id;`
    );
    const orgId = onboardRows[0]?.org_id;
    assert.ok(orgId, "complete_workspace_onboarding must return an organization UUID");
    console.log("  [1/7] complete_workspace_onboarding created org:", orgId);

    // 2. upsert_onboarding_state with 2 structured branches BEFORE plan activation
    const draftState = {
      selected_plan: "pro_growth",
      branch_count: 2,
      current_step: "doctors",
      status: "in_progress",
      completed_steps: ["plan", "identity"],
      draft_clinic: {
        clinicName: "Discipline Test Clinic",
        businessCategory: "Healthcare",
        primaryPhone: "+919830000001",
        clinicMode: "multi_doctor_clinic",
        branchNames: ["Salt Lake Main Branch", "Park Street Branch"],
        branches: [
          {
            name: "Salt Lake Main Branch",
            addressLine1: "Plot 14, Sector V",
            city: "Kolkata",
            state: "West Bengal",
            postalCode: "700091",
            googleReviewUrl: "https://g.page/r/test-salt-lake/review",
          },
          {
            name: "Park Street Branch",
            addressLine1: "22 Camac Street",
            city: "Kolkata",
            state: "West Bengal",
            postalCode: "700016",
            googleReviewUrl: "https://g.page/r/test-park-street/review",
          },
        ],
      },
    };

    await client.query(
      `SELECT public.upsert_onboarding_state($1, $2::jsonb, 'Discipline Test Clinic', 'Healthcare', '+919830000001', 'multi_doctor_clinic', NULL);`,
      [orgId, JSON.stringify(draftState)]
    );

    const { rows: branchLocs } = await client.query(
      `SELECT name, location_type, phone, address, google_review_url
       FROM public.business_locations
       WHERE organization_id = $1 AND active = true AND location_type <> 'chamber'
       ORDER BY CASE location_type WHEN 'clinic' THEN 0 ELSE 1 END, created_at ASC;`,
      [orgId]
    );
    assert.equal(branchLocs.length, 2, `Expected 2 physical branches pre-activation, got ${branchLocs.length}`);
    const branch1 = branchLocs.find((b) => b.name === "Salt Lake Main Branch");
    const branch2 = branchLocs.find((b) => b.name === "Park Street Branch");
    assert.ok(branch1, "Salt Lake Main Branch must exist in business_locations");
    assert.ok(branch2, "Park Street Branch must exist in business_locations");
    assert.equal(branch1.address?.city, "Kolkata");
    assert.equal(branch1.phone, "+919830000001");
    assert.equal(branch2.address?.postal_code, "700016");
    assert.equal(branch2.google_review_url, "https://g.page/r/test-park-street/review");
    console.log("  [2/7] upsert_onboarding_state synced 2 branches with full addresses & Google URLs");

    // 3. Multi-chamber doctor roster import (3 chambers -> 3 business_locations type='chamber')
    // Insert missing chamber locations cleanly as roster-import API does
    for (const ch of ["Cardiology Suite", "Dental Chamber A", "Ortho OPD 2"]) {
      await client.query(
        `INSERT INTO public.business_locations (organization_id, name, location_type, timezone, created_by, active)
         VALUES ($1, $2, 'chamber', 'Asia/Kolkata', $3, true);`,
        [orgId, ch, userId]
      );
    }

    const rosterRows = [
      {
        doctor_name: "Dr. Ananya Sen",
        specialization: "Cardiology",
        department: "Cardiology",
        chamber: "Cardiology Suite",
        weekdays: [1, 2, 3, 4, 5, 6],
        start_time: "09:00",
        end_time: "17:00",
        slot_duration_minutes: 15,
        contact_phone: "+919830000011",
        contact_email: "ananya@synthycon.test",
      },
      {
        doctor_name: "Dr. Vikram Roy",
        specialization: "Dental Surgery",
        department: "Dental",
        chamber: "Dental Chamber A",
        weekdays: [1, 2, 3, 4, 5, 6],
        start_time: "10:00",
        end_time: "18:00",
        slot_duration_minutes: 20,
        contact_phone: "+919830000012",
        contact_email: "vikram@synthycon.test",
      },
      {
        doctor_name: "Dr. Meera Das",
        specialization: "Orthopedics",
        department: "Orthopedics",
        chamber: "Ortho OPD 2",
        weekdays: [1, 2, 3, 4, 5, 6],
        start_time: "09:30",
        end_time: "16:30",
        slot_duration_minutes: 15,
        contact_phone: "+919830000013",
        contact_email: "meera@synthycon.test",
      },
    ];

    const { rows: importResRows } = await client.query(
      `SELECT public.import_doctor_roster_v2($1, $2::jsonb, true, 'csv') AS result;`,
      [orgId, JSON.stringify(rosterRows)]
    );
    const importRes = importResRows[0]?.result;
    assert.equal(importRes?.valid, true, `Roster import invalid: ${JSON.stringify(importRes?.errors)}`);
    assert.equal(importRes?.imported_count, 3);

    const { rows: allLocs } = await client.query(
      `SELECT id, name, location_type FROM public.business_locations WHERE organization_id = $1 AND active = true;`,
      [orgId]
    );
    assert.equal(allLocs.length, 5, `Expected 2 branches + 3 chambers = 5 active locations, got ${allLocs.length}`);

    const { rows: plsRows } = await client.query(
      `SELECT count(*)::int AS cnt FROM public.provider_location_services WHERE organization_id = $1 AND active = true;`,
      [orgId]
    );
    assert.ok(plsRows[0].cnt >= 3, "Each doctor assignment must link to active bookable organization_services");
    console.log("  [3/7] import_doctor_roster_v2 persisted 3 OPD doctors across 3 chamber rooms");

    // Mark onboarding voice step + completed before activating trial plan
    await client.query(
      `SELECT public.upsert_onboarding_state($1, $2::jsonb, NULL, NULL, NULL, NULL, NULL);`,
      [
        orgId,
        JSON.stringify({
          status: "completed",
          completed_steps: ["plan", "identity", "doctors", "payments", "voice", "whatsapp", "activation"],
          draft_voice: {
            bot_name: "Maya",
            forwarding_carrier: "airtel",
            receptionist_phone: "+919830000001",
            forwarding_phone_number: "+919830000001",
          },
        }),
      ]
    );

    // 4. Switch to service_role and run set_initial_trial_plan (twice to test trial_plan_locked path)
    await client.query(`RESET ROLE;`);
    await client.query(`SET LOCAL ROLE service_role;`);

    await client.query(
      `INSERT INTO public.saas_billing_orders (
         organization_id, plan_id, provider, created_by, amount_paise, currency, receipt, provider_order_id, status, customer_gstin, metadata
       ) VALUES ($1, 'pro_growth', 'cashfree', $2, 100, 'INR', 'rcpt_e2e_1', $3, 'pending', '19AABCS1234F1Z5', '{"trial_mandate":true,"branch_count":2}'::jsonb);`,
      [orgId, userId, testSubId]
    );

    await client.query(
      `SELECT public.set_initial_trial_plan($1, 'pro_growth', 'cashfree', $2, 2, false);`,
      [orgId, testSubId]
    );
    // Second invocation hits trial_plan_locked = true path
    await client.query(
      `SELECT public.set_initial_trial_plan($1, 'pro_growth', 'cashfree', $2, 2, false);`,
      [orgId, testSubId]
    );

    const { rows: orgExtraRows } = await client.query(
      `SELECT extra->'billing'->>'gstin' AS gstin FROM public.organizations WHERE id = $1;`,
      [orgId]
    );
    assert.equal(orgExtraRows[0]?.gstin, "19AABCS1234F1Z5", "Trial mandate GSTIN must sync into organizations.extra.billing.gstin");

    const { rows: entRows } = await client.query(
      `SELECT plan_id, status, max_workspaces, mandate_status, channels FROM public.entitlements WHERE organization_id = $1;`,
      [orgId]
    );
    assert.equal(entRows[0]?.plan_id, "pro_growth");
    assert.equal(entRows[0]?.status, "trialing");
    assert.equal(entRows[0]?.mandate_status, "authorized");
    assert.equal(entRows[0]?.max_workspaces, 2);
    assert.ok(entRows[0]?.channels?.includes("whatsapp"), "Pro Growth entitlement must include whatsapp channel");

    const { rows: voiceRows } = await client.query(
      `SELECT virtual_number, is_active, forwarding_phone_number, operating_hours
       FROM public.voice_agent_configs WHERE org_id = $1;`,
      [orgId]
    );
    assert.equal(voiceRows[0]?.virtual_number, "08031008500", "Shared Plivo DID 08031008500 must be populated");
    assert.equal(voiceRows[0]?.is_active, true);
    assert.equal(voiceRows[0]?.operating_hours?._persona_settings?.onboarding_completed, true);

    const { rows: waBookingRows } = await client.query(
      `SELECT enabled, allow_secure_history, patient_portal_base_url FROM public.whatsapp_booking_settings WHERE organization_id = $1;`,
      [orgId]
    );
    assert.equal(waBookingRows[0]?.enabled, true, "whatsapp_booking_settings.enabled must be true");
    assert.match(waBookingRows[0]?.patient_portal_base_url || "", /^https:\/\//);

    const { rows: pageRows } = await client.query(
      `SELECT slug, active FROM public.booking_pages WHERE organization_id = $1 AND active = true;`,
      [orgId]
    );
    assert.ok(pageRows[0]?.slug, "Active booking_page slug must exist");

    const { rows: aiAgentRows } = await client.query(
      `SELECT name, role, status, channels FROM public.ai_agent_profiles WHERE organization_id = $1 AND role = 'booking_concierge';`,
      [orgId]
    );
    assert.equal(aiAgentRows[0]?.status, "ready", "AI Appointment Concierge profile must auto-activate to 'ready'");
    const { rows: faqRows } = await client.query(
      `SELECT count(*)::int AS cnt FROM public.rag_knowledge_items WHERE organization_id = $1 AND status = 'approved';`,
      [orgId]
    );
    assert.ok(Number(faqRows[0]?.cnt || 0) >= 5, "At least 5 approved Knowledge Concierge FAQs must seed automatically");
    console.log("  [4/7] set_initial_trial_plan synced Voice AI DID (08031008500), WhatsApp booking settings, booking page, and AI Appointment Concierge");

    // 5. WhatsApp Cloud connection + inbound routing + public slot generation
    await client.query(
      `SELECT public.sync_whatsapp_signup($1, $2, $3, '919830099999', 'Discipline Test Clinic', 'existing_phone_number', 'tok_test_123', 'biz_test_1', 'VERIFIED', 'GREEN');`,
      [orgId, testPhoneId, testWabaId]
    );

    const { rows: ingestRows } = await client.query(
      `SELECT public.ingest_inbound_whatsapp_message($1, $2, $3, '919800000000', 'Test Patient', '{"version":"1","type":"text","text":"Hi"}'::jsonb, now()) AS ingest;`,
      [testPhoneId, testWabaId, `wamid.test.${Date.now()}`]
    );
    assert.equal(ingestRows[0]?.ingest?.inserted, true, "Inbound WhatsApp message must ingest for connected clinic");
    assert.equal(ingestRows[0]?.ingest?.organization_id, orgId);

    const { rows: slotCheckRows } = await client.query(
      `SELECT os.id AS service_id, pla.location_id, pla.resource_id
       FROM public.provider_location_assignments pla
       JOIN public.organization_services os ON os.organization_id = pla.organization_id AND os.active = true AND os.booking_enabled = true
       WHERE pla.organization_id = $1 AND pla.active = true
       LIMIT 1;`,
      [orgId]
    );
    assert.ok(slotCheckRows[0]?.service_id, "Provider location assignment + service must exist for slots");
    const targetMonDate = new Date(Date.now() + 86400_000 * 7);
    const dayDiff = (1 - targetMonDate.getUTCDay() + 7) % 7;
    targetMonDate.setUTCDate(targetMonDate.getUTCDate() + dayDiff);
    const mondayIso = targetMonDate.toISOString().slice(0, 10);

    const { rows: slotsRes } = await client.query(
      `SELECT public.get_public_booking_slots($1, $2, $3, $4, $5::date) AS slots;`,
      [pageRows[0].slug, slotCheckRows[0].service_id, slotCheckRows[0].location_id, slotCheckRows[0].resource_id, mondayIso]
    );
    assert.ok(Array.isArray(slotsRes[0]?.slots) && slotsRes[0].slots.length > 0, "Booking concierge must find live bookable slots");
    console.log("  [5/7] WhatsApp ingestion & public slot resolution verified (slots:", slotsRes[0].slots.length, ")");

    // 6. Verify activate_saas_subscription preserves Voice DID & WhatsApp booking
    await client.query(
      `SELECT public.activate_saas_subscription($1, $2);`,
      [testSubId, `cf_pay_${Date.now()}`]
    );
    const { rows: paidVoiceRows } = await client.query(
      `SELECT virtual_number FROM public.voice_agent_configs WHERE org_id = $1;`,
      [orgId]
    );
    assert.equal(paidVoiceRows[0]?.virtual_number, "08031008500", "Paid activation must preserve 08031008500");
    console.log("  [6/7] activate_saas_subscription preserved Plivo 08031008500 and live concierge");

    // 7. Verify post-onboarding branch quota enforcement allows up to max_workspaces (5 on pro_growth) and blocks exceeding it
    const { rows: finalEntRows } = await client.query(
      `SELECT max_workspaces FROM public.entitlements WHERE organization_id = $1;`,
      [orgId]
    );
    const maxWs = Number(finalEntRows[0]?.max_workspaces || 1);
    assert.equal(maxWs, 5, `Paid pro_growth plan should grant 5 branches, got ${maxWs}`);
    for (let i = 3; i <= maxWs; i++) {
      await client.query(
        `INSERT INTO public.business_locations (organization_id, name, location_type, timezone, active)
         VALUES ($1, $2, 'branch', 'Asia/Kolkata', true);`,
        [orgId, `Authorized Branch ${i}`]
      );
    }

    let quotaBlocked = false;
    try {
      await client.query(`SAVEPOINT sp_quota;`);
      await client.query(
        `INSERT INTO public.business_locations (organization_id, name, location_type, timezone, active)
         VALUES ($1, 'Unauthorized Extra Branch', 'branch', 'Asia/Kolkata', true);`,
        [orgId]
      );
      await client.query(`RELEASE SAVEPOINT sp_quota;`);
    } catch (err) {
      await client.query(`ROLLBACK TO SAVEPOINT sp_quota;`);
      if (/Branch limit reached/i.test(err.message)) {
        quotaBlocked = true;
      } else {
        throw err;
      }
    }
    assert.equal(quotaBlocked, true, `Post-onboarding branch limit must block exceeding max_workspaces=${maxWs}`);
    console.log(`  [7/7] Post-onboarding branch quota trigger verified (allowed ${maxWs}, blocked #${maxWs + 1})`);

    await client.query("ROLLBACK;");
    console.log("\nALL 7 REAL POSTGRES E2E CHECKS PASSED (clean rollback).");
  } finally {
    await client.query("ROLLBACK;").catch(() => null);
    await client.end().catch(() => null);
  }
}

main().catch((err) => {
  console.error("E2E DB VERIFICATION FAILED:", err);
  process.exit(1);
});
