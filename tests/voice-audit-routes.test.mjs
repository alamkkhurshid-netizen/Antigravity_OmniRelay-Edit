import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("Task 3: Voice Audit Routes, Scanner-Safe Approval & Digest Invariants", () => {
  const clinicAuditRoute = readFileSync(new URL("../app/api/voice/audit/route.ts", import.meta.url), "utf8");
  const approveApi = readFileSync(new URL("../app/api/voice/audit/approve/route.ts", import.meta.url), "utf8");
  const approvePage = readFileSync(new URL("../app/voice-audit/approve/page.tsx", import.meta.url), "utf8");
  const oemAuditApi = readFileSync(new URL("../app/api/oem/voice-audit/route.ts", import.meta.url), "utf8");
  const cronApi = readFileSync(new URL("../app/api/cron/voice-audit/route.ts", import.meta.url), "utf8");

  // Clinic RBAC
  assert.match(clinicAuditRoute, /role !== "owner" && role !== "admin" && clinicRole !== "doctor"/);
  assert.match(clinicAuditRoute, /rollbackVoiceAuditSuggestion/);

  // Scanner-safe GET vs POST
  const getSection = approveApi.split("export async function POST")[0];
  assert.doesNotMatch(getSection, /applyVoiceAuditSuggestion\s*\(/);
  assert.match(approveApi.split("export async function POST")[1], /applyVoiceAuditSuggestion\s*\(/);
  assert.match(approvePage, /Confirm & Push Live Now/);

  // OEM operator check & audit trail
  assert.match(oemAuditApi, /is_oem_operator/);
  assert.match(oemAuditApi, /voice_global_rule_deployed/);

  // Cron protected by CRON_SECRET
  assert.match(cronApi, /timingSafeTokenEqual/);
});
