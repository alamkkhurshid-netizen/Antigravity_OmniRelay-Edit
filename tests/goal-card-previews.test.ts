import assert from "node:assert/strict";
import test from "node:test";
import {
  computeBroadcastPreview,
  computeDoctorLeavePreview,
  isWithinCallingWindowIst,
  screenBroadcastNoteForPhi,
  type RawBroadcastPatient,
  type RawLeaveAppointment,
} from "@/lib/copilot/goal-card-previews";

const DOCTORS = [
  { id: "doc-k", name: "Dr. K. Alam" },
  { id: "doc-s", name: "Dr. S. Alam" },
];
const LOCATIONS = [
  { id: "loc-a", name: "Branch A" },
  { id: "loc-b", name: "Branch B" },
];

test("P1 Doctor Leave preview requires explicit date and never defaults silently to today", () => {
  const res = computeDoctorLeavePreview({
    now: new Date("2027-01-02T15:40:00.000Z"), // 21:10 IST
    dateIst: "",
    doctorQuery: "Dr. K. Alam",
    doctors: DOCTORS,
    locations: LOCATIONS,
    appointments: [],
    optOuts: [],
    walletBalancePaise: 50000,
    walletThresholdPaise: 50000,
    hasEmergencyTemplate: true,
  });

  assert.equal(res.status, "needs_date");
  assert.equal(res.dateIst, null);
  assert.equal(res.snapshotHash, null);
});

test("P1 Doctor Leave preview disambiguates multiple matching doctors cleanly", () => {
  const res = computeDoctorLeavePreview({
    now: new Date("2027-01-02T15:40:00.000Z"),
    dateIst: "2027-01-03",
    doctorQuery: "Alam",
    doctors: DOCTORS,
    locations: LOCATIONS,
    appointments: [],
    optOuts: [],
    walletBalancePaise: 50000,
    walletThresholdPaise: 50000,
    hasEmergencyTemplate: true,
  });

  assert.equal(res.status, "ambiguous_doctor");
  assert.equal(res.candidates?.length, 2);
});

