import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

test("collect-arrive GET + POST enforce active assignment, RBAC-before-409, !canCollect early return, and NO_STORE_HEADERS", () => {
  const src = readFileSync(
    path.join(process.cwd(), "app/api/appointments/collect-arrive/route.ts"),
    "utf8"
  );
  assert.match(src, /export async function GET\(request: Request\)/);
  assert.match(src, /export async function POST\(request: Request\)/);
  assert.match(src, /NO_STORE_HEADERS/);
  assert.match(src, /\.eq\("active", true\)\s*\.order\("created_at", \{ ascending: false \}\)/);
  assert.match(src, /if \(!canCollect\) \{[\s\S]*paymentStatus: null,[\s\S]*depositPaidBalanceDue: false/);
  assert.match(src, /Number\.isInteger\(overrideRow\.price_paise\)/);

  const postStart = src.indexOf("export async function POST(");
  const postSrc = src.slice(postStart);
  const rbacIdx = postSrc.indexOf('reason: "collection_not_permitted"');
  const depositIdx = postSrc.indexOf('reason: "deposit_paid_balance_due"');
  const feeNullIdx = postSrc.indexOf('reason: "fee_not_configured"');
  assert.ok(rbacIdx > 0 && depositIdx > rbacIdx && feeNullIdx > rbacIdx);
});

test("CollectArriveSheet stops click bubbling, fails closed, guards aborted GET & stale POST, and blocks Escape/submit while loading", () => {
  const src = readFileSync(
    path.join(process.cwd(), "components/appointments/collect-arrive-sheet.tsx"),
    "utf8"
  );
  assert.match(src, /ev\.stopPropagation\(\);/);
  assert.match(src, /data-state=\{open \? "open" : "closed"\}/);
  assert.match(src, /ev\.preventDefault\(\);/);
  assert.match(src, /useState<OfflineCollectionMethod>\("none"\)/);
  assert.match(src, /useState\(false\);\s*const \[error/);
  assert.match(src, /const submitDisabled =/);
  assert.match(src, /busy \|\|\s*loadingFee \|\|/);
  assert.match(src, /if \(controller\.signal\.aborted\) return;/);
  assert.match(src, /activeIdRef\.current !== targetId/);
  assert.match(src, /Fee check failed\. Arrive Only is still available\./);
  assert.match(src, /encodeURIComponent\(appointmentId\)/);
  assert.doesNotMatch(src, /\bSparkles\b|\bBot\b|\u2014/);
});

test("AppointmentDrawer guards Escape, prevents stale onCompleted, refreshes router, and preserves Mark Arrived", () => {
  const src = readFileSync(
    path.join(process.cwd(), "components/appointments/appointment-drawer.tsx"),
    "utf8"
  );
  assert.match(src, /label: "Mark Arrived"/);
  assert.match(src, /onClick: \(\) => updateStatus\(activeAppointment\.id, "arrived"\)/);
  assert.match(src, /if \(cancelDialogOpen \|\| moreMenuOpen \|\| collectArriveOpen\) return;/);
  assert.match(src, /lastAppointmentIdRef\.current !== res\.appointmentId/);
  assert.match(src, /router\.refresh\(\)/);
  assert.match(src, /Collect Fee &amp; Arrive/);
  assert.match(src, /<CollectArriveSheet/);
});
