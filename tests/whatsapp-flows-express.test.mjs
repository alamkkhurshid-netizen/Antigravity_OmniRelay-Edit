import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  decryptFlowRequest,
  encryptFlowResponse,
  EXPRESS_BOOKING_FLOW_DEFINITION,
  signFlowToken,
  verifyFlowToken,
} from "../lib/whatsapp/flow-crypto.ts";
import {
  detectSymptomDepartment,
  extractBranchQrTrigger,
} from "../supabase/functions/_shared/symptom_router.ts";
import {
  compactBranchButtonTitle,
  formatCompactAddress,
  formatConciergeFeeLine,
  isCleanWaName,
  parseNameAndAge,
  searchDoctorsByPartialName,
} from "../supabase/functions/whatsapp-booking-concierge/policy.mjs";
import {
  formatCompactBranchAddress,
  formatWhatsappFeeLine,
  generateShortCode,
  isSafeGoogleMapsUrl,
} from "../lib/whatsapp/short-links.ts";

test("WhatsApp Flows RSA-OAEP + AES-128-GCM decrypt/encrypt roundtrip with flipped IV succeeds", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  const aesKey = crypto.randomBytes(16);
  const iv = crypto.randomBytes(16);
  const requestPayload = {
    action: "data_exchange",
    flow_token: "test_token_123",
    data: { action: "PREVIEW", doctor_key: "doc1" },
  };

  const encryptedAesKey = crypto.publicEncrypt(
    {
      key: crypto.createPublicKey(publicKey),
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: "sha256",
    },
    aesKey
  );

  const reqCipher = crypto.createCipheriv("aes-128-gcm", aesKey, iv);
  const encryptedFlowData = Buffer.concat([
    reqCipher.update(JSON.stringify(requestPayload), "utf8"),
    reqCipher.final(),
    reqCipher.getAuthTag(),
  ]);

  const decrypted = decryptFlowRequest(
    {
      encrypted_aes_key: encryptedAesKey.toString("base64"),
      encrypted_flow_data: encryptedFlowData.toString("base64"),
      initial_vector: iv.toString("base64"),
    },
    privateKey
  );

  assert.equal(decrypted.decryptedBody.action, "data_exchange");
  assert.equal(decrypted.decryptedBody.data.action, "PREVIEW");

  const responsePayload = { screen: "CONFIRM_DETAILS", data: { ok: true } };
  const encryptedRespB64 = encryptFlowResponse(
    responsePayload,
    decrypted.aesKeyBuffer,
    decrypted.initialVectorBuffer
  );

  const respBuf = Buffer.from(encryptedRespB64, "base64");
  const flippedIv = Buffer.from(iv.map((b) => ~b & 0xff));
  const decipher = crypto.createDecipheriv("aes-128-gcm", aesKey, flippedIv);
  decipher.setAuthTag(respBuf.subarray(-16));
  const plain = JSON.parse(
    Buffer.concat([decipher.update(respBuf.subarray(0, -16)), decipher.final()]).toString("utf8")
  );

  assert.equal(plain.screen, "CONFIRM_DETAILS");
  assert.equal(plain.data.ok, true);
});

test("Signed Flow token rejects tampering and preserves org/branch/dept claims", () => {
  const token = signFlowToken({
    orgId: "b7b19ab3-03bc-4e5c-986a-997ef80614cd",
    phone: "919681582626",
    branchId: "cc99a13d-86a2-4dcb-b3db-f441045ae7b2",
    departmentId: "dept-ent",
  });
  const verified = verifyFlowToken(token);
  assert.ok(verified);
  assert.equal(verified.orgId, "b7b19ab3-03bc-4e5c-986a-997ef80614cd");
  assert.equal(verified.branchId, "cc99a13d-86a2-4dcb-b3db-f441045ae7b2");
  assert.equal(verifyFlowToken(token + "tamper"), null);
});

test("EXPRESS_BOOKING_FLOW_DEFINITION defines terminal auto-collapsing SELECT_DOCTOR -> CONFIRM_DETAILS with date selectors and Name+Age fields", () => {
  const screenIds = EXPRESS_BOOKING_FLOW_DEFINITION.screens.map((s) => s.id);
  assert.deepEqual(screenIds, ["SELECT_DOCTOR", "CONFIRM_DETAILS"]);
  const s1 = EXPRESS_BOOKING_FLOW_DEFINITION.screens[0];
  const s2 = EXPRESS_BOOKING_FLOW_DEFINITION.screens[1];
  assert.equal(Boolean(s1.data.show_branch && s1.data.show_date_selector && s1.data.show_speciality && s1.data.show_doctors), true);
  assert.equal(Boolean(s2.data.show_date_picker && s2.terminal), true);
  const s2FormChildren = s2.layout.children[0].children;
  const ageInput = s2FormChildren.find((c) => c.name === "patient_age");
  assert.equal(ageInput?.required, true);
});

