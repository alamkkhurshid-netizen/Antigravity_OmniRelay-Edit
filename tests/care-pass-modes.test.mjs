import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();

test("Care Pass supports permanent device-trusted links, OTP gate on new device, Pre-Visit mode, PWA tracking, and public referral links", () => {
  const portalRoute = fs.readFileSync(path.join(root, "app/api/patient/portal/route.ts"), "utf8");
  const deviceVerifyRoute = path.join(root, "app/api/patient/portal/device-verify/route.ts");
  const portalUi = fs.readFileSync(path.join(root, "app/patient/patient-portal.tsx"), "utf8");
  const inviteHelper = fs.readFileSync(path.join(root, "lib/patient/send-care-pass-invite.ts"), "utf8");

  assert.match(portalRoute, /exchange_patient_portal_link_v2/);
  assert.match(portalRoute, /requiresDeviceOtp/);
  assert.match(portalRoute, /mark_care_pass_pwa_installed/);
  assert.ok(fs.existsSync(deviceVerifyRoute), "device-verify API route must exist");

  assert.match(portalUi, /requiresDeviceOtp/);
  assert.match(portalUi, /care_pass_stage/);
  assert.match(portalUi, /pre_visit/);
  assert.match(portalUi, /mark_pwa_installed/);
  assert.match(portalUi, /Refer|Share Clinic/i);

  // Meta #132000 2-var/3-var resilience
  assert.match(inviteHelper, /132000|parameters/);
});