test("P1 10-patient synthetic fixture enforces channel union math, prepaid split, untouched branch, and 21:10 IST hold", () => {
  // 10 appointments on 2027-01-03 morning at Branch A for Dr. K. Alam:
  // - p1..p4: eligible for BOTH WA and Voice (4)
  // - p5..p8: eligible for WA only (opted out of Voice) (4) -> WA total = 8
  // - p9: eligible for Voice only (opted out of WA) (1) -> Voice total = 5
  // - p10: opted out of BOTH (needs staff review) (1)
  // => Union reachable = 9 (NOT 13!), needsStaffReview = 1
  // Prepaid: p1, p2, p3 (3 prepaid, 7 pay at clinic)
  // Plus 1 untouched appointment at Branch B afternoon for Dr. K. Alam
  const appointments: RawLeaveAppointment[] = [
    ...Array.from({ length: 10 }, (_, idx) => {
      const n = idx + 1;
      const phone = `98000000${String(n).padStart(2, "0")}`;
      const isPrepaid = n <= 3;
      return {
        id: `appt-${n}`,
        patient_id: `pat-${n}`,
        resource_id: "doc-k",
        location_id: "loc-a",
        customer_phone: phone,
        starts_at: `2027-01-03T0${Math.min(6, Math.floor(idx / 2) + 3)}:${idx % 2 === 0 ? "00" : "30"}:00.000Z`, // 08:30–12:00 IST
        status: "confirmed",
        payment_status: isPrepaid ? "paid" : "unpaid",
        care_communications_consent: true,
        payment: isPrepaid
          ? { payment_mode: "full_online", status: "paid" }
          : { payment_mode: "pay_at_clinic", status: "pending" },
      };
    }),
    // Untouched Branch B afternoon visit
    {
      id: "appt-branch-b",
      patient_id: "pat-b",
      resource_id: "doc-k",
      location_id: "loc-b",
      customer_phone: "9811111111",
      starts_at: "2027-01-03T10:30:00.000Z", // 16:00 IST
      status: "confirmed",
      payment_status: "unpaid",
      care_communications_consent: true,
    },
    // Cancelled visit (excluded)
    {
      id: "appt-cancelled",
      patient_id: "pat-c",
      resource_id: "doc-k",
      location_id: "loc-a",
      customer_phone: "9822222222",
      starts_at: "2027-01-03T04:00:00.000Z",
      status: "cancelled",
      payment_status: "unpaid",
      care_communications_consent: true,
    },
  ];

  const optOuts = [
    // p5..p8 opted out of voice
    { address: "9800000005", channel: "voice", scope: "care" },
    { address: "9800000006", channel: "voice", scope: "all" },
    { address: "9800000007", channel: "voice", scope: "care" },
    { address: "9800000008", channel: "voice", scope: "all" },
    // p9 opted out of whatsapp
    { address: "9800000009", channel: "whatsapp", scope: "care" },
    // p10 opted out of both
    { address: "9800000010", channel: "all", scope: "all" },
  ];

  const res = computeDoctorLeavePreview({
    now: new Date("2027-01-02T15:40:00.000Z"), // 21:10 IST (outside care calling window!)
    dateIst: "2027-01-03",
    shift: "morning",
    locationId: "loc-a",
    doctorQuery: "doc-k",
    channelChoice: "whatsapp_voice",
    doctors: DOCTORS,
    locations: LOCATIONS,
    appointments,
    optOuts,
    walletBalancePaise: 32000, // ₹320 low
    walletThresholdPaise: 50000, // ₹500
    hasEmergencyTemplate: true,
  });

  assert.equal(res.status, "ready");
  assert.equal(res.counts.affectedAppointments, 10);
  assert.equal(res.counts.untouchedSameDayCount, 1);
  assert.equal(res.counts.prepaidCount, 3);
  assert.equal(res.counts.payAtClinicCount, 7);
  assert.equal(res.counts.waEligible, 8);
  assert.equal(res.counts.voiceEligible, 5);
  assert.equal(res.counts.bothEligible, 4);
  assert.equal(res.counts.unionReachable, 9);
  assert.equal(res.counts.needsStaffReview, 1);
  assert.equal(res.voiceMinutesEstimate, 10);
  assert.equal(res.callingWindow.allowed, false);
  assert.match(res.voiceDispatchNote, /08:00 IST/);
  assert.match(res.refundPolicyNote, /free reschedule/i);
  assert.equal(res.walletLowWarning, true);
  assert.ok(res.snapshotHash);

  // Confirm snapshot hash changes if a new booking arrives
  const resWithNewBooking = computeDoctorLeavePreview({
    now: new Date("2027-01-02T15:40:00.000Z"),
    dateIst: "2027-01-03",
    shift: "morning",
    locationId: "loc-a",
    doctorQuery: "doc-k",
    channelChoice: "whatsapp_voice",
    doctors: DOCTORS,
    locations: LOCATIONS,
    appointments: [
      ...appointments,
      {
        id: "appt-11",
        patient_id: "pat-11",
        resource_id: "doc-k",
        location_id: "loc-a",
        customer_phone: "9833333333",
        starts_at: "2027-01-03T05:15:00.000Z",
        status: "confirmed",
        payment_status: "unpaid",
        care_communications_consent: true,
      },
    ],
    optOuts,
    walletBalancePaise: 32000,
    walletThresholdPaise: 50000,
    hasEmergencyTemplate: true,
  });
  assert.notEqual(res.snapshotHash, resWithNewBooking.snapshotHash);
});

test("P1 Doctor Leave preserves per-appointment identity when two siblings share 1 phone", () => {
  const res = computeDoctorLeavePreview({
    now: new Date("2027-01-03T04:00:00.000Z"), // 09:30 IST (open)
    dateIst: "2027-01-03",
    shift: "full_day",
    doctorQuery: "doc-k",
    doctors: DOCTORS,
    locations: LOCATIONS,
    appointments: [
      {
        id: "sib-1",
        patient_id: "child-1",
        resource_id: "doc-k",
        location_id: "loc-a",
        customer_phone: "+91 98765 43210",
        starts_at: "2027-01-03T04:30:00.000Z",
        status: "confirmed",
        payment_status: "unpaid",
        care_communications_consent: true,
      },
      {
        id: "sib-2",
        patient_id: "child-2",
        resource_id: "doc-k",
        location_id: "loc-a",
        customer_phone: "+91 98765 43210",
        starts_at: "2027-01-03T05:00:00.000Z",
        status: "confirmed",
        payment_status: "unpaid",
        care_communications_consent: true,
      },
    ],
    optOuts: [],
    walletBalancePaise: 100000,
    walletThresholdPaise: 50000,
    hasEmergencyTemplate: true,
  });

  assert.equal(res.counts.affectedAppointments, 2);
  assert.equal(res.counts.distinctPatientsCount, 2);
  assert.equal(res.counts.uniquePhonesCount, 1);
  assert.equal(res.counts.sharedPhoneVisitsCount, 2);
  assert.equal(res.callingWindow.allowed, true);
});

