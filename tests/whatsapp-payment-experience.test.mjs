import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("WhatsApp concierge handles voice payment choices and Day+1 interactive experience flow", () => {
  const concierge = fs.readFileSync(
    path.join(root, "supabase/functions/whatsapp-booking-concierge/index.ts"),
    "utf8"
  );

  // Voice Payment Choice handlers
  assert.match(concierge, /VOICE_PAY_ONLINE|pay online/i);
  assert.match(concierge, /VOICE_PAY_CLINIC|pay at clinic/i);
  assert.match(concierge, /resolve_voice_booking_choice/);
  assert.match(concierge, /\/booking\/pay\//);

  // Day+1 Experience Check-In handlers + negative gating
  assert.match(concierge, /EXP_GREAT|EXP_OKAY|EXP_BAD|needs improvement/i);
  assert.match(concierge, /awaiting_experience_note/);
  assert.match(concierge, /private_feedback/);
  assert.match(concierge, /patient_feedback/);
  assert.match(concierge, /care_pass_opened/i);
});

test("Confirmation dispatchers dynamically reflect Paid Online vs Pay at Clinic and include Care Pass URL", () => {
  const edgeDispatcher = fs.readFileSync(
    path.join(root, "supabase/functions/appointment-reminder-dispatch/index.ts"),
    "utf8"
  );
  const cronDispatcher = fs.readFileSync(
    path.join(root, "app/api/cron/reminders/route.ts"),
    "utf8"
  );

  for (const code of [edgeDispatcher, cronDispatcher]) {
    assert.match(code, /payment_status/);
    assert.match(code, /Confirmed via Pay at Clinic/i);
    assert.match(code, /Paid Online/i);
    assert.match(code, /create_patient_portal_session/);
    assert.match(code, /omnirelay_booking_confirmation_v2/);
  }
});
