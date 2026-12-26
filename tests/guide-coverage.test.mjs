import assert from "node:assert/strict";
import fs from "node:fs";
import nodePath from "node:path";
import test from "node:test";
import { OMNIRELAY_MASTER_KNOWLEDGE, searchMasterKnowledge } from "../lib/omni-relay-knowledge-corpus.ts";
import { guideContextForConversation, guideSystemPrompt } from "../lib/omni-relay-guide.ts";

const ROOT = process.cwd();

test("Every healthcare & doctor sidebar route is covered in OMNIRELAY_MASTER_KNOWLEDGE with no duplicate IDs", () => {
  const navSrc = fs.readFileSync(nodePath.join(ROOT, "components/app-shell/nav-config.ts"), "utf8");

  // Extract navGroups and doctorNavGroups hrefs (strip query string)
  const healthcareSectionMatch = navSrc.match(
    /export const navGroups:[\s\S]*?\n\];/
  );
  const doctorSectionMatch = navSrc.match(
    /export const doctorNavGroups:[\s\S]*?\n\];/
  );
  assert.ok(healthcareSectionMatch && doctorSectionMatch, "Nav sections must parse cleanly");

  const hrefRegex = /"(\/app(?:\/[^"?]*)?)/g;
  const requiredRoutes = new Set();
  for (const section of [healthcareSectionMatch[0], doctorSectionMatch[0]]) {
    let m;
    while ((m = hrefRegex.exec(section)) !== null) {
      requiredRoutes.add(m[1]);
    }
  }

  const coveredPaths = new Set();
  const seenIds = new Set();
  for (const card of OMNIRELAY_MASTER_KNOWLEDGE) {
    assert.equal(seenIds.has(card.id), false, `Duplicate KnowledgeCard id detected: ${card.id}`);
    seenIds.add(card.id);
    for (const p of card.paths) {
      coveredPaths.add(p.split("?")[0]);
    }
  }

  for (const route of requiredRoutes) {
    assert.equal(
      coveredPaths.has(route),
      true,
      `Route "${route}" in nav-config.ts is missing from OMNIRELAY_MASTER_KNOWLEDGE`
    );
  }
});

test("Golden clinic & doctor queries retrieve the exact intended module cards cleanly", () => {
  const goldenCases = [
    {
      query: "Doctor is running 30 minutes late with walk-in patients ahead, how do we inform everyone?",
      pathname: "/app",
      expectedId: "quick-actions-command-bar",
    },
    {
      query: "How do we manage pediatric vaccine schedules, cold-chain expiry lots, and QR certificates?",
      pathname: "/app/vaccines",
      expectedId: "vaccines-immunization-cold-chain",
    },
    {
      query: "What happens when a patient call drops or hits busy carrier tone?",
      pathname: "/app/action-centre",
      expectedId: "missed-call-recovery-pipeline",
    },
    {
      query: "How much are the monthly plans and does Synthycon add WhatsApp API markup?",
      pathname: "/app/billing",
      expectedId: "pricing-plans-myna-voice",
    },
    {
      query: "How do visiting doctors access only their own chambers without seeing clinic admin tabs?",
      pathname: "/app/my-chambers",
      expectedId: "visiting-doctor-my-chambers",
    },
    {
      query: "How do patients check blood report OCR high uric acid watchlist or vitals?",
      pathname: "/app/care-plans",
      expectedId: "care-pass-vitals-lab-loop",
    },
    {
      query: "Where do we see Weekly AI Search GEO AEO audits and Google review Zero-PHI replies?",
      pathname: "/app/reviews",
      expectedId: "reviews-geo-aeo-radar",
    },
  ];

  for (const tc of goldenCases) {
    const results = searchMasterKnowledge(tc.query, tc.pathname);
    assert.ok(results.length > 0, `Expected search results for: ${tc.query}`);
    assert.equal(
      results[0].id,
      tc.expectedId,
      `Expected top card "${tc.expectedId}" for query "${tc.query}", got "${results[0].id}"`
    );

    const conv = guideContextForConversation(tc.pathname, tc.query, []);
    const sysPrompt = guideSystemPrompt(conv.primary, conv.related);
    assert.match(sysPrompt, /COMPLETE SYNTHYCON FEATURE & ROUTE MAP/);
    assert.match(sysPrompt, /\[\[GO:/);
    assert.equal(sysPrompt.includes("2026-09-13"), false, "Stale review date must never appear in Guide prompt");
  }
});