test("Branch QR extractor and Symptom-to-Specialty router match branches and clinical symptoms accurately", () => {
  const branches = [
    { id: "b-santoshpur", name: "Cure Clinic - Santoshpur" },
    { id: "b-panihati", name: "Cure Clinic - Panihati" },
  ];
  const depts = [
    { id: "d-ped", name: "Pediatrics" },
    { id: "d-cardio", name: "Cardiology" },
    { id: "d-ent", name: "ENT" },
  ];

  const qrMatched = extractBranchQrTrigger("Book - Cure Clinic - Panihati", branches);
  assert.equal(qrMatched?.id, "b-panihati");

  const feverMatch = detectSymptomDepartment("my child has high fever since morning", depts);
  assert.equal(feverMatch?.department.id, "d-ped");
  assert.equal(feverMatch?.emergency, false);

  const chestMatch = detectSymptomDepartment("severe chest pain and trouble breathing", depts);
  assert.equal(chestMatch?.department.id, "d-cardio");
  assert.equal(chestMatch?.emergency, true);
});

test("Option B patient Name & Age parser cleanly handles combined and split formats", () => {
  assert.deepEqual(parseNameAndAge("Rahul Sen, 34"), { name: "Rahul Sen", age: 34 });
  assert.deepEqual(parseNameAndAge("Rahul Sen 34"), { name: "Rahul Sen", age: 34 });
  assert.deepEqual(parseNameAndAge("Anita Roy - 29 yrs"), { name: "Anita Roy", age: 29 });
  assert.deepEqual(parseNameAndAge("34, Rahul Sen"), { name: "Rahul Sen", age: 34 });
  assert.deepEqual(parseNameAndAge("34"), { name: null, age: 34 });
  assert.deepEqual(parseNameAndAge("Rahul Sen"), { name: "Rahul Sen", age: null });
  assert.equal(isCleanWaName("Khurshid Alam"), true);
  assert.equal(isCleanWaName("+919330483304"), false);
  assert.equal(compactBranchButtonTitle("Cure Clinic - Santoshpur", "Cure Clinic"), "Santoshpur");
  assert.equal(compactBranchButtonTitle("Cure Clinic - Panihati", "Cure Clinic"), "Panihati");
  assert.equal(compactBranchButtonTitle("Salt Lake Very Long Campus Name", "Other").length <= 20, true);
});

test("Build 1 confirmation card formatting, Google Maps SSRF guard, >=128-bit short links, and Doctor Name search", () => {
  // Compact address omits country/state noise and retains Area, City - PIN
  assert.equal(
    formatCompactAddress({
      line1: "28B, Santoshpur East Road, Bidhangarh",
      city: "Kolkata",
      state: "WEST BENGAL",
      postal_code: "700066",
    }),
    "Bidhangarh, Kolkata - 700066"
  );
  assert.equal(
    formatCompactBranchAddress("28B, Santoshpur East Road, Kolkata, WEST BENGAL, 700066"),
    "28B, Santoshpur East Road, Kolkata, 700066"
  );

  // Pay-at-clinic never includes currency symbol ₹ that WhatsApp linkifies to UPI
  const payClinicLine = formatWhatsappFeeLine({
    feePaise: 70000,
    status: "confirmed",
    paymentMode: "pay_at_location",
  });
  assert.equal(payClinicLine.includes("₹"), false);
  assert.equal(payClinicLine.includes("700/-"), true);
  assert.equal(payClinicLine.includes("4 hrs"), false);

  const paidOnlineLine = formatConciergeFeeLine(70000, "full_online", true);
  assert.equal(paidOnlineLine.includes("700/- Paid Online"), true);
  assert.equal(paidOnlineLine.includes("4 hrs"), true);

  // Google Maps allowlist prevents open redirects while allowing share.google and maps links
  assert.equal(isSafeGoogleMapsUrl("https://maps.app.goo.gl/abc123"), true);
  assert.equal(isSafeGoogleMapsUrl("https://share.google/VBIGRdeSp1PgcEvoC"), true);
  assert.equal(isSafeGoogleMapsUrl("https://g.page/r/CdE123"), true);
  assert.equal(isSafeGoogleMapsUrl("https://www.google.com/maps/place/Kolkata"), true);
  assert.equal(isSafeGoogleMapsUrl("https://www.google.co.in/maps/place/Kolkata"), true);
  assert.equal(isSafeGoogleMapsUrl("https://evil.example.com/?next=maps"), false);
  assert.equal(isSafeGoogleMapsUrl("javascript:alert(1)"), false);

  // >= 128-bit base64url short code (>= 22 chars)
  const sc = generateShortCode();
  assert.equal(sc.rawCode.length >= 22, true);

  // Partial doctor name search ignores greetings and finds Dr. Alam / Shreya cleanly
  const sampleDocs = [
    { resource_id: "r1", location_id: "l1", doctor_name: "Dr. Amitava Nandi" },
    { resource_id: "r2", location_id: "l1", doctor_name: "Dr. Shreya Chakraborty" },
    { resource_id: "r3", location_id: "l2", doctor_name: "Dr. Alam" },
  ];
  assert.equal(searchDoctorsByPartialName("Hi", sampleDocs).length, 0);
  assert.equal(searchDoctorsByPartialName("dr. shreya", sampleDocs).length, 1);
  assert.equal(searchDoctorsByPartialName("alam", sampleDocs)[0].resource_id, "r3");
});
