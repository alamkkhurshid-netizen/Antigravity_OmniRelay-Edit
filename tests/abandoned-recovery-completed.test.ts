/**
 * RED -> GREEN Regression Test — Incident Tape d5279b58 (2027-01-01 12:14 PM IST)
 *
 * Contract:
 *   Trigger:  runAbandonedBookingRecovery() scans Stage 1/2 whatsapp_booking_sessions,
 *             Stage 3 voice_call_logs, or Stage 4 slot_backfill_offers.
 *   Expected: Any appointment in pending, payment_pending, confirmed, arrived,
 *             in_consultation, or completed marks the session/dropoff recovered
 *             (stage 3) and sends NO WhatsApp nudge or outbound voice call.
 *             DB query errors on appointment or opt-out checks fail closed.
 *   Fallback: On DB error, skip the row without dispatching.
 */
import assert from "node:assert/strict";
import { runAbandonedBookingRecovery } from "../lib/whatsapp/abandoned-recovery";

type Row = Record<string, any>;

function createFakeAdmin(opts: {
  session?: Row | null;
  recentAppt?: Row | null;
  recentApptError?: { message: string } | null;
  optOut?: Row | null;
  optOutError?: { message: string } | null;
  voiceCallLog?: Row | null;
  backfillOffer?: Row | null;
}) {
  const updates: Array<{ table: string; payload: Row; id?: string }> = [];
  const queriedStatuses: Array<{ table: string; statuses: string[] }> = [];

  const admin = {
    from(table: string) {
      const filters: Array<{ col: string; val: any; op: string }> = [];
      let pendingUpdate: Row | null = null;
      const chain: any = {
        select() { return chain; },
        insert(payload: Row) {
          updates.push({ table, payload: { __insert: true, ...payload } });
          return Promise.resolve({ data: null, error: null });
        },
        update(payload: Row) {
          pendingUpdate = payload;
          return chain;
        },
        eq(col: string, val: any) { filters.push({ col, val, op: "eq" }); return chain; },
        neq(col: string, val: any) { filters.push({ col, val, op: "neq" }); return chain; },
        is(col: string, val: any) { filters.push({ col, val, op: "is" }); return chain; },
        in(col: string, val: any) {
          filters.push({ col, val, op: "in" });
          if (table === "appointments" && col === "status") {
            queriedStatuses.push({ table, statuses: [...val] });
          }
          return chain;
        },
        ilike(col: string, val: any) { filters.push({ col, val, op: "ilike" }); return chain; },
        gte(col: string, val: any) { filters.push({ col, val, op: "gte" }); return chain; },
        lte(col: string, val: any) { filters.push({ col, val, op: "lte" }); return chain; },
        order() { return chain; },
        limit() { return chain; },
        maybeSingle() {
          if (pendingUpdate) {
            const idFilter = filters.find((f) => f.col === "id")?.val;
            updates.push({ table, payload: pendingUpdate, id: idFilter });
            return Promise.resolve({ data: { id: idFilter ?? "claimed-id" }, error: null });
          }
          if (table === "appointments") {
            if (opts.recentApptError) return Promise.resolve({ data: null, error: opts.recentApptError });
            const statusFilter = filters.find((f) => f.col === "status")?.val as string[] | undefined;
            if (opts.recentAppt && (!statusFilter || statusFilter.includes(opts.recentAppt.status))) {
              return Promise.resolve({ data: opts.recentAppt, error: null });
            }
            return Promise.resolve({ data: null, error: null });
          }
          if (table === "communication_opt_outs") {
            if (opts.optOutError) return Promise.resolve({ data: null, error: opts.optOutError });
            return Promise.resolve({ data: opts.optOut ?? null, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        then(resolve: any, reject: any) {
          if (pendingUpdate) {
            const idFilter = filters.find((f) => f.col === "id")?.val;
            updates.push({ table, payload: pendingUpdate, id: idFilter });
            return Promise.resolve({ data: null, error: null }).then(resolve, reject);
          }
          if (table === "whatsapp_booking_sessions") {
            const stageFilter = filters.find((f) => f.col === "abandoned_followup_stage")?.val;
            const match = opts.session && opts.session.abandoned_followup_stage === stageFilter ? [opts.session] : [];
            return Promise.resolve({ data: match, error: null }).then(resolve, reject);
          }
          if (table === "voice_call_logs") {
            return Promise.resolve({ data: opts.voiceCallLog ? [opts.voiceCallLog] : [], error: null }).then(resolve, reject);
          }
          if (table === "slot_backfill_offers") {
            return Promise.resolve({ data: opts.backfillOffer ? [opts.backfillOffer] : [], error: null }).then(resolve, reject);
          }
          return Promise.resolve({ data: [], error: null }).then(resolve, reject);
        },
      };
      return chain;
    },
  };
  return { admin: admin as any, updates, queriedStatuses };
}

async function run() {
  // Stub global fetch so NO live HTTP calls are ever made (Rule 5.1)
  const fetchCalls: string[] = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (url: any) => {
    fetchCalls.push(String(url));
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }) as typeof fetch;

  // Deterministic clock: 2027-01-01 12:14 IST (06:44 UTC, inside TRAI window)
  const OrigDate = Date;
  const fixedMs = OrigDate.parse("2027-01-01T06:44:00.000Z");
  class FakeDate extends OrigDate {
    constructor(...args: any[]) {
      if (args.length === 0) super(fixedMs);
      else super(...(args as [any]));
    }
    static now() { return fixedMs; }
  }
  (globalThis as any).Date = FakeDate;

  process.env.ENABLE_ABANDONED_VOICE_CALL = "true";
  process.env.VOICE_ENGINE_URL = "https://voice.test.invalid";
  process.env.VOICE_ENGINE_API_KEY = "test-placeholder-key";

  try {
    // 1. Incident d5279b58: Stage 2 session where patient ALREADY completed appointment
    {
      fetchCalls.length = 0;
      const { admin, updates, queriedStatuses } = createFakeAdmin({
        session: {
          id: "d5279b58-7692-404b-b079-7bb87feecfb2",
          organization_id: "d1da681d-5054-4814-a7d8-2c8c45334e94",
          conversation_id: "conv-1",
          state: "department",
          context: {},
          abandoned_followup_stage: 1,
          abandoned_followup_at: "2026-12-31T15:42:14.779Z",
          updated_at: "2026-12-31T15:25:41.960Z",
          conversation: { contact_address: "919681582626" },
        },
        recentAppt: { id: "9f067bf6-3440-4edb-a610-42fe7e35238d", status: "completed" },
      });
      const summary = await runAbandonedBookingRecovery(admin);
      assert.equal(
        summary.stage2_voice_queued,
        0,
        "RED: Stage 2 must NOT dial a patient with a completed appointment"
      );
      assert.equal(fetchCalls.length, 0, "RED: No outbound voice fetch should occur");
      assert.ok(
        updates.some((u) => u.table === "whatsapp_booking_sessions" && u.payload.abandoned_followup_stage === 3 && u.payload.abandoned_recovered_at),
        "RED: Session must be marked stage=3 with abandoned_recovered_at"
      );
      assert.ok(
        queriedStatuses.some((q) => q.statuses.includes("completed") && q.statuses.includes("in_consultation")),
        "RED: Appointment status check must include 'completed' and 'in_consultation'"
      );
      console.log("PASS 1: Stage 2 ignores completed appointment (incident d5279b58)");
    }

    // 2. Stage 2 opt-out DB error must FAIL CLOSED (must NOT dial)
    {
      fetchCalls.length = 0;
      const { admin } = createFakeAdmin({
        session: {
          id: "sess-opterr",
          organization_id: "d1da681d-5054-4814-a7d8-2c8c45334e94",
          conversation_id: "conv-2",
          state: "department",
          context: {},
          abandoned_followup_stage: 1,
          abandoned_followup_at: "2026-12-31T15:42:14.779Z",
          updated_at: "2026-12-31T15:25:41.960Z",
          conversation: { contact_address: "919000000001" },
        },
        recentAppt: null,
        optOutError: { message: "simulated DB error" },
      });
      const summary = await runAbandonedBookingRecovery(admin);
      assert.equal(summary.stage2_voice_queued, 0, "RED: Opt-out DB error must fail closed (no call)");
      assert.equal(fetchCalls.length, 0, "RED: No outbound voice fetch on opt-out DB error");
      console.log("PASS 2: Stage 2 opt-out DB error fails closed");
    }

    // 3. Stage 2 recentAppt DB error must FAIL CLOSED (must NOT dial)
    {
      fetchCalls.length = 0;
      const { admin } = createFakeAdmin({
        session: {
          id: "sess-appterr",
          organization_id: "d1da681d-5054-4814-a7d8-2c8c45334e94",
          conversation_id: "conv-3",
          state: "department",
          context: {},
          abandoned_followup_stage: 1,
          abandoned_followup_at: "2026-12-31T15:42:14.779Z",
          updated_at: "2026-12-31T15:25:41.960Z",
          conversation: { contact_address: "919000000002" },
        },
        recentApptError: { message: "simulated appointment lookup failure" },
      });
      const summary = await runAbandonedBookingRecovery(admin);
      assert.equal(summary.stage2_voice_queued, 0, "RED: Appointment lookup error must fail closed");
      assert.equal(fetchCalls.length, 0, "RED: No outbound voice fetch on appointment lookup error");
      console.log("PASS 3: Stage 2 appointment lookup error fails closed");
    }

    // 4. Stage 1 opt-out / appointment status list includes completed & in_consultation
    {
      fetchCalls.length = 0;
      const { admin, updates, queriedStatuses } = createFakeAdmin({
        session: {
          id: "sess-stage1-inconsult",
          organization_id: "d1da681d-5054-4814-a7d8-2c8c45334e94",
          conversation_id: "conv-4",
          state: "department",
          context: {},
          abandoned_followup_stage: 0,
          updated_at: "2027-01-01T06:00:00.000Z",
          conversation: { contact_address: "919000000003" },
          organization: { name: "Test Clinic" },
        },
        recentAppt: { id: "appt-inconsult", status: "in_consultation" },
      });
      const summary = await runAbandonedBookingRecovery(admin);
      assert.equal(summary.stage1_skipped_booked, 1, "RED: Stage 1 must skip in_consultation bookings");
      assert.equal(summary.stage1_wa_sent, 0, "RED: Stage 1 must NOT send WA nudge");
      assert.ok(queriedStatuses.some((q) => q.statuses.includes("in_consultation") && q.statuses.includes("completed")));
      assert.ok(updates.some((u) => u.payload.abandoned_followup_stage === 3));
      console.log("PASS 4: Stage 1 skips in_consultation & completed appointments");
    }

    // 5. Stage 3 voice dropoff skips completed appointments
    {
      fetchCalls.length = 0;
      const { admin, updates } = createFakeAdmin({
        voiceCallLog: {
          id: "vc-1",
          org_id: "d1da681d-5054-4814-a7d8-2c8c45334e94",
          contact_phone: "919000000004",
          created_at: "2027-01-01T04:00:00.000Z",
          dropoff_recovery_stage: 1,
          dropoff_wa_sent_at: "2027-01-01T04:20:00.000Z",
        },
        recentAppt: { id: "appt-done", status: "completed" },
      });
      const summary = await runAbandonedBookingRecovery(admin);
      assert.equal(summary.voice_dropoff_voice_queued, 0, "RED: Stage 3 must NOT call completed appointment");
      assert.equal(fetchCalls.length, 0);
      assert.ok(updates.some((u) => u.table === "voice_call_logs" && u.payload.dropoff_recovery_stage === 3));
      console.log("PASS 5: Stage 3 skips completed appointments");
    }

    console.log("ALL 5 ABANDONED RECOVERY TESTS PASSED");
  } finally {
    globalThis.fetch = origFetch;
    (globalThis as any).Date = OrigDate;
  }
}

run().catch((err) => {
  console.error("TEST FAILED:", err.message);
  process.exit(1);
});
