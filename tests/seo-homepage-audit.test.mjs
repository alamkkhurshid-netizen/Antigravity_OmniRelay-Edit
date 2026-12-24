import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();

test("SEO & GEO foundations enforce www->apex 301 redirect, AI Voice Agent H1, FAQPage JSON-LD, solution spokes, and >=12px mobile fonts", () => {
  const mw = fs.readFileSync(path.join(ROOT, "middleware.ts"), "utf8");
  assert.match(mw, /www\.synthycon\.com/);
  assert.match(mw, /NextResponse\.redirect\(url,\s*301\)/);

  const pageSrc = fs.readFileSync(path.join(ROOT, "app/page.tsx"), "utf8");
  assert.match(pageSrc, /og-synthycon-home\.png/);
  assert.match(pageSrc, /FAQPage/);
  assert.match(pageSrc, /hasOfferCatalog/);
  assert.match(pageSrc, /AI Voice Agent & WhatsApp Automation/);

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
  assert.match(llmsSrc, /ivf-fertility-automation/);
  assert.match(llmsSrc, /ai-voice-agent/);

  const sub12Files = fs
    .readdirSync(path.join(ROOT, "components/ringg-home"))
    .filter((f) => f.endsWith(".tsx"))
    .filter((f) => /\btext-\[(?:8|9|10|10\.5|11|11\.5)px\]/.test(
      fs.readFileSync(path.join(ROOT, "components/ringg-home", f), "utf8")
    ));
  assert.deepEqual(sub12Files, [], `Expected >=12px mobile fonts across homepage components, found: ${sub12Files.join(", ")}`);

  assert.equal(fs.existsSync(path.join(ROOT, "public/og-synthycon-home.png")), true);
});
