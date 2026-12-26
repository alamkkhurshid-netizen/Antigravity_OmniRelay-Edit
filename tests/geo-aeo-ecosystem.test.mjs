import test from "node:test";
import assert from "node:assert/strict";
import {
  buildTopicPromptedReviewMessage,
  validateZeroPhiReviewReply,
} from "../lib/geo/zero-phi-reply.ts";
import {
  buildClinicEntityJsonLd,
  computeClinicTechnicalGeoScore,
} from "../lib/geo/schema-builder.ts";
import {
  buildLocalHealthcarePromptMatrix,
  detectFactDrift,
  evaluateEntityMentions,
  extractOpenAiResponseTextAndCitations,
} from "../lib/geo/audit-engine.ts";
import { classifyAiAttribution } from "../lib/geo/attribution.ts";
import { calculateGeoBundleQuote } from "../lib/billing/subscription.ts";

test("validateZeroPhiReviewReply blocks PHI, procedures, URLs, and offers", () => {
  assert.equal(
    validateZeroPhiReviewReply("Thank you for choosing us for your IVF transfer!").safe,
    false
  );
  assert.equal(
    validateZeroPhiReviewReply("Glad your MRI scan went smoothly. Get 10% off next visit!").safe,
    false
  );
  assert.equal(
    validateZeroPhiReviewReply("Visit https://clinic.com for follow-up").safe,
    false
  );
  assert.equal(
    validateZeroPhiReviewReply(
      "Thank you for your kind words! Our team appreciates your feedback on punctuality and comfort."
    ).safe,
    true
  );
});

test("buildTopicPromptedReviewMessage includes helpful prompt without gating", () => {
  const msg = buildTopicPromptedReviewMessage({
    customerName: "Riya",
    orgName: "Aurelia Clinic",
    landingUrl: "https://synthycon.com/r/abc",
  });
  assert.match(msg, /waiting time/i);
  assert.match(msg, /doctor clarity/i);
  assert.match(msg, /https:\/\/synthycon\.com\/r\/abc/);
});

test("buildClinicEntityJsonLd produces Schema.org MedicalClinic, Physician, Procedure & FAQPage", () => {
  const schema = buildClinicEntityJsonLd({
    id: "org-1",
    name: "Aurelia Fertility & Diagnostics",
    slug: "aurelia-salt-lake",
    category: "IVF & Diagnostics",
    phone: "+91 98300 00000",
    locations: [
      {
        id: "loc-1",
        name: "Salt Lake Branch",
        phone: "+91 98300 00000",
        address: { line1: "Sector V", city: "Kolkata", state: "WB", postal_code: "700091" },
        google_maps_url: "https://maps.google.com/?q=Aurelia",
      },
    ],
    doctors: [{ id: "d1", name: "Dr. Meera Sen", specialization: "Reproductive Medicine" }],
    services: [{ id: "s1", name: "First Consultation", price_paise: 100000, duration_minutes: 30 }],
    faqs: [{ question: "Do you support outstation patients?", answer: "Yes, via WhatsApp coordination." }],
  });

  assert.equal(schema["@context"], "https://schema.org");
  const types = schema["@graph"].map((n) => n["@type"]);
  assert.equal(types.includes("DiagnosticLab") || types.includes("MedicalClinic"), true);
  assert.equal(types.includes("Physician"), true);
  assert.equal(types.includes("MedicalProcedure"), true);
  assert.equal(types.includes("FAQPage"), true);
});

test("computeClinicTechnicalGeoScore scores readiness cleanly from 0 to 100", () => {
  const full = computeClinicTechnicalGeoScore({
    slug: "clinic-a",
    hasLocations: true,
    hasAddressAndPhone: true,
    hasGoogleReviewUrl: true,
    doctorCount: 3,
    serviceCount: 4,
    faqCount: 5,
    recentReviews30d: 12,
  });
  assert.equal(full.score, 100);

  const empty = computeClinicTechnicalGeoScore({
    slug: null,
    hasLocations: false,
    hasAddressAndPhone: false,
    hasGoogleReviewUrl: false,
    doctorCount: 0,
    serviceCount: 0,
    faqCount: 0,
    recentReviews30d: 0,
  });
  assert.equal(empty.score, 0);
});

