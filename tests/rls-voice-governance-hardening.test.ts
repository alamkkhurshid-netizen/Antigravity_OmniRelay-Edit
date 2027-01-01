/**
 * RED -> GREEN Regression Test — Gate 2 C1 (CRITICAL RLS Fixes)
 *
 * Contract:
 *   Trigger:  Migration 20270101120000_fix_voice_configs_and_governance_rls.sql runs.
 *   Expected:
 *     - Drops stale permissive "Users can manage their organization voice config" (USING true)
 *       on public.voice_agent_configs.
 *     - Drops stale anon SELECT "Voice engine can resolve active configs by virtual number"
 *       on public.voice_agent_configs (VM uses SUPABASE_SERVICE_ROLE_KEY=SET).
 *     - Recreates "Admins can view the queue for dashboard monitoring" on public.ai_governance_queue
 *       scoped strictly to private.is_platform_operator() = true.
 *   Fallback: Expand-only policy hardening; existing admin/member policies remain intact.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const migPath = path.resolve(
  "supabase/migrations/20270101120000_fix_voice_configs_and_governance_rls.sql"
);
assert.ok(
  fs.existsSync(migPath),
  "RED: Migration 20270101120000_fix_voice_configs_and_governance_rls.sql does not exist yet"
);

const sql = fs.readFileSync(migPath, "utf8");
assert.match(
  sql,
  /DROP\s+POLICY\s+IF\s+EXISTS\s+"Users can manage their organization voice config"\s+ON\s+public\.voice_agent_configs/i,
  "Must drop rogue USING(true) policy on voice_agent_configs"
);
assert.match(
  sql,
  /DROP\s+POLICY\s+IF\s+EXISTS\s+"Voice engine can resolve active configs by virtual number"\s+ON\s+public\.voice_agent_configs/i,
  "Must drop anon SELECT policy on voice_agent_configs"
);
assert.match(
  sql,
  /DROP\s+POLICY\s+IF\s+EXISTS\s+"Admins can view the queue for dashboard monitoring"\s+ON\s+public\.ai_governance_queue/i,
  "Must drop overly broad ai_governance_queue SELECT policy"
);
assert.match(
  sql,
  /private\.is_platform_operator\(\)/i,
  "Must restrict ai_governance_queue SELECT to private.is_platform_operator()"
);

console.log("PASS: Gate 2 C1 live RLS hardening migration verified");
