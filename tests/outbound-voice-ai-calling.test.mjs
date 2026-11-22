import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const rootDir = process.cwd();

test("Outbound Voice AI Architecture & Dialing Engine Verification", async (t) => {
  await t.test("AppointmentDrawer integrates Outbound AI Call action and modal panel", () => {
    const drawerPath = path.join(rootDir, "components", "appointments", "appointment-drawer.tsx");
    const drawerCode = fs.readFileSync(drawerPath, "utf-8");

    assert.match(drawerCode, /PhoneCall|PhoneOutgoing/, "Must import phone calling icons");
    assert.match(drawerCode, /setVoiceCallOpen/, "Must manage voiceCallOpen state");
    assert.match(drawerCode, /AI Outbound Call/, "Must expose visible AI Outbound Call button in drawer");
    assert.match(drawerCode, /AI Outbound Telephony/, "Must render Outbound Telephony header in panel");
    assert.match(drawerCode, /Pre-Visit Reminder/, "Must support Pre-Visit Reminder campaign persona");
    assert.match(drawerCode, /Health Wellness Promo/, "Must support Health Wellness Promo campaign persona");
    assert.match(drawerCode, /\/api\/voice\/dial/, "Must call /api/voice/dial endpoint upon click");
  });

  await t.test("/api/voice/dial route is fully configured and handles outbound dispatch", () => {
    const dialRoutePath = path.join(rootDir, "app", "api", "voice", "dial", "route.ts");
    assert.ok(fs.existsSync(dialRoutePath), "Route file app/api/voice/dial/route.ts must exist");

    const dialCode = fs.readFileSync(dialRoutePath, "utf-8");
    assert.match(dialCode, /VOICE_ENGINE_URL/, "Must bind to Voice Engine URL");
    assert.match(dialCode, /VOICE_ENGINE_API_KEY/, "Must pass Voice Engine API key");
    assert.match(dialCode, /campaign_type/, "Must support dynamic campaign types");
    assert.match(dialCode, /appointment_id/, "Must support linking appointment ID");
    assert.match(dialCode, /KYC compliant/, "Must surface helpful KYC guidance when telecom KYC is pending");
  });

  await t.test("Voice webhook handles outbound reminder and marketing events", () => {
    const webhookPath = path.join(rootDir, "app", "api", "webhooks", "voice", "route.ts");
    const webhookCode = fs.readFileSync(webhookPath, "utf-8");

    assert.match(webhookCode, /outbound\.reminder_confirmed/, "Must handle reminder confirmed event");
    assert.match(webhookCode, /outbound\.reminder_rescheduled/, "Must handle reminder reschedule request");
    assert.match(webhookCode, /outbound\.reminder_cancelled/, "Must handle reminder cancellation");
    assert.match(webhookCode, /outbound\.marketing_converted/, "Must handle marketing lead conversion");
  });

  await t.test("omnirelay-voice microservice binds session_id through stream token and WebSocket", () => {
    const voiceDir = path.join(rootDir, "..", "omnirelay-voice");
    const inboundPath = path.join(voiceDir, "server", "routes", "inbound.py");
    const tokenPath = path.join(voiceDir, "telephony", "stream_token.py");
    const wsPath = path.join(voiceDir, "server", "routes", "websocket.py");

    const inboundCode = fs.readFileSync(inboundPath, "utf-8");
    const tokenCode = fs.readFileSync(tokenPath, "utf-8");
    const wsCode = fs.readFileSync(wsPath, "utf-8");

    assert.match(inboundCode, /session_id/, "Inbound ExoML generation must forward session_id");
    assert.match(tokenCode, /session_id/, "Stream token must carry session_id");
    assert.match(wsCode, /outbound_session/, "WebSocket pipeline must resolve outbound_session context");
    assert.match(wsCode, /outbound\.reminder_confirmed/, "WebSocket must emit outbound outcome events");
  });
});
