import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  PROTOCOL_CONTRACTS,
  isValidMetaPhoneNumberId,
  normalizeGraphVersion,
  sanitizeTemplateParamStrict,
  verifyTemplateForProtocol,
} from "../lib/assurance/protocol-guard";

test("AC02: verifyTemplateForProtocol blocks wrong-purpose templates on post_visit_experience_check", () => {
  const apptReminder = verifyTemplateForProtocol({
    protocolId: "post_visit_experience_check",
    templateName: "omnirelay_appointment_reminder",
    bodyParams: ["Mrs. Sen", "Alam", "Apex Clinic"],
    templateStatus: "approved",
  });
  assert.equal(apptReminder.allowed, false);
  assert.equal(apptReminder.mismatchType, "wrong_template_purpose");

  const reviewTpl = verifyTemplateForProtocol({
    protocolId: "post_visit_experience_check",
    templateName: "omnirelay_review_request",
    bodyParams: ["Mrs. Sen", "Alam", "Apex Clinic"],
    templateStatus: "approved",
  });
  assert.equal(reviewTpl.allowed, false);
  assert.equal(reviewTpl.mismatchType, "wrong_template_purpose");
});

test("AC07: verifyTemplateForProtocol blocks unapproved, missing (strict), wrong-count, and empty params", () => {
  const unapproved = verifyTemplateForProtocol({
    protocolId: "post_visit_experience_check",
    templateName: "omnirelay_day1_experience_check",
    bodyParams: ["Mrs. Sen", "Alam", "Apex Clinic"],
    templateStatus: "rejected",
  });
  assert.equal(unapproved.allowed, false);
  assert.equal(unapproved.mismatchType, "template_not_approved");

  const missingApprovalStrict = verifyTemplateForProtocol({
    protocolId: "post_visit_experience_check",
    templateName: "omnirelay_day1_experience_check",
    bodyParams: ["Mrs. Sen", "Alam", "Apex Clinic"],
    templateStatus: null,
    requireExplicitApproval: true,
  });
  assert.equal(missingApprovalStrict.allowed, false);
  assert.equal(missingApprovalStrict.mismatchType, "template_not_approved");

  const missingApprovalLegacy = verifyTemplateForProtocol({
    protocolId: "post_visit_experience_check",
    templateName: "omnirelay_day1_experience_check",
    bodyParams: ["Mrs. Sen", "Alam", "Apex Clinic"],
    templateStatus: undefined,
  });
  assert.equal(missingApprovalLegacy.allowed, true);
  assert.equal(missingApprovalLegacy.severity, "warning");
  assert.match(missingApprovalLegacy.reason, /unverified/i);

  const wrongCount = verifyTemplateForProtocol({
    protocolId: "post_visit_experience_check",
    templateName: "omnirelay_day1_experience_check",
    bodyParams: ["Mrs. Sen", "Alam"],
    templateStatus: "approved",
  });
  assert.equal(wrongCount.allowed, false);
  assert.equal(wrongCount.mismatchType, "invalid_param_count");

  const emptyParam = verifyTemplateForProtocol({
    protocolId: "post_visit_experience_check",
    templateName: "omnirelay_day1_experience_check",
    bodyParams: ["Mrs. Sen", "   ", "Apex Clinic"],
    templateStatus: "approved",
  });
  assert.equal(emptyParam.allowed, false);
  assert.equal(emptyParam.mismatchType, "empty_param");
});

test("verifyTemplateForProtocol allows valid approved templates, warns on fallback, and freezes contracts", () => {
  assert.equal(Object.isFrozen(PROTOCOL_CONTRACTS), true);
  assert.equal(Object.isFrozen(PROTOCOL_CONTRACTS.post_visit_experience_check.allowedTemplates), true);

  const okCheckIn = verifyTemplateForProtocol({
    protocolId: "post_visit_experience_check",
    templateName: "omnirelay_day1_experience_check",
    bodyParams: ["Mrs. Sen", "Alam", "Apex Clinic"],
    templateStatus: "approved",
  });
  assert.equal(okCheckIn.allowed, true);
  assert.equal(okCheckIn.severity, "ok");

  const reviewFallback = verifyTemplateForProtocol({
    protocolId: "public_review_request",
    templateName: "omnirelay_care_update",
    bodyParams: ["Mrs. Sen", "Apex Clinic", "https://g.page/r/example"],
    templateStatus: "approved",
  });
  assert.equal(reviewFallback.allowed, true);
  assert.equal(reviewFallback.severity, "warning");
});

