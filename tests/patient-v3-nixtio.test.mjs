import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();

test("Patient Portal v3 preserves v1/v2 and mounts 3D Nixtio Companion layout cleanly", () => {
  assert.equal(fs.existsSync(path.join(ROOT, "app/patient/page.tsx")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "app/patient/v2/page.tsx")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "app/patient/v3/page.tsx")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "public/patient-v3/ai-companion-3d.webp")), true);

  const homeSrc = fs.readFileSync(
    path.join(ROOT, "components/patient-v3/NixtioHome.tsx"),
    "utf8"
  );
  assert.match(homeSrc, /ai-companion-3d\.webp/);
  assert.match(homeSrc, /Blood Report/);
  assert.match(homeSrc, /AI Call/);

  const shellSrc = fs.readFileSync(
    path.join(ROOT, "components/patient-v3/NixtioShell.tsx"),
    "utf8"
  );
  assert.match(shellSrc, /#4442C9/);
  assert.match(shellSrc, /#7A6CF0/);
  assert.match(shellSrc, /112/);
});