test("5-Step Broadcast preview enforces marketing consent, keyword segment, union reach, 10 MB policy, and Zero-PHI screen", () => {
  const patients: RawBroadcastPatient[] = [
    { id: "1", phone: "9900000001", health_concern: "dental cleaning", care_communications_consent: true, marketing_consent: true, last_seen_at: "2026-08-01T00:00:00.000Z" },
    { id: "2", phone: "9900000002", health_concern: "dental crown", care_communications_consent: true, marketing_consent: true, last_seen_at: "2026-12-20T00:00:00.000Z" },
    { id: "3", phone: "9900000003", health_concern: "dental checkup", care_communications_consent: true, marketing_consent: false, last_seen_at: "2026-07-01T00:00:00.000Z" },
    { id: "4", phone: "9900000004", health_concern: "cardiac follow-up", care_communications_consent: true, marketing_consent: true, last_seen_at: "2026-06-01T00:00:00.000Z" },
  ];

  const res = computeBroadcastPreview({
    now: new Date("2027-01-02T15:40:00.000Z"), // 21:10 IST (promo closed!)
    campaignType: "marketing",
    segment: "health",
    keyword: "dental",
    channelChoice: "whatsapp_voice",
    messageNote: "Call +91 9876543210 or email test@example.com for offer",
    patients,
    optOuts: [{ address: "9900000002", channel: "whatsapp", scope: "marketing" }],
    hasApprovedTemplate: false,
  });

  assert.equal(res.counts.matchedSegment, 3); // dental only
  assert.equal(res.counts.missingContactOrConsent, 1); // pat 3 lacks marketing_consent
  assert.equal(res.counts.waEligible, 1); // pat 1 only (pat 2 opted out of WA marketing)
  assert.equal(res.counts.voiceEligible, 2); // pat 1 & pat 2
  assert.equal(res.counts.bothEligible, 1);
  assert.equal(res.counts.unionReachable, 2);
  assert.equal(res.mediaPolicy.maxUploadMb, 10);
  assert.equal(res.callingWindow.allowed, false);
  assert.equal(res.messageNoteHasPhiWarning, true);
  assert.ok(res.phiFindings.length >= 2);
  assert.equal(screenBroadcastNoteForPhi("Winter health camp this Saturday at 10 AM.").length, 0);
});

test("isWithinCallingWindowIst enforces care (08:00-20:30) and promotional (10:00-21:00) bounds", () => {
  // 07:59 IST = 02:29 UTC
  assert.equal(isWithinCallingWindowIst(new Date("2027-01-03T02:29:00.000Z"), "care").allowed, false);
  // 08:00 IST = 02:30 UTC
  assert.equal(isWithinCallingWindowIst(new Date("2027-01-03T02:30:00.000Z"), "care").allowed, true);
  assert.equal(isWithinCallingWindowIst(new Date("2027-01-03T02:30:00.000Z"), "promotional").allowed, false);
  // 10:00 IST = 04:30 UTC
  assert.equal(isWithinCallingWindowIst(new Date("2027-01-03T04:30:00.000Z"), "promotional").allowed, true);
  // 20:31 IST = 15:01 UTC
  assert.equal(isWithinCallingWindowIst(new Date("2027-01-03T15:01:00.000Z"), "care").allowed, false);
  assert.equal(isWithinCallingWindowIst(new Date("2027-01-03T15:01:00.000Z"), "promotional").allowed, true);
  // 21:01 IST = 15:31 UTC
  assert.equal(isWithinCallingWindowIst(new Date("2027-01-03T15:31:00.000Z"), "promotional").allowed, false);
});

test("Fail-closed invariants: opt-out, appointment, patient, Care Pass errors & unknown branch never return fake zeros", () => {
  const leaveOptFail = computeDoctorLeavePreview({
    dateIst: "2027-01-03",
    doctorQuery: "doc-k",
    doctors: DOCTORS,
    locations: LOCATIONS,
    appointments: [],
    optOuts: [],
    walletBalancePaise: 50000,
    walletThresholdPaise: 50000,
    hasEmergencyTemplate: true,
    optOutsReadFailed: true,
  });
  assert.equal(leaveOptFail.status, "error");
  assert.equal(leaveOptFail.snapshotHash, null);

  const leaveApptFail = computeDoctorLeavePreview({
    dateIst: "2027-01-03",
    doctorQuery: "doc-k",
    doctors: DOCTORS,
    locations: LOCATIONS,
    appointments: [],
    optOuts: [],
    walletBalancePaise: 50000,
    walletThresholdPaise: 50000,
    hasEmergencyTemplate: true,
    appointmentsReadFailed: true,
  });
  assert.equal(leaveApptFail.status, "error");

  const leaveBadBranch = computeDoctorLeavePreview({
    dateIst: "2027-01-03",
    doctorQuery: "doc-k",
    locationId: "foreign-branch-uuid",
    doctors: DOCTORS,
    locations: LOCATIONS,
    appointments: [],
    optOuts: [],
    walletBalancePaise: 50000,
    walletThresholdPaise: 50000,
    hasEmergencyTemplate: true,
  });
  assert.equal(leaveBadBranch.status, "not_found");
  assert.equal(leaveBadBranch.selectedLocationId, null);

  const broadcastOptFail = computeBroadcastPreview({
    patients: [{ id: "1", phone: "9900000001", health_concern: null, care_communications_consent: true, marketing_consent: true, last_seen_at: null }],
    optOuts: [],
    hasApprovedTemplate: true,
    optOutsReadFailed: true,
  });
  assert.equal(broadcastOptFail.status, "error");
  assert.equal(broadcastOptFail.counts.unionReachable, 0);

  const broadcastPatientsFail = computeBroadcastPreview({
    patients: [],
    optOuts: [],
    hasApprovedTemplate: true,
    patientsReadFailed: true,
  });
  assert.equal(broadcastPatientsFail.status, "error");

  const broadcastCarePassFail = computeBroadcastPreview({
    patients: [],
    optOuts: [],
    hasApprovedTemplate: true,
    carePassReadFailed: true,
  });
  assert.equal(broadcastCarePassFail.status, "error");
});

