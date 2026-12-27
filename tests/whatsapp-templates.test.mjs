import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("Meta WhatsApp templates include voice payment options, Day+1 experience check, and Care Pass link", () => {
  const stdEdge = fs.readFileSync(
    path.join(root, "supabase/functions/whatsapp-management/standard_templates.ts"),
    "utf8"
  );
  const templatesRoute = fs.readFileSync(
    path.join(root, "app/api/integrations/templates/route.ts"),
    "utf8"
  );
  const metaSync = fs.readFileSync(
    path.join(root, "lib/whatsapp/meta-template-sync.ts"),
    "utf8"
  );

  for (const content of [stdEdge, templatesRoute]) {
    assert.match(content, /event_type:\s*"payment_options_voice"/);
    assert.match(content, /provider_template_name:\s*"omnirelay_payment_options"/);
    assert.match(content, /event_type:\s*"day1_experience_check"/);
    assert.match(content, /provider_template_name:\s*"omnirelay_day1_experience_check"/);
    assert.match(content, /Pay Online/);
    assert.match(content, /Pay at Clinic/);
    assert.match(content, /Needs Improvement/);
    assert.match(content, /omnirelay_booking_confirmation_v2/);
  }

  // Both sync engines must serialize BUTTONS component when spec defines quick_reply buttons
  assert.match(metaSync, /type:\s*"BUTTONS"/);
  assert.match(stdEdge, /type:\s*"BUTTONS"/);
  assert.match(metaSync, /"payment_options_voice"/);
  assert.match(metaSync, /"day1_experience_check"/);
});
