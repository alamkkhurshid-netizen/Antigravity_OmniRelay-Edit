import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  evaluateCollectArrivePlan,
  type OfflineCollectionMethod,
} from "../lib/appointments/collect-arrive";

test("evaluateCollectArrivePlan: reception collects cash/UPI and marks arrived as two separate flags", () => {
  const res = evaluateCollectArrivePlan({
    appointmentStatus: "confirmed",
    paymentStatus: "pay_at_clinic",
    paymentMode: "pay_at_clinic",
    collectionMethod: "cash",
    actorRole: "member",
    isAssignedDoctor: false,
    isSoloDoctorOptIn: false,
  });
  assert.equal(res.allowed, true);
  assert.equal(res.reason, "ok_mark_arrived_and_collect");
  assert.equal(res.shouldMarkArrived, true);
  assert.equal(res.shouldRecordOfflinePayment, true);
  assert.equal(res.methodToRecord, "cash");
});

test("evaluateCollectArrivePlan: never double-charges already paid visit", () => {
  const res = evaluateCollectArrivePlan({
    appointmentStatus: "confirmed",
    paymentStatus: "paid",
    paymentMode: "online",
    collectionMethod: "upi",
    actorRole: "member",
    isAssignedDoctor: false,
    isSoloDoctorOptIn: false,
  });
  assert.equal(res.allowed, true);
  assert.equal(res.reason, "already_paid_mark_arrived_only");
  assert.equal(res.shouldMarkArrived, true);
  assert.equal(res.shouldRecordOfflinePayment, false);
  assert.equal(res.methodToRecord, null);
});

test("evaluateCollectArrivePlan: blocks all pending/gateway/non-collectible offline states", () => {
  const gatewayPairs: Array<[string, string | null]> = [
    ["pending", "full_online"],
    ["pending", "deposit_online"],
    ["pending", "online_and_offline"],
    ["pending", "upi"],
    ["pending", "razorpay"],
    ["payment_pending", "cashfree"],
    ["awaiting_payment", "direct_byo"],
    ["pending_payment", "platform_split"],
    ["created", "direct_upi"],
    ["authorized", "direct_upi"],
    ["payment_pending", null],
    ["pending", null],
  ];
  for (const [paymentStatus, paymentMode] of gatewayPairs) {
    const res = evaluateCollectArrivePlan({
      appointmentStatus: "confirmed",
      paymentStatus,
      paymentMode,
      collectionMethod: "cash",
      actorRole: "member",
      isAssignedDoctor: false,
      isSoloDoctorOptIn: false,
    });
    assert.equal(res.allowed, false, `Should block ${paymentStatus}/${paymentMode}`);
    assert.equal(res.reason, "online_payment_pending_requires_gateway");
    assert.equal(res.shouldRecordOfflinePayment, false);
  }

  for (const badPay of ["partially_paid", "refund_pending", "refunded", ""]) {
    const res = evaluateCollectArrivePlan({
      appointmentStatus: "confirmed",
      paymentStatus: badPay,
      paymentMode: "pay_at_clinic",
      collectionMethod: "cash",
      actorRole: "member",
      isAssignedDoctor: false,
      isSoloDoctorOptIn: false,
    });
    assert.equal(res.allowed, false, `Should block non-collectible status: ${badPay}`);
    assert.equal(res.reason, "payment_status_not_collectible_offline");
  }

  // Real DB default: payment_status='not_required' means pay-at-clinic (prepayment not required).
  const realPayAtClinic = evaluateCollectArrivePlan({
    appointmentStatus: "confirmed",
    paymentStatus: "not_required",
    paymentMode: null,
    feePaise: 50000,
    collectionMethod: "cash",
    actorRole: "member",
    isAssignedDoctor: false,
    isSoloDoctorOptIn: false,
  });
  assert.equal(realPayAtClinic.allowed, true);
  assert.equal(realPayAtClinic.reason, "ok_mark_arrived_and_collect");
  assert.equal(realPayAtClinic.shouldRecordOfflinePayment, true);

  const freeVisit = evaluateCollectArrivePlan({
    appointmentStatus: "confirmed",
    paymentStatus: "not_required",
    paymentMode: null,
    feePaise: 0,
    collectionMethod: "cash",
    actorRole: "member",
    isAssignedDoctor: false,
    isSoloDoctorOptIn: false,
  });
  assert.equal(freeVisit.allowed, true);
  assert.equal(freeVisit.reason, "free_visit_mark_arrived_only");
  assert.equal(freeVisit.shouldRecordOfflinePayment, false);
});

