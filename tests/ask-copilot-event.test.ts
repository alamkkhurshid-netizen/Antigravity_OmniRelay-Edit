import assert from "node:assert/strict";
import test from "node:test";
import {
  ASK_COPILOT_EVENT,
  buildAskCopilotPrompt,
  guideFallbackQueryForAlert,
  sanitizeAlertTextForCopilot,
  sanitizeSafeRoutePath,
} from "@/lib/copilot/ask-copilot-event";

test("sanitizeAlertTextForCopilot strips phones, emails, ABHA handles, spaced IDs, and secrets while keeping amounts", () => {
  const cleaned = sanitizeAlertTextForCopilot(
    "Wallet balance ₹0 is below alert threshold ₹500. Call 98765 43210 (urgent) or patient@example.com or rahul@abdm."
  );
  assert.match(cleaned, /₹0/);
  assert.match(cleaned, /₹500/);
  assert.match(cleaned, /\(urgent\)/);
  assert.doesNotMatch(cleaned, /98765/);
  assert.doesNotMatch(cleaned, /patient@example\.com/);
  assert.doesNotMatch(cleaned, /rahul@abdm/);

  assert.equal(sanitizeAlertTextForCopilot("Aadhaar: 1234 5678 9012"), "[redacted-id]");
  assert.equal(sanitizeAlertTextForCopilot("UHID: CLN 12345"), "[redacted-id]");
  assert.equal(sanitizeAlertTextForCopilot("MRN 2026 001"), "[redacted-id]");
  assert.equal(sanitizeAlertTextForCopilot("patient%40example.com"), "[redacted-email]");
  assert.equal(sanitizeAlertTextForCopilot("Bearer abcdefghijklmnop"), "[redacted-secret]");
  assert.equal(sanitizeAlertTextForCopilot("sk_test_1234567890abcdef"), "[redacted-secret]");
});

test("sanitizeSafeRoutePath strips query strings and rejects external/invalid paths", () => {
  assert.equal(sanitizeSafeRoutePath("/app/appointments?reason=patient%20fever"), "/app/appointments");
  assert.equal(sanitizeSafeRoutePath("/app/integrations"), "/app/integrations");
  assert.equal(sanitizeSafeRoutePath("#"), "");
  assert.equal(sanitizeSafeRoutePath("https://evil.example/phish"), "");
  assert.equal(sanitizeSafeRoutePath("/app\\evil"), "");
});

test("buildAskCopilotPrompt stays within 760 chars and strips encoded query strings", () => {
  const prompt = buildAskCopilotPrompt({
    title: "2 channel / template / wallet alert(s)",
    message: "WhatsApp channel mode is 'connected' (not live). Wallet balance ₹0 is below alert threshold ₹500. ".repeat(15),
    sourcePage: "/app/action-centre",
    alertCode: "agent_draft",
    destinationHref: "/app/integrations?reason=secret%40example.com",
  });
  assert.equal(ASK_COPILOT_EVENT, "synthycon:ask-copilot");
  assert.ok(prompt.startsWith("[Explain Alert]"));
  assert.ok(prompt.length <= 760, `Prompt length ${prompt.length} exceeded 760`);
  assert.match(prompt, /Page link: \/app\/integrations/);
  assert.doesNotMatch(prompt, /reason=/);
  assert.doesNotMatch(prompt, /secret/);
  assert.match(prompt, /₹500/);
});

test("guideFallbackQueryForAlert returns static zero-PHI query strings", () => {
  const q = guideFallbackQueryForAlert({
    title: "Rahul Verma",
    message: "9876543210 fever",
    sourcePage: "/app/action-centre",
    alertCode: "care_task",
  });
  assert.doesNotMatch(q, /Rahul|9876543210|fever/i);
  assert.match(q, /care tasks/i);
});