test("evaluateEntityMentions and detectFactDrift parse AI answers cleanly", () => {
  const res = evaluateEntityMentions({
    text: "Top centres in Kolkata include Apollo Cradle, Aurelia Fertility Clinic in Salt Lake, and Indira IVF.",
    targetName: "Aurelia Fertility Clinic",
    competitors: ["Apollo Cradle", "Indira IVF"],
  });
  assert.equal(res.mentionedTarget, true);
  assert.equal(res.targetRank, 2);
  assert.deepEqual(res.competitorsMentioned, ["Apollo Cradle", "Indira IVF"]);

  const drift = detectFactDrift({
    engine: "openai",
    text: "Call them at +91 99999 88888 for Sunday timings.",
    targetPhone: "+91 98300 00000",
  });
  assert.equal(drift.length, 1);
  assert.equal(drift[0].field, "phone");
});

test("buildLocalHealthcarePromptMatrix includes Kolkata/Dhaka cross-border intent automatically", () => {
  const prompts = buildLocalHealthcarePromptMatrix({
    city: "Kolkata",
    locality: "Salt Lake",
    specialty: "IVF",
  });
  assert.equal(prompts.some((p) => p.id === "cross_border_dhaka"), true);
  assert.equal(prompts.some((p) => p.language === "bn"), true);
});

test("classifyAiAttribution maps AI referrers & UTM tags accurately", () => {
  assert.equal(classifyAiAttribution({ referrer: "https://chatgpt.com/share/123" }).channel_group, "chatgpt");
  assert.equal(classifyAiAttribution({ referrer: "https://www.perplexity.ai/search/1" }).channel_group, "perplexity");
  assert.equal(classifyAiAttribution({ utmSource: "google_maps", utmMedium: "gbp_post" }).channel_group, "google_maps");
  assert.equal(classifyAiAttribution({ source: "whatsapp" }).channel_group, "whatsapp");
});

test("extractOpenAiResponseTextAndCitations extracts text & deduped annotations from raw REST Responses output", () => {
  const rawRestPayload = {
    output: [
      { type: "web_search_call" },
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: "Top clinic is IRM Kolkata in Salt Lake.",
            annotations: [
              { type: "url_citation", url: "https://irmkolkata.org" },
              { type: "url_citation", url: "https://irmkolkata.org" },
              { type: "url_citation", url: "https://google.com/maps" },
            ],
          },
        ],
      },
    ],
  };
  const parsed = extractOpenAiResponseTextAndCitations(rawRestPayload);
  assert.equal(parsed.text, "Top clinic is IRM Kolkata in Salt Lake.");
  assert.deepEqual(parsed.citations, ["https://irmkolkata.org", "https://google.com/maps"]);
});

test("calculateGeoBundleQuote computes standalone, bundled discounts, and multi-branch totals", () => {
  const standalone = calculateGeoBundleQuote({ planId: "geo_standalone", branchCount: 1 });
  assert.equal(standalone.totalBasePaise, 499900);
  assert.equal(standalone.geoIncludedNatively, true);

  const proBundled = calculateGeoBundleQuote({ planId: "pro_growth", includeGeoAddon: true, branchCount: 1 });
  assert.equal(proBundled.geoAddonPaise, 349900);
  assert.equal(proBundled.bundleSavingsPaise, 150000);
  assert.equal(proBundled.totalBasePaise, 849800);

  const voiceBundled2Br = calculateGeoBundleQuote({ planId: "voice_starter", includeGeoAddon: true, branchCount: 2 });
  assert.equal(voiceBundled2Br.geoAddonPaise, 399900);
  assert.equal(voiceBundled2Br.extraBranchCount, 1);
  assert.equal(voiceBundled2Br.totalBasePaise, 299900 + 399900 + 299900);

  const flagship4Br = calculateGeoBundleQuote({ planId: "specialty_flagship", branchCount: 4 });
  assert.equal(flagship4Br.geoIncludedNatively, true);
  assert.equal(flagship4Br.extraBranchCount, 1);
  assert.equal(flagship4Br.totalBasePaise, 2199900 + 249900);
});
