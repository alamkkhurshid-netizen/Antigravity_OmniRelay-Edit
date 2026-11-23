import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, "..");

test("1. Meta WhatsApp Templates - Approved Name and Parameter Alignment", () => {
  const templatesRoute = fs.readFileSync(path.join(root, "app/api/integrations/templates/route.ts"), "utf-8");
  
  // Confirmation template: 8 parameters
  assert.match(templatesRoute, /provider_template_name:\s*"omnirelay_booking_confirmation"/);
  assert.match(templatesRoute, /"8":\s*"booking_reference"/);

  // Appointment reminder: 6 parameters
  assert.match(templatesRoute, /provider_template_name:\s*"omnirelay_appointment_reminder"/);
  assert.match(templatesRoute, /"6":\s*"booking_reference"/);

  // Doctor queue: 4 parameters
  assert.match(templatesRoute, /provider_template_name:\s*"omnirelay_doctor_queue"/);
  assert.match(templatesRoute, /"4":\s*"booking_count"/);
});

test("2. Voice AI Inbound Booking Dispatcher Configuration", () => {
  const voiceDisp = fs.readFileSync(
    path.join(root, "../omnirelay-voice/tools/messaging_dispatcher.py"),
    "utf-8"
  );

  // Must use verified Meta phone ID
  assert.match(voiceDisp, /DEFAULT_WHATSAPP_PHONE_ID\s*=\s*"1486286344562658"/);
  assert.match(voiceDisp, /name":\s*"omnirelay_booking_confirmation"/);
});

test("3. Tenant Registry Doctor Roster includes Dr. Khurshid Alam & Ranikuthi Chamber", () => {
  const tenantRegistry = fs.readFileSync(
    path.join(root, "../omnirelay-voice/tools/tenant_registry.py"),
    "utf-8"
  );

  assert.match(tenantRegistry, /Dr\. Khurshid Alam/);
  assert.match(tenantRegistry, /Ranikuthi Chamber/);
  assert.match(tenantRegistry, /08047291019/);
});

test("4. Automated Reminders & Doctor Queue Cron Route", () => {
  const cronFile = path.join(root, "app/api/cron/reminders/route.ts");
  assert.ok(fs.existsSync(cronFile), "app/api/cron/reminders/route.ts must exist");

  const cronCode = fs.readFileSync(cronFile, "utf-8");
  assert.match(cronCode, /claim_due_appointment_reminders/);
  assert.match(cronCode, /materialize_due_doctor_queue_dispatches/);
  assert.match(cronCode, /claim_due_doctor_queue_dispatches/);
  assert.match(cronCode, /omnirelay_booking_confirmation/);
  assert.match(cronCode, /omnirelay_appointment_reminder/);
  assert.match(cronCode, /omnirelay_doctor_queue/);

  // Recount verification to prevent stale zero counts
  assert.match(cronCode, /liveAppointmentCount/);

  // Vercel crons configuration
  const vercelJson = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf-8"));
  const hasCron = vercelJson.crons?.some((c) => c.path === "/api/cron/reminders");
  assert.ok(hasCron, "vercel.json must include /api/cron/reminders");
});
