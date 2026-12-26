import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();

test("SEO & GEO foundations enforce www->apex 301 redirect, AI Voice Agent H1, FAQPage JSON-LD, solution spokes, and >=12px mobile fonts", () => {
  const mw = fs.readFileSync(path.join(ROOT, "middleware.ts"), "utf8");
  assert.match(mw, /www\.synthycon\.com/);
  assert.match(mw, /omnirelay\.app/);
  assert.match(mw, /omnirelay\.in/);
  assert.match(mw, /NextResponse\.redirect\(url,\s*301\)/);

  const pageSrc = fs.readFileSync(path.join(ROOT, "app/page.tsx"), "utf8");
  assert.match(pageSrc, /og-synthycon-home\.png/);
  assert.match(pageSrc, /FAQPage/);
  assert.match(pageSrc, /hasOfferCatalog/);
  assert.match(pageSrc, /Synthycon — AI Voice, WhatsApp & GEO Revenue Engine/);
  assert.match(pageSrc, /contactPoint/);
  assert.match(pageSrc, /potentialAction/);
  assert.match(pageSrc, /dateModified/);
  assert.match(pageSrc, /screenshot:/);

  const layoutSrc = fs.readFileSync(path.join(ROOT, "app/layout.tsx"), "utf8");
  assert.match(layoutSrc, /Skip to content/);
  assert.match(layoutSrc, /fonts\.googleapis\.com/);

  assert.match(mw, /Cross-Origin-Opener-Policy/);
  assert.match(mw, /X-XSS-Protection/);
  assert.equal(fs.existsSync(path.join(ROOT, "public/.well-known/security.txt")), true);

  const sitemapSrc = fs.readFileSync(path.join(ROOT, "app/sitemap.ts"), "utf8");
  assert.match(sitemapSrc, /\/book-a-demo/);

  const heroSrc = fs.readFileSync(path.join(ROOT, "components/ringg-home/HeroSection.tsx"), "utf8");
  assert.match(heroSrc, /ENGINE_LABELS\.filter/);
  assert.match(heroSrc, /HERO_CYCLES\.filter/);
  assert.match(heroSrc, /Synthycon AI Voice Agent/);

  const solutionsSrc = fs.readFileSync(path.join(ROOT, "lib/seo-solutions.ts"), "utf8");
  for (const slug of [
    "ai-voice-agent",
    "whatsapp-business-automation",
    "healthcare-automation",
    "ivf-fertility-automation",
    "dental-clinic-automation",
    "diagnostic-lab-automation",
    "geo-ai-visibility",
  ]) {
    assert.ok(solutionsSrc.includes(`"${slug}"`), `Missing solution slug: ${slug}`);
  }

  const llmsSrc = fs.readFileSync(path.join(ROOT, "app/llms.txt/route.ts"), "utf8");
  assert.doesNotMatch(llmsSrc, /\/patient\)/);
  assert.doesNotMatch(llmsSrc, /25\+ packs/);
  assert.match(llmsSrc, /isEligiblePublicClinicEntity/);
  assert.match(llmsSrc, /ivf-fertility-automation/);
  assert.match(llmsSrc, /ai-voice-agent/);

  assert.match(sitemapSrc, /isEligiblePublicClinicEntity/);
  assert.doesNotMatch(pageSrc, /"https:\/\/omnirelay\.app"/);

  for (const rel of [
    "components/ringg-home/TechStackSection.tsx",
    "components/ringg-home/LoginFeatureShowcase.tsx",
    "app/login/page.tsx",
  ]) {
    const src = fs.readFileSync(path.join(ROOT, rel), "utf8");
    assert.doesNotMatch(src, /600ms/i, `Remove unsubstantiated 600ms claim in ${rel}`);
  }

  const sub12Files = fs
    .readdirSync(path.join(ROOT, "components/ringg-home"))
    .filter((f) => f.endsWith(".tsx"))
    .filter((f) => /\btext-\[(?:8|9|10|10\.5|11|11\.5)px\]/.test(
      fs.readFileSync(path.join(ROOT, "components/ringg-home", f), "utf8")
    ));
  assert.deepEqual(sub12Files, [], `Expected >=12px mobile fonts across homepage components, found: ${sub12Files.join(", ")}`);

  for (const f of fs.readdirSync(path.join(ROOT, "components/ringg-home")).filter((x) => x.endsWith(".tsx"))) {
    const content = fs.readFileSync(path.join(ROOT, "components/ringg-home", f), "utf8");
    assert.doesNotMatch(
      content,
      /Sentiment-Gated|Feedback Guard|Review Protection|Review Guard|108 emergency guidance|GIST lock/i,
      `Found banned liability/jargon copy in components/ringg-home/${f}`
    );
  }

  // Guardrail against liability claims, price contradictions, and missing trust routes
  const clinicsEd = fs.readFileSync(path.join(ROOT, "components/clinics/clinics-editorial.tsx"), "utf8");
  const pricingMat = fs.readFileSync(path.join(ROOT, "components/pricing/PricingPlansMatrix.tsx"), "utf8");
  const alts = fs.readFileSync(path.join(ROOT, "lib/seo-alternatives.ts"), "utf8");
  const pillars = fs.readFileSync(path.join(ROOT, "lib/clinic-pillars-data.ts"), "utf8");
  for (const text of [clinicsEd, alts, pillars]) {
    assert.doesNotMatch(text, /Sentiment-Gated|Feedback Guard|Review Protection|Review Guard|108 emergency guidance|GIST lock/i);
  }
  assert.doesNotMatch(clinicsEd, /₹8,000/);
  assert.match(clinicsEd, /₹14,999/);
  assert.match(clinicsEd, /Illustrative — sample data/);
  assert.match(pricingMat, /₹249\/month \(₹2,988\/year\)/);

  const contactPage = fs.readFileSync(path.join(ROOT, "app/contact/page.tsx"), "utf8");
  const securityPage = fs.readFileSync(path.join(ROOT, "app/security/page.tsx"), "utf8");
  assert.match(contactPage, /THERASYNERGY BIOMEDEX LLP/);
  assert.match(contactPage, /ACJ-4420/);
  assert.match(contactPage, /93304\s?83304/);
  assert.match(securityPage, /THERASYNERGY BIOMEDEX LLP/);

  assert.equal(fs.existsSync(path.join(ROOT, "public/og-synthycon-home.png")), true);

  // SEO Phase 2: standalone calculator, 0% markup pillar, /learn hub & articles, Bengali/Kolkata pages, expanded Wati guide
  assert.equal(fs.existsSync(path.join(ROOT, "app/tools/vaccination-schedule-calculator/page.tsx")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "app/0-percent-whatsapp-markup/page.tsx")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "app/learn/page.tsx")), true);
  assert.equal(fs.existsSync(path.join(ROOT, "app/learn/[slug]/page.tsx")), true);
  assert.match(solutionsSrc, /"ai-receptionist-bengali"/);
  assert.match(solutionsSrc, /"clinic-voice-agent-kolkata"/);
  assert.match(alts, /deepGuide/);
  assert.match(sitemapSrc, /0-percent-whatsapp-markup/);
  assert.match(sitemapSrc, /vaccination-schedule-calculator/);
  assert.match(sitemapSrc, /SEO_LEARN_ARTICLES/);
  assert.match(llmsSrc, /0-percent-whatsapp-markup/);
  assert.match(llmsSrc, /vaccination-schedule-calculator/);
  const globalReadySrc = fs.readFileSync(path.join(ROOT, "components/ringg-home/GlobalHealthcareReadySection.tsx"), "utf8");
  assert.match(globalReadySrc, /Maya on the Myna Voice Engine/);
});
