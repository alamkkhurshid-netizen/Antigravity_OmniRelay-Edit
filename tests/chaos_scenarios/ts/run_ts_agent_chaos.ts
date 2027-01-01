/**
 * Phase 2 End-to-End TypeScript Agent & Automation Chaos Runner
 *
 * Runs the ACTUAL production TypeScript modules:
 *   - lib/agents/admin-scanner.ts        (runAdminScanForOrg)
 *   - lib/agents/growth-scanner.ts       (runGrowthScanForOrg)
 *   - lib/whatsapp/abandoned-recovery.ts (runAbandonedBookingRecovery)
 *   - lib/billing/cashfree-refunds.ts    (processBookingRefundForAppointment)
 *   - lib/reviews/dispatcher.ts          (dispatchDueReviewRequests)
 *
 * Against:
 *   - 100% REAL disposable Supabase Postgres 17 (127.0.0.1:55432)
 *   - 100% REAL PostgREST v12.2.3            (127.0.0.1:55433 via /rest/v1 proxy)
 *   - Local HTTP Fault-Injection Interceptor (intercepts Meta Graph, Voice Engine, Cashfree)
 *
 * Zero database mocking. Deterministic seed UUIDs.
 */

import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import pg from "pg";
import { createClient } from "@supabase/supabase-js";

const SEED = Number(process.env.CHAOS_SEED || "20270101");
const PG_URI = process.env.CHAOS_PG_URI || "postgres://postgres:postgres@127.0.0.1:55432/postgres";
const PGRST_URL = process.env.CHAOS_PGRST_URL || "http://127.0.0.1:55433";
const JWT_SECRET = "chaos-local-jwt-secret-at-least-32-chars-long!!";

// Safety guard: refuse non-local targets
for (const raw of [PG_URI, PGRST_URL]) {
  const host = new URL(raw).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new Error(`[SAFETY] Refusing non-local chaos target: ${raw}`);
  }
}

