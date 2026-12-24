import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();

test("Patient Portal v2 keeps classic /patient intact and mounts /patient/v2 cleanly", () => {
  assert.equal(fs.existsSync(path.join(ROOT, "app/patient/page.tsx")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "app/patient/patient-portal.tsx")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "app/patient/v2/page.tsx")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "public/patient-v2/doctor-avatar.jpg")), true);

  const shellSrc = fs.readFileSync(
    path.join(ROOT, "components/patient-v2/AsklepiosShell.tsx"),
    "utf8"
  );
  assert.match(shellSrc, /#F3F6FB/);
  assert.match(shellSrc, /#1B63F6/);
  assert.match(shellSrc, /AI Call/);
  assert.match(shellSrc, /Classic/);
  assert.match(shellSrc, /112/);

  const homeSrc = fs.readFileSync(
    path.join(ROOT, "components/patient-v2/AsklepiosHome.tsx"),
    "utf8"
  );
  assert.match(homeSrc, /Asklepios Care Score/);
  assert.match(homeSrc, /Hydration/);
  assert.match(homeSrc, /Scan Rx/);

  const portalV2Src = fs.readFileSync(
    path.join(ROOT, "components/patient-v2/PatientPortalV2.tsx"),
    "utf8"
  );
  assert.match(portalV2Src, /\/api\/patient\/portal/);
  assert.match(portalV2Src, /\/api\/patient\/workspace/);
  assert.match(portalV2Src, /\/api\/patient\/scan-prescription/);
  assert.match(portalV2Src, /\/api\/patient\/portal\/chat/);
});
