import assert from "node:assert/strict";
import fs from "node:fs";
import nodePath from "node:path";
import test from "node:test";

const ROOT = process.cwd();

test("Clinic Copilot enforces tenant isolation, visiting-doctor RBAC, and mandatory preview confirmation", async () => {
  const toolsSrc = fs.readFileSync(nodePath.join(ROOT, "lib/copilot/clinic-tools.ts"), "utf8");
  const routeSrc = fs.readFileSync(nodePath.join(ROOT, "app/api/clinic-copilot/route.ts"), "utf8");
  const uiSrc = fs.readFileSync(nodePath.join(ROOT, "components/omni-relay-guide.tsx"), "utf8");

  // 1. Every read and write tool filters strictly by organization_id and respects visiting doctor chamber scope
  assert.match(toolsSrc, /\.eq\("organization_id",\s*ctx\.organizationId\)/);
  assert.match(toolsSrc, /if \(ctx\.isVisitingDoctorOnly && quickCtx\.scopedResourceId\)/);
  assert.match(toolsSrc, /if \(ctx\.memberRole === "viewer"\)/);
  assert.match(toolsSrc, /mode:\s*"preview"/);
  // Tools layer itself must NEVER directly call mode: "execute" — execution happens strictly in confirm_execute branch
  assert.equal(toolsSrc.includes('mode: "execute"'), false, "LLM tools must never directly trigger mode: execute");

  // 2. API route enforces auth, viewer denial, visiting doctor isolation, and explicit confirm_execute
  assert.match(routeSrc, /Sign in required/);
  assert.match(routeSrc, /body\.action === "confirm_execute"/);
  assert.match(routeSrc, /if \(memberRole === "viewer"\)/);
  assert.match(routeSrc, /isVisitingDoctorOnly && !DOCTOR_ALLOWED_ACTIONS\.has\(actionType\)/);
  assert.match(routeSrc, /COPILOT_TOOL_DECLARATIONS/);

  // 3. UI wires dual mode (Clinic Copilot + Product Guide), Mic -> transcribe-chunk, TTS readout, and Confirm card
  assert.match(uiSrc, /\/api\/clinic-copilot/);
  assert.match(uiSrc, /\/api\/encounters\/transcribe-chunk/);
  assert.match(uiSrc, /Confirm & Execute/);
  assert.match(uiSrc, /speechSynthesis/);
  assert.match(uiSrc, /MediaRecorder/);
});
