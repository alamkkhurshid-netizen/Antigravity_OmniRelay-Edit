import assert from "node:assert/strict";
import fs from "node:fs";
import nodePath from "node:path";
import test from "node:test";
import {
  generateDaySlots,
  filterAvailableSlots,
  buildVoiceAvailabilitySpeech,
} from "../lib/voice/availability.ts";

const ROOT = process.cwd();

test("Voice availability blocks schedule exceptions and includes delay/leave live notices", () => {
  const slots = generateDaySlots("2026-12-27", 10, 13, 30);
  assert.equal(slots.length, 6);

  // Block entire morning window 10:00-13:00 IST as emergency leave
  const blockedAll = filterAvailableSlots(
    slots,
    [
      {
        starts_at: "2026-12-27T10:00:00+05:30",
        ends_at: "2026-12-27T13:00:00+05:30",
      },
    ],
    "doc-1",
    "Sen"
  );
  assert.equal(
    blockedAll.every((s) => s.available === false),
    true
  );

  const leaveSpeech = buildVoiceAvailabilitySpeech("Sen", "2026-12-27", blockedAll, {
    blockedReason: "emergency hospital round",
  });
  assert.match(leaveSpeech, /unavailable/i);
  assert.match(leaveSpeech, /emergency hospital round/);

  // Partial booking with active OPD delay notice
  const openSlots = filterAvailableSlots(
    slots,
    [
      {
        starts_at: "2026-12-27T10:00:00+05:30",
        ends_at: "2026-12-27T10:30:00+05:30",
      },
    ],
    "doc-1",
    "Sen"
  );
  const delaySpeech = buildVoiceAvailabilitySpeech("Sen", "2026-12-27", openSlots, {
    delayMinutes: 30,
    delayReason: "urgent clinical case",
  });
  assert.match(delaySpeech, /30 minutes behind schedule/i);
  assert.match(delaySpeech, /10:30 AM/);
});

test("Quick Actions RBAC, dual-mode single_owner vs multi_specialty, walk-in no-overlap status, and 24h fallback are wired", () => {
  const migrationSql = fs.readFileSync(
    nodePath.join(ROOT, "supabase/migrations/20261226180000_quick_actions_and_live_queue.sql"),
    "utf8"
  );
  assert.match(migrationSql, /CREATE TABLE IF NOT EXISTS public\.live_queue_state/);
  assert.match(migrationSql, /CREATE TABLE IF NOT EXISTS public\.quick_action_runs/);
  assert.match(migrationSql, /'opd_delay_notice'/);
  assert.match(migrationSql, /'queue_turn_alert'/);

  const engineSrc = fs.readFileSync(nodePath.join(ROOT, "lib/quick-actions/engine.ts"), "utf8");
  assert.match(engineSrc, /DOCTOR_ALLOWED_ACTIONS/);
  assert.match(engineSrc, /single_owner/);
  assert.match(engineSrc, /multi_specialty/);
  assert.match(engineSrc, /hasActive24hWhatsappWindow/);
  assert.match(engineSrc, /sendSessionTextWhatsApp/);
  assert.match(engineSrc, /omnirelay_emergency_notice/);
  assert.match(engineSrc, /status:\s*"arrived"/);
  // Visiting doctor isolation check blocks substitute_doctor / clinic_closure / health_camp
  const allowedMatch = engineSrc.match(
    /export const DOCTOR_ALLOWED_ACTIONS = new Set<QuickActionType>\(\[([\s\S]*?)\]\);/
  );
  assert.ok(allowedMatch, "DOCTOR_ALLOWED_ACTIONS definition should exist");
  const doctorSetBlock = allowedMatch[1];
  assert.equal(doctorSetBlock.includes('"clinic_closure"'), false, "Visiting doctors must not be permitted clinic_closure");
  assert.equal(doctorSetBlock.includes('"substitute_doctor"'), false, "Visiting doctors must not be permitted substitute_doctor");
  assert.equal(doctorSetBlock.includes('"health_camp"'), false, "Visiting doctors must not be permitted health_camp");

  const routeSrc = fs.readFileSync(nodePath.join(ROOT, "app/api/quick-actions/route.ts"), "utf8");
  assert.match(routeSrc, /isVisitingDoctorOnly/);
  assert.match(routeSrc, /runQuickAction/);

  const navSrc = fs.readFileSync(nodePath.join(ROOT, "components/app-shell/nav-config.ts"), "utf8");
  assert.match(navSrc, /"\/app\/quick-actions"/);
  assert.match(navSrc, /"Quick actions"/);

  assert.equal(fs.existsSync(nodePath.join(ROOT, "app/app/quick-actions/page.tsx")), true);
  assert.equal(
    fs.existsSync(nodePath.join(ROOT, "components/quick-actions/quick-actions-workspace.tsx")),
    true
  );
});
