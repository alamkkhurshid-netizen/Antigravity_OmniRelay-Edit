/**
 * RED -> GREEN Regression Test — Defect A-#10
 *
 * Contract:
 *   Trigger:  processStatusReconciliation() handles Meta sent/delivered status
 *             webhooks or 131042 billing failure events.
 *   Expected: Supabase PostgrestBuilder chains (thenables WITHOUT `.catch()`)
 *             are awaited inside try/catch with `{ error }` checked — never
 *             invoking `.catch()` directly on the builder.
 *   Fallback: Transient RPC/insert errors are logged safely without throwing
 *             TypeError or aborting downstream status reconciliation.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const targetPath = path.resolve("supabase/functions/whatsapp-webhook/index.ts");
const src = fs.readFileSync(targetPath, "utf8");
const lines = src.split(/\r?\n/);

// Extract the two PostgrestBuilder blocks around billing.record_and_deduct & operational_events
const badCalls: string[] = [];
for (let i = 0; i < lines.length; i++) {
  if (/\.catch\s*\(/.test(lines[i])) {
    // Allow .catch() ONLY on genuine Promise methods like .text() / fetch()
    const windowText = lines.slice(Math.max(0, i - 10), i + 1).join("\n");
    if (
      /\.rpc\s*\(|\.from\s*\(|\.insert\s*\(|\.update\s*\(|\.upsert\s*\(|\.delete\s*\(/.test(windowText)
      && !/\.text\s*\(\s*\)\s*\.catch/.test(lines[i])
      && !/\.json\s*\(\s*\)\s*\.catch/.test(lines[i])
    ) {
      badCalls.push(`line ${i + 1}: ${lines[i].trim()}`);
    }
  }
}

assert.equal(
  badCalls.length,
  0,
  `RED: PostgrestBuilder (no .catch method in @supabase/supabase-js) called with .catch():\n${badCalls.join("\n")}`
);

// Also verify the real @supabase/supabase-js builder contract (no .catch on query builder)
import("@supabase/supabase-js").then(({ createClient }) => {
  const dummy = createClient("https://example.supabase.co", "dummy-anon-key");
  const q1: any = dummy.from("operational_events").insert({});
  const q2: any = dummy.schema("billing").rpc("record_and_deduct", {});
  assert.equal(typeof q1.then, "function", "Expected insert builder to be a thenable");
  assert.equal(typeof q1.catch, "undefined", "Expected insert builder to lack .catch");
  assert.equal(typeof q2.then, "function", "Expected rpc builder to be a thenable");
  assert.equal(typeof q2.catch, "undefined", "Expected rpc builder to lack .catch");
  console.log("PASS: No PostgrestBuilder .catch() calls in whatsapp-webhook/index.ts (contract verified on @supabase/supabase-js)");
}).catch((err) => {
  console.error("TEST FAILED:", err.message);
  process.exit(1);
});
