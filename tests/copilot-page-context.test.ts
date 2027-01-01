import assert from "node:assert/strict";
import test from "node:test";
import {
  describeCopilotPage,
  lookupKnownOperationalError,
  sanitizeCopilotPathname,
  tryInstantAlertExplanation,
} from "@/lib/copilot/error-explainer";

test("sanitizeCopilotPathname allows only clean /app paths and strips query strings", () => {
  assert.equal(sanitizeCopilotPathname("/app/team?tab=health"), "/app/team");
  assert.equal(sanitizeCopilotPathname("/app/appointments#today"), "/app/appointments");
  assert.equal(sanitizeCopilotPathname("https://evil.example/app/team"), "");
  assert.equal(sanitizeCopilotPathname("/pricing"), "");
  assert.equal(sanitizeCopilotPathname("/app\\evil"), "");
  assert.equal(describeCopilotPage("/app/team"), "Team Operations (/app/team)");
});

test("lookupKnownOperationalError reuses Meta whatsapp-delivery dictionary", () => {
  const err131026 = lookupKnownOperationalError("whatsapp_delivery", "131026");
  assert.ok(err131026);
  assert.equal(err131026.code, "131026");
  assert.match(err131026.meaning, /invalid, inactive, or currently unavailable/i);
  assert.equal(err131026.suggestedPath, "/app/contacts");

  const err131047 = lookupKnownOperationalError("whatsapp_delivery", "131047");
  assert.ok(err131047);
  assert.equal(err131047.suggestedPath, "/app/conversations");

  assert.equal(lookupKnownOperationalError("unknown_source", "custom_xyz"), null);
});

test("tryInstantAlertExplanation gives ₹0 3-part answers for known alerts without intercepting patient lookups", () => {
  const instantByCode = tryInstantAlertExplanation({
    question: "Explain this alert",
    isExplainAlert: true,
    alertErrorCode: "131026",
    alertSource: "whatsapp_delivery",
  });
  assert.ok(instantByCode);
  assert.match(instantByCode.replyText, /^What this means:/);
  assert.match(instantByCode.replyText, /Impact:/);
  assert.match(instantByCode.replyText, /What to do next:/);
  assert.match(instantByCode.replyText, /131026/);

  const instantByPhrase = tryInstantAlertExplanation({
    question: "WhatsApp could not deliver to the recipient.",
    isExplainAlert: false,
  });
  assert.ok(instantByPhrase);
  assert.equal(instantByPhrase.code, "131026");

  // Lookup question with 131026 MUST fall through to Gemini so live tools run!
  const lookup = tryInstantAlertExplanation({
    question: "Which patient failed with 131026 today?",
    isExplainAlert: false,
  });
  assert.equal(lookup, null);
});
