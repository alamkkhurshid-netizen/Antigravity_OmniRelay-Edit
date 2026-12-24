import assert from "node:assert/strict";
import fs from "node:fs";
import nodePath from "node:path";
import test from "node:test";

const ROOT = process.cwd();

test("Patient Portal v3 keeps classic /patient + v2 intact, locks light nav, animates 3D companion, and includes full Care Hub", () => {
  assert.equal(fs.existsSync(nodePath.join(ROOT, "app/patient/page.tsx")), true);
  assert.equal(fs.existsSync(nodePath.join(ROOT, "app/patient/v2/page.tsx")), true);
  assert.equal(fs.existsSync(nodePath.join(ROOT, "app/patient/v3/page.tsx")), true);
  assert.equal(fs.existsSync(nodePath.join(ROOT, "public/patient-v3/ai-companion-3d.webp")), true);
  assert.equal(fs.existsSync(nodePath.join(ROOT, "lib/patient/browser-notifications.ts")), true);

  const homeSrc = fs.readFileSync(
    nodePath.join(ROOT, "components/patient-v3/NixtioHome.tsx"),
    "utf8"
  );
  assert.match(homeSrc, /companion-float/);
  assert.match(homeSrc, /NixtioCompanionPrompt/);
  assert.match(homeSrc, /ai-companion-3d\.webp/);
  assert.match(homeSrc, /Quick Vitals Log/);
  assert.match(homeSrc, /onOpenDoctor/);

  assert.equal(fs.existsSync(nodePath.join(ROOT, "app/patient/v3/v3-theme.css")), true);

  const promptSrc = fs.readFileSync(
    nodePath.join(ROOT, "components/patient-v3/NixtioCompanionPrompt.tsx"),
    "utf8"
  );
  assert.match(promptSrc, /5:30 AM Morning Wake-Up AI Call/);
  assert.match(promptSrc, /Gym or Morning Walk/);
  assert.match(promptSrc, /firePatientLocalNotification/);

  const shellSrc = fs.readFileSync(
    nodePath.join(ROOT, "components/patient-v3/NixtioShell.tsx"),
    "utf8"
  );
  assert.match(shellSrc, /#4442C9/);
  assert.match(shellSrc, /#7A6CF0/);
  assert.match(shellSrc, /112/);

  const portalV3Src = fs.readFileSync(
    nodePath.join(ROOT, "components/patient-v3/PatientPortalV3.tsx"),
    "utf8"
  );
  assert.match(portalV3Src, /PatientWorkspaceEnhanced/);
  assert.match(portalV3Src, /AddFamilyMemberSheet/);
  assert.match(portalV3Src, /ManualVisitLoggerSheet/);
});