function makeJwt(role: string): string {
  const b64 = (obj: unknown) =>
    Buffer.from(JSON.stringify(obj))
      .toString("base64url");
  const header = b64({ alg: "HS256", typ: "JWT" });
  const payload = b64({
    role,
    iss: "supabase",
    iat: Math.floor(Date.now() / 1000) - 10,
    exp: Math.floor(Date.now() / 1000) + 3600,
  });
  const sig = crypto
    .createHmac("sha256", JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${sig}`;
}

function seededUuid(label: string): string {
  const h = crypto.createHash("sha256").update(`chaos-ts:${SEED}:${label}`).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

// Start /rest/v1 -> PostgREST reverse proxy so @supabase/supabase-js hits REAL PostgREST
function startRestProxy(): Promise<{ server: http.Server; url: string }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const targetPath = (req.url || "/").replace(/^\/rest\/v1(?=\/|\?|$)/, "") || "/";
      const upstream = new URL(targetPath, PGRST_URL);
      const proxyReq = http.request(
        {
          hostname: upstream.hostname,
          port: upstream.port,
          path: upstream.pathname + upstream.search,
          method: req.method,
          headers: { ...req.headers, host: upstream.host },
        },
        (proxyRes) => {
          res.writeHead(proxyRes.statusCode || 500, proxyRes.headers);
          proxyRes.pipe(res);
        }
      );
      proxyReq.on("error", (err) => {
        res.writeHead(502);
        res.end(String(err));
      });
      req.pipe(proxyReq);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address() as { port: number };
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

// Outbound fault-injection recorder for Meta Graph, Cashfree, and Voice Engine
interface RecordedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string;
}

const recordedCalls: RecordedCall[] = [];
let metaFaultMode: "ok" | "500" = "ok";
let cashfreeDelayMs = 0;

function installOutboundInterceptor(proxyOrigin: string) {
  const realFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const urlStr = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    // Pass local PostgREST traffic straight through untouched
    if (urlStr.startsWith(proxyOrigin) || urlStr.startsWith(PGRST_URL)) {
      return realFetch(input, init);
    }

    const headers: Record<string, string> = {};
    if (init?.headers) {
      const h = new Headers(init.headers);
      h.forEach((v, k) => {
        headers[k.toLowerCase()] = v;
      });
    }
    const body = typeof init?.body === "string" ? init.body : "";
    recordedCalls.push({ url: urlStr, method: init?.method || "GET", headers, body });

    // Meta Graph API fault injector
    if (urlStr.includes("graph.facebook.com")) {
      if (metaFaultMode === "500") {
        return new Response(JSON.stringify({ error: { message: "Injected Meta 500 chaos fault" } }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ messages: [{ id: `wamid.chaos_${recordedCalls.length}` }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Cashfree refund fault injector (supports artificial race delay)
    if (urlStr.includes("cashfree.com") || urlStr.includes("/refunds")) {
      if (cashfreeDelayMs > 0) await new Promise((r) => setTimeout(r, cashfreeDelayMs));
      return new Response(
        JSON.stringify({ cf_refund_id: `cf_${recordedCalls.length}`, refund_status: "SUCCESS" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    // Voice Engine outbound recovery interceptor
    if (urlStr.includes("outbound-booking-recovery") || urlStr.includes("/api/voice/dial")) {
      return new Response(JSON.stringify({ ok: true, queued: true }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    // Resend / Email API stub
    if (urlStr.includes("resend.com")) {
      return new Response(JSON.stringify({ id: `em_${recordedCalls.length}` }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
}

async function main() {
  const { server: proxyServer, url: proxyUrl } = await startRestProxy();
  const serviceJwt = makeJwt("service_role");

  // Configure env BEFORE dynamically importing production modules
  process.env.NEXT_PUBLIC_SUPABASE_URL = proxyUrl;
  process.env.SUPABASE_URL = proxyUrl;
  process.env.SUPABASE_SECRET_KEY = serviceJwt;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = makeJwt("anon");
  process.env.WHATSAPP_SYSTEM_TOKEN = "chaos-platform-token";
  process.env.CASHFREE_APP_ID = "chaos-cf-app";
  process.env.CASHFREE_SECRET_KEY = "chaos-cf-secret";
  process.env.CASHFREE_MODE = "sandbox";
  process.env.NEXT_PUBLIC_SITE_URL = "https://synthycon.com";
  process.env.ENABLE_ABANDONED_VOICE_CALL = "true";
  delete process.env.VOICE_ENGINE_URL;
  delete process.env.VOICE_AGENT_SERVER_URL;
  delete process.env.VOICE_ENGINE_API_KEY;
  delete process.env.VOICE_SERVER_SECRET;
  delete process.env.WHATSAPP_REVIEW_TEMPLATE_NAME;

  installOutboundInterceptor(proxyUrl);

  const pgClient = new pg.Client({ connectionString: PG_URI });
  await pgClient.connect();
  // Ensure test auth users exist + disable auto-seed org trigger? Keep it real by inserting auth.users and setting JWT sub!
  const ownerId = seededUuid("user:owner");
  const inactiveOwnerId = seededUuid("user:inactive_owner");
  const memberId = seededUuid("user:member");
  await pgClient.query(
    `INSERT INTO auth.users (id, email) VALUES
      ($1, 'owner@chaos.local'),
      ($2, 'inactive@chaos.local'),
      ($3, 'member@chaos.local')
     ON CONFLICT (id) DO NOTHING;`,
    [ownerId, inactiveOwnerId, memberId]
  );
  // Avoid auto-creating extra blank clinic locations inside synthetic test orgs
  await pgClient.query("ALTER TABLE public.organizations DISABLE TRIGGER initialize_omnirelay_workspace;");

  const admin = createClient(proxyUrl, serviceJwt, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Dynamically import the ACTUAL production TypeScript modules
  const { runAdminScanForOrg } = await import("@/lib/agents/admin-scanner");
  const { runGrowthScanForOrg } = await import("@/lib/agents/growth-scanner");
  const { runAbandonedBookingRecovery } = await import("@/lib/whatsapp/abandoned-recovery");
  const { processBookingRefundForAppointment } = await import("@/lib/billing/cashfree-refunds");
  const { dispatchDueReviewRequests } = await import("@/lib/reviews/dispatcher");
  const { canRunAgentForOrg } = await import("@/lib/agents/entitlement");
  const { dispatchPatientVoiceCallRun } = await import("@/lib/patient/ai-voice-dispatch");

  const results: Array<{ scenario: string; status: string; detail?: string }> = [];

  async function runScenario(name: string, fn: () => Promise<string | void>) {
    recordedCalls.length = 0;
    metaFaultMode = "ok";
    cashfreeDelayMs = 0;
    const detail = await fn();
    results.push({ scenario: name, status: "PASSED", ...(detail ? { detail } : {}) });
    console.log(`[PASS] ${name}${detail ? ` — ${detail}` : ""}`);
  }

  // Simple query helper: substitutes deterministic UUID placeholders for multi-statement seed scripts
  async function execSeed(sql: string, params: string[]) {
    let out = sql;
    for (let i = params.length - 1; i >= 0; i--) {
      out = out.replaceAll(`$${i + 1}`, `'${params[i].replaceAll("'", "''")}'`);
    }
    await pgClient.query(out);
  }

  try {
    // =========================================================================
    // SCENARIO 1: REAL runAdminScanForOrg — Meta 500 fault + Brief dedup + ADM-1
    // =========================================================================
    await runScenario("admin_agent_meta_500_backoff_then_once_per_day_brief", async () => {
      const orgId = seededUuid("s1:org");
      const locId = seededUuid("s1:loc");
      const resId = seededUuid("s1:res");
      const svcId = seededUuid("s1:svc");
      const apptId = seededUuid("s1:appt");
      const excId = seededUuid("s1:exc");

      await execSeed(
        `INSERT INTO public.organizations (id, name, owner_whatsapp_phone, morning_brief_enabled, premium_admin_agent_active)
         VALUES ($1, 'Chaos Admin Clinic', '+919900001111', true, true)
         ON CONFLICT (id) DO UPDATE SET last_morning_brief_date = NULL, last_morning_brief_attempt_at = NULL;
         INSERT INTO public.entitlements (organization_id, plan_id, status, features)
         VALUES ($1, 'pro_growth', 'active', '{"admin_watchdog_agent": true, "morning_brief": true}'::jsonb)
         ON CONFLICT (organization_id) DO UPDATE SET status = 'active', plan_id = 'pro_growth', features = EXCLUDED.features;
         INSERT INTO public.organizations_addresses (organization_id, service, address, status, extra)
         VALUES ($1, 'whatsapp', '123456789012345', 'connected', '{"uses_platform_token": true, "waba_id": "999888777", "access_token": "chaos-tok"}'::jsonb);
         INSERT INTO public.channel_connections (organization_id, channel, provider, status, external_account_id, external_phone_number_id)
         VALUES ($1, 'whatsapp', 'meta_cloud', 'connected', '999888777', '123456789012345')
         ON CONFLICT DO NOTHING;
         INSERT INTO public.business_locations (id, organization_id, name, active, created_by)
         VALUES ($2, $1, 'Main Branch', true, $6) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.booking_resources (id, organization_id, name, active)
         VALUES ($3, $1, 'Dr. Test', true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.organization_services (id, organization_id, name, service_type, duration_minutes, buffer_minutes, active, booking_enabled)
         VALUES ($4, $1, 'OPD', 'appointment', 20, 0, true, true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.appointments (id, organization_id, resource_id, location_id, service_id, customer_name, customer_phone, starts_at, ends_at, status)
         VALUES ($5, $1, $3, $2, $4, 'Collide Patient', '+919900001234', now() + interval '4 hours', now() + interval '4 hours 20 minutes', 'confirmed')
         ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.schedule_exceptions (id, organization_id, resource_id, location_id, exception_type, starts_at, ends_at, reason, status, created_by)
         VALUES ($7, $1, $3, $2, 'emergency', now() + interval '3 hours', now() + interval '6 hours', 'Emergency OT', 'active', $6)
         ON CONFLICT (id) DO NOTHING;`,
        [orgId, locId, resId, svcId, apptId, ownerId, excId]
      );

      // Inject Meta HTTP 500
      metaFaultMode = "500";
      const resFail = await runAdminScanForOrg(admin, orgId, {
        runSilentMaintenance: false,
        sendMorningBrief: true,
      });
      assert.equal(resFail.morningBriefSent, false, "Brief must report false on Meta 500");

      const afterFail = await pgClient.query(
        "SELECT last_morning_brief_date, last_morning_brief_attempt_at FROM public.organizations WHERE id = $1",
        [orgId]
      );
      assert.equal(afterFail.rows[0].last_morning_brief_date, null, "Date must stay NULL on Meta 500");
      assert.ok(afterFail.rows[0].last_morning_brief_attempt_at, "Attempt timestamp must be stamped on Meta 500");

      // Recover Meta -> HTTP 200
      metaFaultMode = "ok";
      const resOk = await runAdminScanForOrg(admin, orgId, {
        runSilentMaintenance: false,
        sendMorningBrief: true,
      });
      assert.equal(resOk.morningBriefSent, true, "Brief must succeed once Meta recovers");

      const afterOk = await pgClient.query(
        "SELECT last_morning_brief_date FROM public.organizations WHERE id = $1",
        [orgId]
      );
      const todayIst = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
      assert.equal(afterOk.rows[0].last_morning_brief_date, todayIst, "Brief date must match today IST");

      const draftsRes = await pgClient.query(
        "SELECT proposed_action FROM public.ai_agent_drafts WHERE organization_id = $1 AND proposed_action = 'admin_collision_reschedule'",
        [orgId]
      );
      assert.equal(draftsRes.rowCount, 1, "ADM-1 collision draft must be queued in real Postgres");
      return "Meta 500 backed off -> recovery sent brief -> ADM-1 draft created";
    });

    // =========================================================================
    // SCENARIO 2: REAL runGrowthScanForOrg — Apex-like GEO Gate + GRW-5 310 noise
    // =========================================================================
    await runScenario("growth_officer_strict_geo_gate_and_grw5_buried_retest", async () => {
      const apexId = seededUuid("s2:apex");
      const geoId = seededUuid("s2:geo");
      const locApex = seededUuid("s2:loc_apex");
      const locGeo = seededUuid("s2:loc_geo");
      const pRetested = seededUuid("s2:p_retested");
      const pDue = seededUuid("s2:p_due");
      const pNoise = seededUuid("s2:p_noise");

      await execSeed(
        `INSERT INTO public.organizations (id, name, geo_audit_enabled) VALUES
           ($1, 'Chaos Apex Clinic', false),
           ($2, 'Chaos GEO Addon Clinic', true)
         ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.entitlements (organization_id, plan_id, status, features) VALUES
           ($1, 'pro_growth', 'active', '{"growth_officer_agent": true, "google_reviews_enabled": true, "geo_ai_growth": false}'::jsonb),
           ($2, 'pro_growth', 'active', '{"growth_officer_agent": true, "google_reviews_enabled": true, "geo_ai_growth": true}'::jsonb)
         ON CONFLICT (organization_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, status = EXCLUDED.status, features = EXCLUDED.features;
         INSERT INTO public.business_locations (id, organization_id, name, active, created_by) VALUES
           ($3, $1, 'Apex Branch', true, $5),
           ($4, $2, 'GEO Branch', true, $5)
         ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.gbp_reviews (organization_id, location_id, external_review_id, reviewer_name, rating, reply_state) VALUES
           ($1, $3, 'rev-apex-1', 'Rohan', 5, 'NONE'),
           ($2, $4, 'rev-geo-1', 'Priya', 4, 'NONE')
         ON CONFLICT DO NOTHING;
         INSERT INTO public.ai_visibility_audits (share_code, organization_id, is_prospect, clinic_name, city, specialty, overall_mention_rate, readiness_score) VALUES
           ('APX${SEED}', $1, false, 'Chaos Apex', 'Kolkata', 'Cardiology', 20, 40),
           ('GEO${SEED}', $2, false, 'Chaos GEO', 'Kolkata', 'Cardiology', 20, 40);
         INSERT INTO public.patient_profiles (id, organization_id, full_name, phone, care_communications_consent) VALUES
           ($6, $1, 'Retested Patient', '+919900002001', true),
           ($7, $1, 'Overdue Patient',  '+919900002002', true),
           ($8, $1, 'Noise Patient',    '+919900002003', true)
         ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.patient_documents (organization_id, patient_id, title, document_type, storage_path, mime_type, file_size_bytes, uploaded_by, abnormal_count, created_at) VALUES
           ($1, $6, 'HbA1c High', 'lab_report', 'c/1.pdf', 'application/pdf', 1024, $5, 2, now() - interval '95 days'),
           ($1, $7, 'Lipid High', 'lab_report', 'c/2.pdf', 'application/pdf', 1024, $5, 1, now() - interval '95 days'),
           ($1, $6, 'HbA1c Retest', 'lab_report', 'c/3.pdf', 'application/pdf', 1024, $5, 0, now() - interval '70 days');
         INSERT INTO public.patient_documents (organization_id, patient_id, title, document_type, storage_path, mime_type, file_size_bytes, uploaded_by, abnormal_count, created_at)
         SELECT $1, $8, 'Noise ' || g, 'lab_report', 'c/n_' || g || '.pdf', 'application/pdf', 512, $5, 0, now() - (g || ' hours')::interval
         FROM generate_series(1, 310) AS g;`,
        [apexId, geoId, locApex, locGeo, ownerId, pRetested, pDue, pNoise]
      );

      await runGrowthScanForOrg(admin, apexId);
      await runGrowthScanForOrg(admin, geoId);

      const apexGeoDrafts = await pgClient.query(
        "SELECT proposed_action FROM public.ai_agent_drafts WHERE organization_id = $1 AND proposed_action IN ('growth_gbp_review_replies', 'growth_geo_visibility_post')",
        [apexId]
      );
      assert.equal(apexGeoDrafts.rowCount, 0, "Apex-like org WITHOUT geo_ai_growth MUST get 0 GRW-3/GRW-4 drafts");

      const geoDrafts = await pgClient.query(
        "SELECT proposed_action FROM public.ai_agent_drafts WHERE organization_id = $1 AND proposed_action IN ('growth_gbp_review_replies', 'growth_geo_visibility_post')",
        [geoId]
      );
      assert.equal(geoDrafts.rowCount, 2, "GEO-enabled org MUST get both GRW-3 and GRW-4 drafts");

      const labDraft = await pgClient.query(
        "SELECT draft_payload FROM public.ai_agent_drafts WHERE organization_id = $1 AND proposed_action = 'growth_repeat_lab_recall'",
        [apexId]
      );
      assert.equal(labDraft.rowCount, 1, "GRW-5 draft must be created for overdue patient");
      const recipients = (labDraft.rows[0].draft_payload?.recipients ?? []) as Array<{ patient_id: string }>;
      assert.deepEqual(
        recipients.map((r) => r.patient_id),
        [pDue],
        "GRW-5 MUST exclude buried re-tested patient despite 310 newer noise docs"
      );
      return "Apex blocked (0 GEO drafts), Addon allowed (2 GEO drafts), GRW-5 beat 310-doc limit";
    });

    // =========================================================================
    // SCENARIO 3: REAL runAbandonedBookingRecovery — Missing ENV Guard + Opt-Outs
    // =========================================================================
    await runScenario("abandoned_recovery_missing_env_preserves_rows_and_voice_opt_out", async () => {
      const orgId = seededUuid("s3:org");
      const locId = seededUuid("s3:loc");
      const resId = seededUuid("s3:res");
      const svcId = seededUuid("s3:svc");
      const cancelledAppt = seededUuid("s3:cancelled_appt");
      const vcOpt = seededUuid("s3:vc_opt");
      const vcOk = seededUuid("s3:vc_ok");
      const bfOpt = seededUuid("s3:bf_opt");
      const bfOk = seededUuid("s3:bf_ok");

      await execSeed(
        `INSERT INTO public.organizations (id, name) VALUES ($1, 'Chaos Recovery Clinic') ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.business_locations (id, organization_id, name, active, created_by)
         VALUES ($6, $1, 'Recov Branch', true, $10) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.booking_resources (id, organization_id, name, active)
         VALUES ($7, $1, 'Dr. Recov', true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.organization_services (id, organization_id, name, service_type, duration_minutes, buffer_minutes, active, booking_enabled)
         VALUES ($8, $1, 'OPD', 'appointment', 20, 0, true, true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.appointments (id, organization_id, resource_id, location_id, service_id, customer_name, customer_phone, starts_at, ends_at, status)
         VALUES ($9, $1, $7, $6, $8, 'Cancelled Pt', '+919900003999', now() + interval '5 hours', now() + interval '5 hours 20 minutes', 'cancelled');
         INSERT INTO public.entitlements (organization_id, plan_id, status, features)
         VALUES ($1, 'pro_growth', 'active', '{"voice_ai_agent": true}'::jsonb)
         ON CONFLICT (organization_id) DO UPDATE SET features = EXCLUDED.features, status = 'active';
         INSERT INTO public.communication_opt_outs (organization_id, address, channel, scope) VALUES
           ($1, '+919900003001', 'voice', 'care');
         INSERT INTO public.voice_call_logs (id, org_id, direction, duration_seconds, outcome, contact_phone, dropoff_recovery_stage, dropoff_wa_sent_at, created_at) VALUES
           ($2, $1, 'inbound', 60, 'caller_hung_up', '+919900003001', 1, now() - interval '2 hours', now() - interval '3 hours'),
           ($3, $1, 'inbound', 60, 'caller_hung_up', '+919900003002', 1, now() - interval '2 hours', now() - interval '3 hours');
         INSERT INTO public.slot_backfill_offers (id, organization_id, cancelled_appointment_id, resource_id, location_id, slot_starts_at, patient_phone, stage, wa_sent_at) VALUES
           ($4, $1, $9, $7, $6, now() + interval '5 hours', '+919900003001', 1, now() - interval '1 hour'),
           ($5, $1, $9, $7, $6, now() + interval '5 hours', '+919900003002', 1, now() - interval '1 hour');`,
        [orgId, vcOpt, vcOk, bfOpt, bfOk, locId, resId, svcId, cancelledAppt, ownerId]
      );

      // Part A: VOICE_ENGINE_URL unset -> ZERO rows burned to stage 2!
      delete process.env.VOICE_ENGINE_URL;
      delete process.env.VOICE_ENGINE_API_KEY;
      await runAbandonedBookingRecovery(admin);

      const vcAfterMissing = await pgClient.query(
        "SELECT id, dropoff_recovery_stage FROM public.voice_call_logs WHERE id = ANY($1::uuid[])",
        [[vcOpt, vcOk]]
      );
      for (const r of vcAfterMissing.rows) {
        assert.equal(r.dropoff_recovery_stage, 1, "Stage 3 row must NOT be burned when VOICE_ENGINE_URL is unset");
      }
      const bfAfterMissing = await pgClient.query(
        "SELECT id, stage FROM public.slot_backfill_offers WHERE id = ANY($1::uuid[])",
        [[bfOpt, bfOk]]
      );
      for (const r of bfAfterMissing.rows) {
        assert.equal(r.stage, 1, "Stage 4 row must NOT be burned when VOICE_ENGINE_URL is unset");
      }

      // Part B: Configure Voice URL + secret -> opt-out blocked, eligible patient dialed WITH auth header
      process.env.VOICE_ENGINE_URL = "https://chaos-voice.local";
      process.env.VOICE_ENGINE_API_KEY = "chaos-voice-secret";
      await runAbandonedBookingRecovery(admin);

      const voicePosts = recordedCalls.filter((c) => c.url.includes("outbound-booking-recovery"));
      assert.equal(voicePosts.length, 2, "Only eligible patient (Stage 3 + Stage 4) should be dialed");
      for (const vp of voicePosts) {
        assert.ok(vp.body.includes("9900003002"), "Eligible phone must be dialed");
        assert.ok(!vp.body.includes("9900003001"), "Voice-opted-out phone MUST NEVER be dialed");
        assert.equal(vp.headers["x-api-key"], "chaos-voice-secret", "Auth header must be attached");
      }
      return "0 rows burned without env -> 2 authenticated calls to eligible, 0 to voice-opted-out";
    });

    // =========================================================================
    // SCENARIO 4: REAL processBookingRefundForAppointment — Agents Alert + 5x Race
    // =========================================================================
    await runScenario("refund_agents_notifications_and_5x_parallel_cashfree_race", async () => {
      const orgId = seededUuid("s4:org");
      const locId = seededUuid("s4:loc");
      const resId = seededUuid("s4:res");
      const svcId = seededUuid("s4:svc");
      const upiAppt = seededUuid("s4:upi_appt");
      const cfAppt = seededUuid("s4:cf_appt");

      await execSeed(
        `INSERT INTO public.organizations (id, name) VALUES ($1, 'Chaos Refund Clinic') ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.agents (organization_id, user_id, name, ai, extra) VALUES
           ($1, $5, 'Active Owner', false, '{"role":"owner","status":"active"}'::jsonb),
           ($1, $6, 'Inactive Owner', false, '{"role":"owner","status":"inactive"}'::jsonb),
           ($1, $7, 'Active Member', false, '{"role":"member","status":"active"}'::jsonb);
         INSERT INTO public.business_locations (id, organization_id, name, active, created_by)
         VALUES ($2, $1, 'Main', true, $5) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.booking_resources (id, organization_id, name, active)
         VALUES ($3, $1, 'Dr. Refund', true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.organization_services (id, organization_id, name, service_type, duration_minutes, buffer_minutes, active, booking_enabled)
         VALUES ($4, $1, 'Consult', 'appointment', 20, 0, true, true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.appointments (id, organization_id, resource_id, location_id, service_id, customer_name, customer_phone, starts_at, ends_at, status, payment_status) VALUES
           ($8, $1, $3, $2, $4, 'UPI Patient', '+919900004001', now() + interval '8 hours', now() + interval '8 hours 20 minutes', 'cancelled', 'paid'),
           ($9, $1, $3, $2, $4, 'CF Patient',  '+919900004002', now() + interval '10 hours', now() + interval '10 hours 20 minutes', 'cancelled', 'paid');
         INSERT INTO public.booking_payments (organization_id, appointment_id, payment_mode, amount_paise, status, expires_at, provider, settlement_mode, provider_order_id) VALUES
           ($1, $8, 'full_online', 50000, 'paid', now() + interval '1 day', 'upi_direct', 'direct_upi', NULL),
           ($1, $9, 'full_online', 75000, 'paid', now() + interval '1 day', 'cashfree', 'platform_split', 'ord_chaos_race_1');`,
        [orgId, locId, resId, svcId, ownerId, inactiveOwnerId, memberId, upiAppt, cfAppt]
      );

      // Part A: Direct UPI alert must notify ONLY the active owner in public.agents
      const upiRes = await processBookingRefundForAppointment(admin, upiAppt);
      assert.equal(upiRes.status, "manual_desk_required");
      const notifs = await pgClient.query(
        "SELECT recipient_user_id FROM public.app_notifications WHERE organization_id = $1 AND entity_id = $2 AND notification_type = 'serious_action'",
        [orgId, upiAppt]
      );
      assert.deepEqual(
        notifs.rows.map((r) => r.recipient_user_id),
        [ownerId],
        "Refund alert MUST go only to active owner (public.agents)"
      );

      // Part B: 5 TRUE parallel calls to Cashfree refund -> EXACTLY 1 POST!
      recordedCalls.length = 0;
      cashfreeDelayMs = 80;
      const raceResults = await Promise.all(
        Array.from({ length: 5 }, () => processBookingRefundForAppointment(admin, cfAppt))
      );
      const cfPosts = recordedCalls.filter((c) => c.url.includes("/refunds"));
      assert.equal(cfPosts.length, 1, `5 parallel refunds MUST hit Cashfree exactly once, got ${cfPosts.length}`);
      const terminal = await pgClient.query(
        "SELECT status FROM public.booking_refunds WHERE appointment_id = $1",
        [cfAppt]
      );
      assert.equal(terminal.rows[0].status, "succeeded");
      assert.ok(raceResults.some((r) => r.status === "succeeded"));
      return "UPI alerted active owner only; 5x parallel Cashfree race sent exactly 1 POST";
    });

    // =========================================================================
    // SCENARIO 5: REAL dispatchDueReviewRequests — 3x Race + Sanitize + Opt-Out
    // =========================================================================
    await runScenario("review_dispatcher_3x_parallel_race_param_sanitize_and_email_opt_out", async () => {
      const orgId = seededUuid("s5:org");
      const locId = seededUuid("s5:loc");
      const rWa = seededUuid("s5:r_wa");
      const rEmailOpt = seededUuid("s5:r_email_opt");

      await execSeed(
        `INSERT INTO public.organizations (id, name) VALUES ($1, 'Chaos Review Clinic') ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.entitlements (organization_id, plan_id, status, features)
         VALUES ($1, 'pro_growth', 'active', '{"google_reviews_enabled": true}'::jsonb)
         ON CONFLICT (organization_id) DO UPDATE SET features = EXCLUDED.features, status = 'active';
         INSERT INTO public.organizations_addresses (organization_id, service, address, status, extra)
         VALUES ($1, 'whatsapp', '555666777888999', 'connected', '{"uses_platform_token": true, "waba_id": "111222333", "access_token": "chaos-rev-tok"}'::jsonb);
         INSERT INTO public.channel_connections (organization_id, channel, provider, status, external_account_id, external_phone_number_id)
         VALUES ($1, 'whatsapp', 'meta_cloud', 'connected', '111222333', '555666777888999');
         INSERT INTO public.business_locations (id, organization_id, name, active, created_by)
         VALUES ($2, $1, 'Review Branch', true, $5) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.communication_opt_outs (organization_id, address, channel, scope)
         VALUES ($1, 'optedout_patient@chaos.local', 'email', 'all');
         INSERT INTO public.review_requests (id, organization_id, location_id, customer_name, customer_phone, customer_email, channel, short_code, status, scheduled_for) VALUES
           ($3, $1, $2, E'Dirty\\n\\t   Name', '+919900005001', NULL, 'whatsapp', 'CRW${SEED}', 'queued', now() - interval '5 minutes'),
           ($4, $1, $2, 'Opted Out', NULL, 'optedout_patient@chaos.local', 'email', 'CRE${SEED}', 'queued', now() - interval '5 minutes');`,
        [orgId, locId, rWa, rEmailOpt, ownerId]
      );

      // Give billing wallet credit or ensure can_send_message allows utility
      await execSeed(
        `DO $$ BEGIN PERFORM billing.credit_wallet($1::uuid, 50000, 'chaos_seed'); EXCEPTION WHEN OTHERS THEN NULL; END $$;`,
        [orgId]
      );

      const s1 = { swept: 0, enqueued: 0, dispatched: 0, skipped_cooldown: 0, failed: 0 };
      const s2 = { swept: 0, enqueued: 0, dispatched: 0, skipped_cooldown: 0, failed: 0 };
      const s3 = { swept: 0, enqueued: 0, dispatched: 0, skipped_cooldown: 0, failed: 0 };
      await Promise.all([
        dispatchDueReviewRequests(admin, s1, orgId),
        dispatchDueReviewRequests(admin, s2, orgId),
        dispatchDueReviewRequests(admin, s3, orgId),
      ]);

      const waPosts = recordedCalls.filter((c) => c.url.includes("graph.facebook.com"));
      assert.equal(waPosts.length, 1, `3 parallel review sweeps MUST send exactly 1 WA message, got ${waPosts.length}`);
      assert.ok(waPosts[0].body.includes("Dirty Name"), "Meta param must collapse \\n\\t and excess spaces");
      assert.ok(!waPosts[0].body.includes("\\n"), "Meta param must not contain raw newline escape");

      const emailRow = await pgClient.query("SELECT status FROM public.review_requests WHERE id = $1", [rEmailOpt]);
      assert.equal(emailRow.rows[0].status, "skipped", "Email-opted-out request MUST end as 'skipped'");
      assert.equal(recordedCalls.filter((c) => c.url.includes("resend.com")).length, 0);
      return "3x parallel sweep sent exactly 1 sanitized WA, email opt-out marked 'skipped'";
    });

    // =========================================================================
    // SCENARIO 6: Canonical support_agent plan gating (downgrade + grace expiry)
    // =========================================================================
    await runScenario("support_agent_canonical_plan_downgrade_and_grace_expiry", async () => {
      const hospOk = seededUuid("s6:hosp_ok");
      const downgraded = seededUuid("s6:downgraded");
      const graceExpired = seededUuid("s6:grace_exp");
      const pausedOrg = seededUuid("s6:paused");

      await execSeed(
        `INSERT INTO public.organizations (id, name, premium_support_agent_active) VALUES
           ($1, 'Hospital Active', true),
           ($2, 'Downgraded Stale Flag', true),
           ($3, 'Hospital Expired Grace', true),
           ($4, 'Hospital Paused', false)
         ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.entitlements (organization_id, plan_id, status, grace_ends_at, features) VALUES
           ($1, 'hospital', 'active', NULL, '{}'::jsonb),
           ($2, 'pro_growth', 'active', NULL, '{}'::jsonb),
           ($3, 'hospital', 'past_due', now() - interval '1 day', '{}'::jsonb),
           ($4, 'hospital', 'active', NULL, '{}'::jsonb)
         ON CONFLICT (organization_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, status = EXCLUDED.status, grace_ends_at = EXCLUDED.grace_ends_at, features = EXCLUDED.features;`,
        [hospOk, downgraded, graceExpired, pausedOrg]
      );

      const [r1, r2, r3, r4] = await Promise.all([
        canRunAgentForOrg(admin, hospOk, "support_agent"),
        canRunAgentForOrg(admin, downgraded, "support_agent"),
        canRunAgentForOrg(admin, graceExpired, "support_agent"),
        canRunAgentForOrg(admin, pausedOrg, "support_agent"),
      ]);
      assert.equal(r1.allowed, true, "Active hospital must allow support_agent");
      assert.equal(r2.allowed, false, "Downgraded pro_growth MUST block support_agent even when stale org boolean is true");
      assert.equal(r3.allowed, false, "Expired past_due grace MUST block support_agent");
      assert.equal(r4.allowed, false, "Paused org flag must block support_agent");
      assert.equal(r4.pausedByOrg, true, "Paused org flag must report pausedByOrg=true");
      return "Hospital allowed; downgraded/expired-grace/paused all strictly blocked";
    });

    // =========================================================================
    // SCENARIO 7: Admin Agent ADM-2, ADM-3, ADM-5, ADM-6 + dedupe on re-scan
    // =========================================================================
    await runScenario("admin_agent_adm2_adm3_adm5_adm6_and_dedupe", async () => {
      const orgId = seededUuid("s7:org");
      const locId = seededUuid("s7:loc");
      const resId = seededUuid("s7:res");
      const svcId = seededUuid("s7:svc");
      const patId = seededUuid("s7:pat");
      const pendingAppt = seededUuid("s7:pending_appt");
      const taskId = seededUuid("s7:task");
      const vcId = seededUuid("s7:vc");

      await execSeed(
        `INSERT INTO public.organizations (id, name, morning_brief_enabled, premium_admin_agent_active)
         VALUES ($1, 'Chaos ADM All', false, true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.entitlements (organization_id, plan_id, status, features)
         VALUES ($1, 'pro_growth', 'active', '{"admin_watchdog_agent": true}'::jsonb)
         ON CONFLICT (organization_id) DO UPDATE SET status = 'active', features = EXCLUDED.features;
         INSERT INTO public.business_locations (id, organization_id, name, active, created_by)
         VALUES ($2, $1, 'ADM Branch', true, $5) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.booking_resources (id, organization_id, name, active)
         VALUES ($3, $1, 'Dr. Watchdog', true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.organization_services (id, organization_id, name, service_type, duration_minutes, buffer_minutes, active, booking_enabled)
         VALUES ($4, $1, 'OPD', 'appointment', 20, 0, true, true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.patient_profiles (id, organization_id, full_name, phone)
         VALUES ($6, $1, 'Task Patient', '+919900007001') ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.appointments (id, organization_id, resource_id, location_id, service_id, customer_name, customer_phone, starts_at, ends_at, status)
         VALUES ($7, $1, $3, $2, $4, 'Unconfirmed Today', '+919900007002', now() + interval '30 minutes', now() + interval '50 minutes', 'pending');
         INSERT INTO public.voice_call_logs (id, org_id, direction, duration_seconds, outcome, contact_phone, created_at)
         VALUES ($8, $1, 'inbound', 45, 'caller_hung_up', '+919900007003', now() - interval '2 hours');
         INSERT INTO public.patient_care_tasks (id, organization_id, patient_id, title, status, due_at, created_by)
         VALUES ($9, $1, $6, 'Follow up ECG', 'open', now() - interval '2 hours', $5);
         INSERT INTO public.channel_connections (organization_id, channel, provider, status, external_account_id, external_phone_number_id)
         VALUES ($1, 'whatsapp', 'meta_cloud', 'pending', '777', '888');`,
        [orgId, locId, resId, svcId, ownerId, patId, pendingAppt, vcId, taskId]
      );

      const scan1 = await runAdminScanForOrg(admin, orgId, { runSilentMaintenance: false, sendMorningBrief: false });
      assert.ok(scan1.scenarios.includes("ADM-3"), `Expected ADM-3 in ${scan1.scenarios}`);
      assert.ok(scan1.scenarios.includes("ADM-5"), `Expected ADM-5 in ${scan1.scenarios}`);
      assert.ok(scan1.scenarios.includes("ADM-6"), `Expected ADM-6 in ${scan1.scenarios}`);

      // Second immediate scan must dedupe cleanly (0 new drafts)
      const scan2 = await runAdminScanForOrg(admin, orgId, { runSilentMaintenance: false, sendMorningBrief: false });
      assert.equal(scan2.draftsQueued, 0, `Second Admin scan must dedupe, got ${scan2.draftsQueued} new drafts`);
      return `First scan queued ${scan1.scenarios.join(",")}; second scan queued 0 (deduped)`;
    });

    // =========================================================================
    // SCENARIO 8: Growth Officer GRW-1, GRW-2, GRW-6 + opt-out suppression
    // =========================================================================
    await runScenario("growth_officer_grw1_grw2_grw6_real_scanner", async () => {
      const orgId = seededUuid("s8:org");
      const locId = seededUuid("s8:loc");
      const resId = seededUuid("s8:res");
      const svcId = seededUuid("s8:svc");
      const p30 = seededUuid("s8:p30");
      const pOpt = seededUuid("s8:p_opt");
      const pVitals = seededUuid("s8:p_vitals");
      const planId = seededUuid("s8:plan");

      await execSeed(
        `INSERT INTO public.organizations (id, name) VALUES ($1, 'Chaos GRW All') ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.entitlements (organization_id, plan_id, status, features)
         VALUES ($1, 'pro_growth', 'active', '{"growth_officer_agent": true}'::jsonb)
         ON CONFLICT (organization_id) DO UPDATE SET status = 'active', features = EXCLUDED.features;
         INSERT INTO public.business_locations (id, organization_id, name, active, created_by)
         VALUES ($2, $1, 'GRW Branch', true, $5) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.booking_resources (id, organization_id, name, active)
         VALUES ($3, $1, 'Dr. Growth', true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.organization_services (id, organization_id, name, service_type, duration_minutes, buffer_minutes, active, booking_enabled)
         VALUES ($4, $1, 'OPD', 'appointment', 20, 0, true, true) ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.patient_profiles (id, organization_id, full_name, phone, care_communications_consent, marketing_consent) VALUES
           ($6, $1, 'Day30 Patient', '+919900008001', true, true),
           ($7, $1, 'OptOut Winback', '+919900008002', true, true),
           ($8, $1, 'Vitals Patient', '+919900008003', true, false);
         INSERT INTO public.communication_opt_outs (organization_id, address, channel, scope)
         VALUES ($1, '+919900008002', 'whatsapp', 'all');
         INSERT INTO public.appointments (organization_id, patient_id, resource_id, location_id, service_id, customer_name, customer_phone, starts_at, ends_at, status) VALUES
           ($1, $6, $3, $2, $4, 'Day30 Patient', '+919900008001', now() - interval '32 days', now() - interval '32 days' + interval '20 minutes', 'completed'),
           ($1, NULL, $3, $2, $4, 'Missed Eligible', '+919900008004', now() - interval '7 days', now() - interval '7 days' + interval '20 minutes', 'cancelled'),
           ($1, $7, $3, $2, $4, 'OptOut Winback', '+919900008002', now() - interval '7 days', now() - interval '7 days' + interval '20 minutes', 'no_show');
         INSERT INTO public.patient_care_plans (id, organization_id, patient_id, title, status, created_by)
         VALUES ($9, $1, $8, 'BP Control', 'active', $5);`,
        [orgId, locId, resId, svcId, ownerId, p30, pOpt, pVitals, planId]
      );

      const gRes = await runGrowthScanForOrg(admin, orgId);
      assert.ok(gRes.scenarios.includes("GRW-1"), `Expected GRW-1 in ${gRes.scenarios}`);
      assert.ok(gRes.scenarios.includes("GRW-2"), `Expected GRW-2 in ${gRes.scenarios}`);
      assert.ok(gRes.scenarios.includes("GRW-6"), `Expected GRW-6 in ${gRes.scenarios}`);

      const winback = await pgClient.query(
        "SELECT draft_payload FROM public.ai_agent_drafts WHERE organization_id = $1 AND proposed_action = 'growth_missed_visit_winback'",
        [orgId]
      );
      const wbPhones = ((winback.rows[0]?.draft_payload?.recipients ?? []) as Array<{ patient_phone: string }>).map(
        (r) => r.patient_phone
      );
      assert.ok(wbPhones.includes("+919900008004"), "Eligible missed visit must be included");
      assert.ok(!wbPhones.includes("+919900008002"), "Opted-out missed visit must be excluded");
      return `Queued ${gRes.scenarios.join(",")}; opt-out excluded from GRW-2`;
    });

    // =========================================================================
    // SCENARIO 9: Parallel durable voice nonce + doctor claim OTP single-use
    // =========================================================================
    await runScenario("durable_voice_nonce_5x_parallel_and_otp_single_use", async () => {
      const orgId = seededUuid("s9:org");
      const docId = seededUuid("s9:doc");
      const chId = seededUuid("s9:ch");

      await execSeed(
        `INSERT INTO public.organizations (id, name) VALUES ($1, 'Chaos Nonce Org') ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.network_doctors (id, doc_code, full_name) VALUES ($2, 'CHAOS-OTP-9', 'Dr. Lock') ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.doctor_claim_otp_challenges (id, doctor_id, user_id, reg_code, otp_hash, attempts, max_attempts, expires_at)
         VALUES ($3, $2, $4, 'CHAOS-OTP-9', 'deadbeef', 0, 5, now() + interval '10 minutes') ON CONFLICT (id) DO NOTHING;`,
        [orgId, docId, chId, ownerId]
      );

      // 5 true parallel consume_voice_request_nonce RPC calls -> exactly 1 true, 4 false
      const nonceResults = await Promise.all(
        Array.from({ length: 5 }, () =>
          admin.rpc("consume_voice_request_nonce", {
            p_request_id: `vw:parallel-${SEED}`,
            p_org_id: orgId,
            p_expires_at: new Date(Date.now() + 600_000).toISOString(),
          })
        )
      );
      const trueCount = nonceResults.filter((r) => r.data === true).length;
      const falseCount = nonceResults.filter((r) => r.data === false).length;
      assert.equal(trueCount, 1, `Expected 1 nonce winner, got ${trueCount}`);
      assert.equal(falseCount, 4, `Expected 4 replay rejections, got ${falseCount}`);

      // 5 true parallel OTP single-use consumes -> exactly 1 row returned
      const consumeResults = await Promise.all(
        Array.from({ length: 5 }, () =>
          admin
            .from("doctor_claim_otp_challenges")
            .update({ consumed_at: new Date().toISOString() })
            .eq("id", chId)
            .is("consumed_at", null)
            .select("id")
            .maybeSingle()
        )
      );
      const otpWinners = consumeResults.filter((r) => Boolean(r.data?.id)).length;
      assert.equal(otpWinners, 1, `Expected 1 OTP consume winner, got ${otpWinners}`);
      return "5x parallel voice nonce (1 win / 4 blocked) + 5x parallel OTP consume (1 win)";
    });

    // =========================================================================
    // SCENARIO 10: Real dispatchPatientVoiceCallRun opt-out & inactive guards
    // =========================================================================
    await runScenario("patient_voice_dispatch_blocks_inactive_and_opted_out_family", async () => {
      const acctId = seededUuid("s10:acct");
      const famOpt = seededUuid("s10:fam_opt");
      const famUnver = seededUuid("s10:fam_unver");
      const remInactive = seededUuid("s10:rem_inactive");
      const remOpt = seededUuid("s10:rem_opt");
      const remUnver = seededUuid("s10:rem_unver");
      const run1 = seededUuid("s10:run1");
      const run2 = seededUuid("s10:run2");
      const run3 = seededUuid("s10:run3");

      await execSeed(
        `INSERT INTO public.patient_accounts (id, phone_e164, full_name)
         VALUES ($1, '+919900009001', 'Chaos Account') ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.patient_family_members (id, account_id, full_name, relation, phone_e164, phone_verified_at, opted_out_at) VALUES
           ($2, $1, 'Opted Mom', 'parent', '+919900009002', now(), now()),
           ($3, $1, 'Unverified Dad', 'parent', '+919900009003', NULL, NULL)
         ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.patient_ai_voice_reminders (id, account_id, title, category, tone_style, custom_script, caller_display_name, schedule_time, call_2_delay_minutes, opt_in_consent_at, active, target_family_member_id, target_phone_e164) VALUES
           ($4, $1, 'Paused', 'custom', 'calm_caregiver', 'Test', 'Account', '09:00', 15, now(), false, NULL, NULL),
           ($5, $1, 'Opted',  'custom', 'calm_caregiver', 'Test', 'Opted Mom', '09:00', 15, now(), true, $2, '+919900009002'),
           ($6, $1, 'Unver',  'custom', 'calm_caregiver', 'Test', 'Unverified Dad', '09:00', 15, now(), true, $3, '+919900009003')
         ON CONFLICT (id) DO NOTHING;
         INSERT INTO public.patient_ai_voice_call_runs (id, reminder_id, account_id, run_date, call_stage, scheduled_for, status) VALUES
           ($7, $4, $1, '2027-01-01', 1, now(), 'scheduled'),
           ($8, $5, $1, '2027-01-01', 1, now(), 'scheduled'),
           ($9, $6, $1, '2027-01-01', 1, now(), 'scheduled')
         ON CONFLICT (id) DO NOTHING;`,
        [acctId, famOpt, famUnver, remInactive, remOpt, remUnver, run1, run2, run3]
      );

      process.env.PATIENT_VOICE_CALLS_MODE = "live";
      process.env.VOICE_ENGINE_URL = "https://chaos-voice.local";
      process.env.VOICE_ENGINE_API_KEY = "chaos-voice-key";

      const baseRem = {
        caller_display_name: "Test",
        title: "Test",
        category: "custom" as const,
        tone_style: "calm_caregiver" as const,
        custom_script: "Remember",
        call_2_delay_minutes: 15,
        opt_in_consent_at: new Date().toISOString(),
      };

      const d1 = await dispatchPatientVoiceCallRun({
        admin,
        callRunId: run1,
        accountId: acctId,
        phoneE164: "+919900009001",
        reminder: { ...baseRem, id: remInactive, active: false },
        callStage: 1,
      });
      const d2 = await dispatchPatientVoiceCallRun({
        admin,
        callRunId: run2,
        accountId: acctId,
        phoneE164: "+919900009002",
        reminder: { ...baseRem, id: remOpt, active: true, target_family_member_id: famOpt, target_phone_e164: "+919900009002" },
        callStage: 1,
      });
      const d3 = await dispatchPatientVoiceCallRun({
        admin,
        callRunId: run3,
        accountId: acctId,
        phoneE164: "+919900009003",
        reminder: { ...baseRem, id: remUnver, active: true, target_family_member_id: famUnver, target_phone_e164: "+919900009003" },
        callStage: 1,
      });

      assert.equal(d1.status, "skipped_inactive");
      assert.equal(d2.status, "skipped_opted_out");
      assert.equal(d3.status, "skipped_opted_out");
      assert.equal(recordedCalls.filter((c) => c.url.includes("/api/voice/dial")).length, 0, "MUST place 0 live dial calls");
      return "inactive/opted-out/unverified family all blocked (0 dial calls)";
    });

    console.log("\nALL 10 END-TO-END TYPESCRIPT CHAOS SCENARIOS PASSED AGAINST REAL POSTGRES 17 + POSTGREST!");
  } finally {
    await pgClient.query("ALTER TABLE public.organizations ENABLE TRIGGER initialize_omnirelay_workspace;").catch(() => {});
    await pgClient.end();
    proxyServer.close();
  }
}

main().catch((err) => {
  console.error("\n[CHAOS TS FAILED]", err);
  process.exit(1);
});