test("Channel choice gates voice load & hash, and Broadcast enforces dormant appointment parity, Care Pass opt-out, and phone dedupe", () => {
  const apptA: RawLeaveAppointment[] = [
    {
      id: "a1",
      patient_id: "p1",
      resource_id: "doc-k",
      location_id: "loc-a",
      customer_phone: "9800000001",
      starts_at: "2027-01-03T04:00:00.000Z",
      status: "confirmed",
      payment_status: "unpaid",
      care_communications_consent: true,
    },
    {
      id: "a2",
      patient_id: "p2",
      resource_id: "doc-k",
      location_id: "loc-a",
      customer_phone: "9800000002",
      starts_at: "2027-01-03T04:30:00.000Z",
      status: "confirmed",
      payment_status: "unpaid",
      care_communications_consent: true,
    },
  ];
  const waOnly = computeDoctorLeavePreview({
    dateIst: "2027-01-03",
    doctorQuery: "doc-k",
    channelChoice: "whatsapp",
    doctors: DOCTORS,
    locations: LOCATIONS,
    appointments: apptA,
    optOuts: [{ address: "9800000001", channel: "whatsapp", scope: "care" }],
    walletBalancePaise: 100000,
    walletThresholdPaise: 50000,
    hasEmergencyTemplate: true,
  });
  const waSwapped = computeDoctorLeavePreview({
    dateIst: "2027-01-03",
    doctorQuery: "doc-k",
    channelChoice: "whatsapp",
    doctors: DOCTORS,
    locations: LOCATIONS,
    appointments: apptA,
    optOuts: [{ address: "9800000002", channel: "whatsapp", scope: "care" }],
    walletBalancePaise: 100000,
    walletThresholdPaise: 50000,
    hasEmergencyTemplate: true,
  });
  assert.equal(waOnly.voiceMinutesEstimate, 0);
  assert.equal(waOnly.counts.selectedChannelReachable, 1);
  assert.equal(waOnly.counts.needsStaffReview, 1);
  assert.notEqual(waOnly.snapshotHash, waSwapped.snapshotHash);

  const bRes = computeBroadcastPreview({
    now: new Date("2027-01-02T05:00:00.000Z"), // 10:30 IST
    campaignType: "care",
    segment: "dormant",
    channelChoice: "whatsapp",
    patients: [
      { id: "d1", phone: "9900000001", health_concern: null, care_communications_consent: true, marketing_consent: false, last_seen_at: "2027-01-01T00:00:00.000Z" },
      { id: "d2", phone: "+91 99000 00001", health_concern: null, care_communications_consent: true, marketing_consent: false, last_seen_at: "2026-01-01T00:00:00.000Z" }, // dup phone
      { id: "d3", phone: "9900000003", health_concern: null, care_communications_consent: true, marketing_consent: false, last_seen_at: "2026-01-01T00:00:00.000Z" }, // Care Pass opted out
      { id: "d4", phone: "9900000004", health_concern: null, care_communications_consent: true, marketing_consent: false, last_seen_at: "2026-01-01T00:00:00.000Z" }, // recent appt -> NOT dormant
    ],
    optOuts: [],
    recentAppointmentPatientIds: new Set(["d4"]),
    carePassOptOutPhones: new Set(["9900000003"]),
    hasApprovedTemplate: true,
  });
  assert.equal(bRes.counts.matchedSegment, 3); // d4 excluded by recentAppointmentPatientIds even with old last_seen_at
  assert.equal(bRes.counts.waEligible, 1); // d1 only (d2 dup phone deduped, d3 Care Pass opted out)
  assert.equal(bRes.counts.optedOutExcluded, 1); // d3
});
