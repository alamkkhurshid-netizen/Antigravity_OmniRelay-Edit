import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

test("collect-arrive API uses real public.audit_logs, price override, null-fee block, deposit guard & hardened CAS", () => {
  const src = readFileSync(
    path.join(process.cwd(), "app/api/appointments/collect-arrive/route.ts"),
    "utf8"
  );
  assert.match(src, /from\("audit_logs"\)/);
  assert.match(src, /actor_id: user\.id/);
  assert.doesNotMatch(src, /from\("activity_logs"\)/);
  assert.match(src, /from\("provider_location_assignments"\)/);
  assert.match(src, /from\("provider_location_services"\)/);
  assert.match(src, /deposit_paid_balance_due/);
  assert.match(src, /fee_not_configured/);
  assert.match(src, /from\("organizations"\)\s*\.select\("extra"\)/);
  assert.match(src, /\.is\("metadata->>offline_receipt", null\)/);
  assert.doesNotMatch(src, /metadata->offline_receipt/);
  assert.match(src, /rawBody && typeof rawBody === "object"/);
  assert.match(src, /createAdminClient\(\)/);
  assert.doesNotMatch(src, /body\.amountPaise|body\.feePaise|body\.isSoloDoctorOptIn/);
  assert.doesNotMatch(src, /\bSparkles\b|\bBot\b|\u2014/);
  // Step 1 payment CAS must also verify status='confirmed'
  const payCasIdx = src.indexOf('payment_status: "paid"');
  const payCasSlice = src.slice(payCasIdx, payCasIdx + 350);
  assert.match(payCasSlice, /\.eq\("status", "confirmed"\)/);
});

test("CollectArriveSheet enforces focus trap, busyRef Escape guard, submittingRef, disabled fieldset & partial refresh", () => {
  const src = readFileSync(
    path.join(process.cwd(), "components/appointments/collect-arrive-sheet.tsx"),
    "utf8"
  );
  assert.match(src, /role="dialog"/);
  assert.match(src, /aria-modal="true"/);
  assert.match(src, /closeBtnRef\.current\?\.focus\(\)/);
  assert.match(src, /ev\.key === "Tab"/);
  assert.match(src, /if \(!busyRef\.current\) onCloseRef\.current\(\)/);
  assert.match(src, /submittingRef\.current/);
  assert.match(src, /<fieldset disabled=\{busy \|\| loadingFee\}/);
  assert.match(src, /if \(paymentRecorded \|\| arrivalUpdated\)/);
  assert.match(src, /two separate records/i);
  assert.doesNotMatch(src, /\bSparkles\b|\bBot\b|\u2014/);
});

test("ConsultationVoiceRecorder cleans up duplicate unmount effect and guards getUserMedia catch", () => {
  const src = readFileSync(
    path.join(process.cwd(), "components/encounters/consultation-voice-recorder.tsx"),
    "utf8"
  );
  const abortCalls = (src.match(/abortAndDetachRecorder\(\);/g) ?? []).length;
  assert.equal(abortCalls, 2);
  assert.match(src, /catch \{\s*if \(mountedRef\.current && scopeKeyRef\.current === capturedScope\)/);
});
