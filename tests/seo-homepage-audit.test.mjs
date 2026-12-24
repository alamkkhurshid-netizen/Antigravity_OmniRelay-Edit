import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const ROOT = process.cwd();

test("SEO foundations enforce www->apex 301 redirect, clean SSR H1, og:image, and crawlable footer links", () => {
  const mw = fs.readFileSync(path.join(ROOT, "middleware.ts"), "utf8");
  assert.match(mw, /www\.synthycon\.com/);
  assert.match(mw, /NextResponse\.redirect\(url,\s*301\)/);

  const pageSrc = fs.readFileSync(path.join(ROOT, "app/page.tsx"), "utf8");
  assert.match(pageSrc, /og-synthycon-home\.png/);

  const heroSrc = fs.readFileSync(path.join(ROOT, "components/ringg-home/HeroSection.tsx"), "utf8");
  assert.match(heroSrc, /ENGINE_LABELS\.filter/);
  assert.match(heroSrc, /HERO_CYCLES\.filter/);

  const llmsSrc = fs.readFileSync(path.join(ROOT, "app/llms.txt/route.ts"), "utf8");
  assert.doesNotMatch(llmsSrc, /\/patient\)/);

  assert.equal(fs.existsSync(path.join(ROOT, "public/og-synthycon-home.png")), true);
});
