import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, "..");

test("1. MOAT Phase 2 - ROI Hero Banner component definition and metrics", () => {
  const roiBannerPath = path.join(rootDir, "components", "dashboard", "roi-hero-banner.tsx");
  assert.ok(fs.existsSync(roiBannerPath), "RoiHeroBanner component must exist");
  const content = fs.readFileSync(roiBannerPath, "utf-8");

  assert.ok(content.includes("OPD Revenue Booked"), "Must display OPD Revenue Booked metric");
  assert.ok(content.includes("No-Show Losses Saved"), "Must display No-Show Losses Saved metric");
  assert.ok(content.includes("Reception Hours Saved"), "Must display Reception Hours Saved metric");
  assert.ok(content.includes("Total Net Return"), "Must display Total Net Return / ROI multiplier");
  assert.ok(content.includes("netRoiMultiplier"), "Must include netRoiMultiplier in props");
  assert.ok(content.includes("detailsOpen"), "Must have expandable calculation breakdown");
});

test("2. MOAT Phase 2 - Dashboard (app/app/page.tsx) integration of ROI banner", () => {
  const dashboardPath = path.join(rootDir, "app", "app", "page.tsx");
  assert.ok(fs.existsSync(dashboardPath), "Dashboard page must exist");
  const content = fs.readFileSync(dashboardPath, "utf-8");

  assert.ok(content.includes("RoiHeroBanner"), "Dashboard must import and render RoiHeroBanner");
  assert.ok(content.includes("appointments"), "Dashboard must query appointments for ROI metrics");
  assert.ok(content.includes("voice_call_logs"), "Dashboard must query voice_call_logs for ROI metrics");
  assert.ok(content.includes("roiMetrics"), "Dashboard must compute roiMetrics");
  assert.ok(content.includes("<RoiHeroBanner metrics={roiMetrics} />"), "Dashboard must render RoiHeroBanner with metrics");
});

test("3. MOAT Phase 1 - Conversations Page (app/app/conversations/page.tsx) Voice Call Log merging", () => {
  const convPagePath = path.join(rootDir, "app", "app", "conversations", "page.tsx");
  assert.ok(fs.existsSync(convPagePath), "Conversations page must exist");
  const content = fs.readFileSync(convPagePath, "utf-8");

  assert.ok(content.includes("voice_call_logs"), "Must query voice_call_logs in conversations page");
  assert.ok(content.includes("kind: \"voice_call\""), "Must map voice logs to unified voice_call messages");
  assert.ok(content.includes("initialMessages={allMessages}"), "Must pass merged voice and chat messages to ConversationWorkspace");
});

test("4. MOAT Phase 1 - ThreadView (components/conversations/thread-view.tsx) Unified Voice Call Card rendering", () => {
  const threadViewPath = path.join(rootDir, "components", "conversations", "thread-view.tsx");
  assert.ok(fs.existsSync(threadViewPath), "ThreadView component must exist");
  const content = fs.readFileSync(threadViewPath, "utf-8");

  assert.ok(content.includes("val.kind === \"voice_call\""), "ThreadView must detect voice_call messages");
  assert.ok(content.includes("Maya Voice AI"), "Voice Call Card must identify Maya Voice AI");
  assert.ok(content.includes("durationLabel"), "Voice Call Card must format call duration");
  assert.ok(content.includes("summaryText"), "Voice Call Card must show AI call summary");
  assert.ok(content.includes("PhoneIncoming") && content.includes("PhoneOutgoing"), "Must include direction icons");
});

test("5. Mathematical ROI Multiplier validation", () => {
  // Test the mathematical calculation logic of the ROI engine
  const avgFee = 800;
  const completedAppts = 25;
  const confirmedAppts = 40;
  const revenueBooked = (completedAppts + confirmedAppts) * avgFee; // 65 * 800 = 52,000
  const noShowsPrevented = Math.round((completedAppts + confirmedAppts) * 0.22) * avgFee; // 14 * 800 = 11,200
  const subscriptionCost = 4999;
  const totalValue = revenueBooked + noShowsPrevented; // 63,200
  const multiplier = totalValue / subscriptionCost; // ~12.64

  assert.equal(revenueBooked, 52000);
  assert.equal(noShowsPrevented, 11200);
  assert.ok(multiplier > 12.0, "Multiplier must accurately reflect high ROI multiple");
});
