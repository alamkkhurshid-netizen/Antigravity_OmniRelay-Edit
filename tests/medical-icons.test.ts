/**
 * Regression Test — Curated UIX Medical Icon Set (Stroke Rounded)
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  MEDICAL_ICON_PATHS,
  resolveSpecialtyIconName,
} from "../components/icons/medical";

const names = Object.keys(MEDICAL_ICON_PATHS);
assert.equal(names.length, 49, `Expected 49 curated medical icons, got ${names.length}`);

const svgDir = path.resolve("assets/uix-medical-icons");
for (const name of names) {
  const paths = MEDICAL_ICON_PATHS[name as keyof typeof MEDICAL_ICON_PATHS];
  assert.ok(paths.length > 0, `Icon '${name}' must contain at least one path`);
  for (const d of paths) {
    assert.ok(d.startsWith("M"), `Icon '${name}' path must start with 'M'`);
  }
  const svgPath = path.join(svgDir, `${name}.svg`);
  assert.ok(fs.existsSync(svgPath), `Missing source SVG: ${svgPath}`);
  const svg = fs.readFileSync(svgPath, "utf8");
  assert.ok(svg.includes('stroke="currentColor"'), `SVG '${name}' must use currentColor`);
  assert.ok(svg.includes('viewBox="0 0 24 24"'), `SVG '${name}' must use 24x24 viewBox`);
  assert.doesNotMatch(svg, /#[0-9a-f]{3,6}|rgb\(/i, `SVG '${name}' must not hardcode colors`);
}

// Specialty resolver checks
assert.equal(resolveSpecialtyIconName("Cardiology"), "heart-pulse");
assert.equal(resolveSpecialtyIconName("Dental Care"), "tooth");
assert.equal(resolveSpecialtyIconName("Orthopaedics & Joint"), "bone");
assert.equal(resolveSpecialtyIconName("Paediatrics"), "baby-check");
assert.equal(resolveSpecialtyIconName("Gynaecology & Maternity"), "pregnant-woman");
assert.equal(resolveSpecialtyIconName("Neurology"), "brain");
assert.equal(resolveSpecialtyIconName("ENT Specialist"), "ear");
assert.equal(resolveSpecialtyIconName("Dermatology"), "skin");
assert.equal(resolveSpecialtyIconName("Diabetology"), "blood-sugar");
assert.equal(resolveSpecialtyIconName("Unknown Department"), "stethoscope");

console.log(`PASS: ${names.length} UIX medical icons + specialty resolver verified`);