test("verifyTemplateForProtocol rejects prototype keys and non-string types safely", () => {
  for (const key of ["constructor", "__proto__", "toString"]) {
    const hit = verifyTemplateForProtocol({
      protocolId: key as unknown as "post_visit_experience_check",
      templateName: "omnirelay_day1_experience_check",
      bodyParams: ["a", "b", "c"],
    });
    assert.equal(hit.allowed, false);
    assert.equal(hit.mismatchType, "unknown_protocol");
  }

  const badStatus = verifyTemplateForProtocol({
    protocolId: "post_visit_experience_check",
    templateName: "omnirelay_day1_experience_check",
    bodyParams: ["a", "b", "c"],
    templateStatus: { bad: true } as unknown as string,
  });
  assert.equal(badStatus.allowed, false);
  assert.equal(badStatus.mismatchType, "template_not_approved");
});

test("normalizeGraphVersion, isValidMetaPhoneNumberId, and sanitizeTemplateParamStrict harden inputs", () => {
  assert.equal(normalizeGraphVersion("v24.0"), "v24.0");
  assert.equal(normalizeGraphVersion("v240.0"), "v24.0");
  assert.equal(normalizeGraphVersion("v24.0/../../evil"), "v24.0");
  assert.equal(normalizeGraphVersion(null), "v24.0");

  assert.equal(isValidMetaPhoneNumberId("123456789012345"), true);
  assert.equal(isValidMetaPhoneNumberId("12345/../../me"), false);
  assert.equal(isValidMetaPhoneNumberId("123"), false);

  assert.equal(sanitizeTemplateParamStrict("Hello\n\u0007\u200B  World\t!", "Fallback"), "Hello World !");
  assert.equal(sanitizeTemplateParamStrict({ obj: 1 }, "Patient"), "Patient");
  assert.equal(sanitizeTemplateParamStrict(Number.NaN, "Patient"), "Patient");
  assert.equal(sanitizeTemplateParamStrict(Symbol("x"), "Patient"), "Patient");
  assert.equal(sanitizeTemplateParamStrict("   ", "Patient"), "Patient");
  assert.equal(sanitizeTemplateParamStrict("a".repeat(300), "Patient", 50).length, 50);
});

test("day1-experience cron uses canonical communication_opt_outs.address, channel/scope, phoneNumberId validation, retry cap, and claim ownership", () => {
  const src = readFileSync(path.join(process.cwd(), "app/api/cron/day1-experience/route.ts"), "utf8");
  assert.doesNotMatch(src, /\.in\("phone",/);
  assert.match(src, /\.in\("address", phoneVariants/);
  assert.match(src, /\.in\("channel", \["voice", "whatsapp"\]\)/);
  assert.match(src, /\.select\("id, channel, scope"\)/);
  assert.match(src, /const hasGlobalOptOut =/);
  assert.match(src, /const voiceOptedOut = hasGlobalOptOut \|\| optedChannels\.has\("voice"\)/);
  assert.match(src, /const waOptedOut = hasGlobalOptOut \|\| optedChannels\.has\("whatsapp"\)/);
  assert.match(src, /\.is\("metadata->>day1_experience_touched", null\)/);
  assert.match(src, /\.eq\("language_code", "en"\)/);
  assert.match(src, /isValidMetaPhoneNumberId\(creds\.phoneNumberId\)/);
  assert.match(src, /"Idempotency-Key": `day1:\$\{apptId\}`/);
  assert.match(src, /day1_experience_status: "voice_acceptance_unknown"/);
  assert.match(src, /MAX_DAY1_ATTEMPTS = 3/);
  assert.match(src, /\.eq\("metadata->>day1_experience_at", claimIso\)/);
  assert.match(src, /signal: AbortSignal\.timeout\(10_000\)/);
});