test("evaluateCollectArrivePlan: blocks doctor collection unless solo-doctor opt-in is enabled (even with member row)", () => {
  const doctorWithMemberFlag = evaluateCollectArrivePlan({
    appointmentStatus: "confirmed",
    paymentStatus: "pay_at_clinic",
    paymentMode: "pay_at_clinic",
    collectionMethod: "upi",
    actorRole: "member",
    isReceptionOrClinicStaff: false,
    isAssignedDoctor: true,
    isSoloDoctorOptIn: false,
  });
  assert.equal(doctorWithMemberFlag.allowed, false);
  assert.equal(doctorWithMemberFlag.reason, "collection_not_permitted");

  const allowed = evaluateCollectArrivePlan({
    appointmentStatus: "confirmed",
    paymentStatus: "pay_at_clinic",
    paymentMode: "pay_at_clinic",
    collectionMethod: "upi",
    actorRole: null,
    isAssignedDoctor: true,
    isSoloDoctorOptIn: true,
  });
  assert.equal(allowed.allowed, true);
  assert.equal(allowed.reason, "ok_mark_arrived_and_collect");
  assert.equal(allowed.methodToRecord, "upi");

  const arrivalOnly = evaluateCollectArrivePlan({
    appointmentStatus: "confirmed",
    paymentStatus: "pay_at_clinic",
    paymentMode: "pay_at_clinic",
    collectionMethod: "none",
    actorRole: null,
    isAssignedDoctor: true,
    isSoloDoctorOptIn: false,
  });
  assert.equal(arrivalOnly.allowed, true);
  assert.equal(arrivalOnly.shouldMarkArrived, true);
  assert.equal(arrivalOnly.shouldRecordOfflinePayment, false);
});

test("evaluateCollectArrivePlan: rejects rescheduling_required, pending, completed, invalid method, and unassigned actors", () => {
  for (const status of ["rescheduling_required", "pending", "completed", "cancelled"]) {
    const res = evaluateCollectArrivePlan({
      appointmentStatus: status,
      paymentStatus: "pay_at_clinic",
      paymentMode: "pay_at_clinic",
      collectionMethod: "cash",
      actorRole: "owner",
      isAssignedDoctor: false,
      isSoloDoctorOptIn: false,
    });
    assert.equal(res.allowed, false, `Should reject status ${status}`);
    assert.equal(res.reason, "appointment_not_arrivable");
  }

  const badMethod = evaluateCollectArrivePlan({
    appointmentStatus: "confirmed",
    paymentStatus: "pay_at_clinic",
    paymentMode: "pay_at_clinic",
    collectionMethod: "card" as unknown as OfflineCollectionMethod,
    actorRole: "member",
    isAssignedDoctor: false,
    isSoloDoctorOptIn: false,
  });
  assert.equal(badMethod.allowed, false);
  assert.equal(badMethod.reason, "invalid_collection_method");

  const unassigned = evaluateCollectArrivePlan({
    appointmentStatus: "confirmed",
    paymentStatus: "pay_at_clinic",
    paymentMode: "pay_at_clinic",
    collectionMethod: "none",
    actorRole: null,
    isAssignedDoctor: false,
    isSoloDoctorOptIn: true,
  });
  assert.equal(unassigned.allowed, false);
  assert.equal(unassigned.reason, "invalid_actor");
});

test("Wave 4 source hygiene & security: server consent check, encounterScopeKey, slice isolation, zero Sparkles/Bot/em-dash", () => {
  const files = [
    "components/encounters/consultation-voice-recorder.tsx",
    "lib/appointments/collect-arrive.ts",
  ];
  for (const rel of files) {
    const content = readFileSync(path.join(process.cwd(), rel), "utf8");
    assert.doesNotMatch(content, /\bSparkles\b|\bBot\b/, `Forbidden icon in ${rel}`);
    assert.doesNotMatch(content, /\u2014/, `Em-dash found in ${rel}`);
  }

  const recorderSrc = readFileSync(
    path.join(process.cwd(), "components/encounters/consultation-voice-recorder.tsx"),
    "utf8"
  );
  assert.match(recorderSrc, /const \[consentConfirmed, setConsentConfirmed\] = useState\(false\)/);
  assert.match(recorderSrc, /abortAndDetachRecorder/);
  assert.match(recorderSrc, /rec\.ondataavailable = null;/);
  assert.match(recorderSrc, /rec\.onstop = null;/);
  assert.match(recorderSrc, /const sliceChunks: Blob\[\] = \[\];/);
  assert.match(recorderSrc, /capturedGen === sliceGenRef\.current/);
  assert.match(recorderSrc, /fd\.append\("consentConfirmed", "true"\)/);
  assert.match(recorderSrc, /if \(!mountedRef\.current \|\| scopeKeyRef\.current !== capturedScope \|\| !consentConfirmedRef\.current\)/);
  assert.match(recorderSrc, /if \(statusRef\.current !== "idle"\)/);

  const apiSrc = readFileSync(
    path.join(process.cwd(), "app/api/encounters/transcribe-chunk/route.ts"),
    "utf8"
  );
  assert.match(apiSrc, /formData\?\.get\("consentConfirmed"\) !== "true"/);

  const dirSrc = readFileSync(
    path.join(process.cwd(), "app/app/contacts/patient-directory.tsx"),
    "utf8"
  );
  assert.match(dirSrc, /encounterScopeKey=\{active\.id\}/);
});
