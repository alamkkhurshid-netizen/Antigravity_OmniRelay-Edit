import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const read = (rel) => readFileSync(path.join(root, rel), "utf8");

test("Ringg-style Synthycon staging homepage renders all sections using Synthycon assets", () => {
  const home = read("app/page.tsx");
  for (const comp of [
    "Navbar",
    "HeroSection",
    "UseCasesSection",
    "GlobalHealthcareReadySection",
    "RevenueLeakRealitySection",
    "CareContinuumSection",
    "TechStackSection",
    "IntegrationsGridSection",
    "WorkflowAndChannelsSection",
    "SecuritySection",
    "CtaFaqFooterSection",
  ]) {
    assert.match(home, new RegExp(`<${comp}\\s*/>`), `app/page.tsx must render <${comp} />`);
  }

  const nav = read("components/ringg-home/Navbar.tsx");
  const footer = read("components/ringg-home/CtaFaqFooterSection.tsx");
  assert.match(nav, /\/brand\/logos\/synthycon-logo\.svg/);
  assert.match(footer, /\/brand\/logos\/synthycon-logo-reverse\.svg/);
  assert.doesNotMatch(
    nav + footer.replace(/Synthycon vs Ringg AI/gi, "") + home,
    /Ringg AI|Ringg\.AI|Stoic AI|admin@ringg\.ai/i
  );

  const hero = read("components/ringg-home/HeroSection.tsx");
  const useCases = read("components/ringg-home/UseCasesSection.tsx");
  const healthcare = read("components/ringg-home/GlobalHealthcareReadySection.tsx");
  const revenueReality = read("components/ringg-home/RevenueLeakRealitySection.tsx");
  const continuum = read("components/ringg-home/CareContinuumSection.tsx");
  const integrations = read("components/ringg-home/IntegrationsGridSection.tsx");
  const workflow = read("components/ringg-home/WorkflowAndChannelsSection.tsx");
  const techStack = read("components/ringg-home/TechStackSection.tsx");
  const security = read("components/ringg-home/SecuritySection.tsx");
  const alternatives = read("lib/seo-alternatives.ts");
  const flowApi = read("app/api/custom-flow-inquiries/route.ts");
  const supportApi = read("app/api/support/ticket/route.ts");
  const otpApi = read("app/api/sandbox/otp/request/route.ts");
  const liveDemoApi = read("app/api/sandbox/live-demo/route.ts");
  const aboutPage = read("app/about/page.tsx");
  const pricingPage = read("app/pricing/page.tsx");
  const pricingMatrix = read("components/pricing/PricingPlansMatrix.tsx");
  const loginPage = read("app/login/page.tsx");
  const loginForm = read("app/login/login-form.tsx");
  const globalsCss = read("app/globals.css");
  const layout = read("app/layout.tsx");
  const legacyHome = read("app/legacy-home/page.tsx");
  assert.match(legacyHome, /from "@\/components\/landing"/);
  assert.match(legacyHome, /index:\s*false/);
  assert.match(nav, /bg-\[#4F46E5\]/);
  assert.match(nav, /Try Live Demo/);
  const navSolutionsBlock = nav.match(/const SOLUTION_ITEMS = \[[\s\S]*?\];/)?.[0] ?? "";
  assert.doesNotMatch(navSolutionsBlock, /\/alternatives/, "Solutions dropdown must not show competitor vs links");
  assert.match(navSolutionsBlock, /Hospital & Clinic/);
  assert.doesNotMatch(navSolutionsBlock, /Retail|Hospitality|Diagnostic/);
  assert.match(layout, /\/favicon\.svg\?v=4/);
  assert.match(layout, /Outcome-Led Revenue Growth/);
  assert.doesNotMatch(layout, /maximumScale:\s*1/);
  const heroCluster = read("components/ringg-home/HeroStackLogoCluster.tsx");
  const splash = read("components/ringg-home/SynthyconSplash.tsx");
  assert.match(home, /<SynthyconSplash\s*\/>/);
  assert.match(splash, /#FAFBFD/);
  assert.match(splash, /OUTCOME-LED REVENUE ARCHITECTURE/);
  assert.match(splash, /-translate-y-full/);
  assert.match(globalsCss, /overscroll-behavior-y:\s*none/);
  assert.match(globalsCss, /synUpperAssemble/);
  assert.match(globalsCss, /synthycon-splash-curtain/);
  assert.match(hero, /HeroStackLogoCluster/);
  assert.match(heroCluster, /\/logos\/whatsapp\.svg/);
  assert.match(heroCluster, /\/logos\/shopify\.svg/);
  assert.match(heroCluster, /\/logos\/google-sheets\.svg/);
  assert.match(heroCluster, /instagram/);
  assert.match(heroCluster, /google/);
  assert.match(pricingPage, /HeroStackLogoCluster/);
  assert.match(pricingPage, /PricingPlansMatrix/);
  assert.match(pricingMatrix, /GlareHover/);
  assert.match(pricingMatrix, /MagicCard/);
  assert.match(pricingMatrix, /NumberTicker/);
  assert.doesNotMatch(aboutPage, /HeroStackLogoCluster/);
  assert.match(aboutPage, /BentoGrid/);
  assert.match(aboutPage, /MagicCard/);
  assert.match(aboutPage, /Navbar/);
  assert.match(aboutPage, /SiteFooter/);
  assert.match(pricingMatrix, /xl:grid-cols-4/);
  assert.match(pricingMatrix, /INR \(India\)/);
  assert.match(pricingMatrix, /USD \(Global\)/);
  assert.match(pricingMatrix, /14999/);
  assert.doesNotMatch(pricingMatrix + pricingPage, /8,?000/);
  assert.match(pricingMatrix, /Enterprise/);
  assert.match(pricingMatrix, /Talk to us/);
  assert.match(pricingMatrix, /7-day free trial/);
  assert.match(pricingMatrix, /trial=7d/);
  assert.ok(
    pricingMatrix.indexOf("Pay-As-You-Go Model") < pricingMatrix.indexOf("Custom Scale &amp; Dedicated SLA"),
    "Pay-As-You-Go must come after the 4 core plans and before Enterprise"
  );
  assert.ok(
    pricingMatrix.indexOf("Visiting Doctor DOC-ID") > pricingMatrix.indexOf("Pay-As-You-Go Model"),
    "Visiting Doctor DOC-ID and Care Pass must appear below Pay-As-You-Go"
  );
  const brand = read("components/brand.tsx");
  const topBar = read("components/app-shell/top-bar.tsx");
  const demoPage = read("app/book-a-demo/page.tsx");
  const demoForm = read("components/ringg-home/DemoContactForm.tsx");
  const contactDemoApi = read("app/api/contact-demo/route.ts");
  const autoPopup = read("components/ringg-home/AutoLeadPopup.tsx");
  const cookieBanner = read("components/ringg-home/CookieConsentBanner.tsx");
  assert.match(brand, /MainSiteLink/);
  assert.match(brand, /synthycon\.com/);
  assert.match(topBar, /<Brand compact className="lg:hidden/);
  assert.match(loginPage, /bg-\[#071426\]/);
  assert.match(loginForm, /bg-\[#4F46E5\]/);
  assert.doesNotMatch(loginPage + loginForm, /#087fb9/);
  assert.match(aboutPage, /connect@synthycon\.com/);
  assert.match(loginPage, /support@synthycon\.com/);
  assert.doesNotMatch(loginPage, /connect@synthycon\.com/);
  assert.match(footer, /support@synthycon\.com/);
  assert.doesNotMatch(footer, /connect@synthycon\.com/);
  assert.match(flowApi, /connect@synthycon\.com/);
  assert.match(supportApi, /connect@synthycon\.com/);
  assert.match(otpApi, /connect@synthycon\.com/);
  assert.match(liveDemoApi, /connect@synthycon\.com/);
  assert.match(contactDemoApi, /connect@synthycon\.com/);
  assert.match(nav, /setDemoModalOpen\(true\)/);
  assert.match(nav, /createPortal/);
  assert.match(pricingMatrix, /bg-sky-50/);
  assert.match(pricingMatrix, /bg-teal-50/);
  assert.match(pricingMatrix, /bg-indigo-50/);
  assert.match(pricingMatrix, /Pay-As-You-Go Model/);
  assert.match(hero, /\/showcase\/calls-live\.webp/);
  assert.match(hero, /\/showcase\/care-pass\.webp/);
  assert.match(hero, /\/showcase\/whatsapp-rx\.webp/);
  assert.match(pricingMatrix, /6\.50/);
  assert.match(pricingMatrix, /5\.99/);
  assert.match(pricingMatrix, /5\.49/);
  assert.match(pricingPage, /DemoContactForm/);
  assert.match(demoPage, /DemoContactForm/);
  assert.match(demoForm, /Schedule a Call/);
  assert.match(demoForm, /Share Your Details/);
  assert.match(demoForm, /919330483304/);
  assert.match(demoForm, /wa\.me/);
  assert.match(demoForm, /mailto:connect@synthycon\.com/);
  assert.doesNotMatch(demoForm, /support@synthycon\.com/);
  assert.match(demoForm, /https:\/\/cal\.com\/synthycon\/connect/);
  assert.match(demoForm, /Google Meet/);
  assert.match(demoForm, /Zoom/);
  assert.match(autoPopup, /60_000/);
  assert.match(autoPopup, /synthycon_lets_talk_closed_v1/);
  assert.match(cookieBanner, /Manage/);
  assert.match(cookieBanner, /Okay/);
  assert.doesNotMatch(
    aboutPage + footer + flowApi + supportApi + otpApi + liveDemoApi + loginPage,
    /khurshid\.alam@synthycon\.com/i,
    "Personal founder email must not appear in public links or form alerts"
  );
  assert.match(hero, /synthycon-roller-mask/);
  assert.match(hero, /\+91/);
  assert.match(hero, /OUTCOME-LED REVENUE ARCHITECTURE/);
  assert.match(hero, /Global Voice & WhatsApp Ready/);
  assert.match(hero, /attended/i);
  assert.match(hero, /satisfied/i);
  assert.match(hero, /revisits, referrals/i);
  assert.match(hero, /#revenue-reality/);
  assert.match(hero, /Customer Satisfaction/);
  assert.match(hero, /Client Satisfaction/);
  assert.match(hero, /Retail & E-Commerce/);
  assert.match(hero, /Hospitality Teams/);
  assert.match(hero, /Patient Care Pass/);
  assert.match(hero, /aspect-\[374\/820\]/);
  assert.match(hero, /CountryFlagSvg/);
  assert.doesNotMatch(hero, /\biPhone\b/i, "Hero should not contain iPhone brand text");
  assert.match(
    home,
    /<HeroSection\s*\/>\s*<RevenueLeakRealitySection\s*\/>/,
    "RevenueLeakRealitySection must sit immediately after HeroSection"
  );
  assert.match(healthcare, /clinics, hospitals &amp; diagnostics worldwide/i);
  assert.match(healthcare, /href="\/clinics"/);
  assert.match(healthcare, /30–500 Bed Hospitals/);
  assert.match(healthcare, /Dental, IVF/);
  assert.match(healthcare, /APAC · MEA · Europe · USA/);
  assert.match(revenueReality, /bg-\[#F8FAFC\]/);
  assert.match(revenueReality, /bg-\[#071426\]/);
  assert.match(revenueReality, /rose-400/);
  assert.match(revenueReality, /bg-\[#4F46E5\]/);
  assert.match(revenueReality, /The hidden cost of “we’ll call them back\.”/);
  assert.match(revenueReality, /Missed Today \(Estimate\)/);
  assert.match(revenueReality, /Estimated Recoverable Leakage/);
  assert.match(revenueReality, /Multi-Specialty Clinic/);
  assert.match(revenueReality, /30–500 Bed Hospital/);
  assert.match(revenueReality, /Google Maps Rating Reality/);
  assert.doesNotMatch(revenueReality, /\biPhone\b/i, "Revenue section should not contain iPhone brand text");
  assert.match(continuum, /Synthycon Trust Fabric/);
  assert.match(continuum, /SynthyCare Patient Companion/);
  assert.match(continuum, /DoctorConnect/);
  assert.match(continuum, /Synthycon Clinic Cloud/);
  assert.doesNotMatch(continuum, /bolna-path/);
  assert.match(integrations, /INBOUND_TRIGGERS/);
  assert.match(integrations, /\/logos\/google-sheets\.svg/);
  assert.match(integrations, /\/logos\/practo\.svg/);
  assert.match(workflow, /One agent\. Every channel\. One canvas\./);
  assert.match(workflow, /CHANNEL_ORDER/);
  assert.doesNotMatch(workflow + useCases, /review shield|1–3 star shield/i);
  assert.match(useCases, /TAB_ORDER/);
  assert.match(security, /bg-\[#071426\]/);
  assert.match(security, /Myna Voice Engine/);
  assert.match(security, /THERASYNERGY BIOMEDEX LLP/);
  assert.match(security, /href="\/security"/);
  assert.match(security, /aria-expanded/);
  assert.match(security, /\/logos\/compliance\/gdpr-user\.png/);
  assert.match(security, /\/logos\/compliance\/hipaa-user\.png/);
  assert.match(security, /\/logos\/compliance\/iso27001-user\.png/);
  assert.match(security, /\/logos\/compliance\/soc2-user\.png/);
  assert.match(security, /planned for 2027/i);
  assert.match(footer, /\/logos\/myna\.png/);
  assert.match(footer, /\/logos\/plivo\.svg/);
  assert.match(footer, /\/logos\/make-in-india\.svg/);
  assert.match(footer, /\/logos\/startup-india\.png/);
  assert.match(footer, /\/logos\/digital-india\.png/);
  assert.doesNotMatch(footer, /chatgpt\.svg|grok\.svg/);
  assert.match(footer, /Therasynergy Biomedex/i);
  assert.match(footer, /Day 18: The Profit Audit/);
  assert.match(footer, /text-white\/\[0\.045\]/);
  assert.match(footer, /absolute inset-x-0 bottom-0/);
  assert.match(footer, /relative z-10 max-w-6xl/);
  assert.match(demoForm, /synthycon-symbol-reverse\.svg/);
  assert.match(pricingMatrix, /synthycon-symbol\.svg/);
  assert.match(loginPage, /LoginFeatureShowcase/);
  assert.match(loginPage, /lg:h-dvh lg:overflow-hidden/);
  assert.match(footer, /Synthycon Voice vs Others/);
  assert.match(footer, /\/alternatives\/bolna/);
  assert.doesNotMatch(footer, /0% WhatsApp API Markup · Mumbai Core Hosting/);
  assert.match(alternatives, /bolna:/);
  assert.match(alternatives, /"ringg-ai":/);
  assert.match(alternatives, /sarvam:/);
  assert.match(techStack, /Unified Cross-Channel Context/);
  assert.match(techStack, /ORCHESTRATION_STEPS/);
  assert.match(techStack, /English, Hindi &amp; Bengali/);
  assert.doesNotMatch(techStack, /Zero Missed Peak/);
  assert.doesNotMatch(
    hero + integrations + workflow + healthcare + revenueReality + continuum + techStack + security,
    /\bPWA\b/,
    "Public landing components must not contain PWA jargon"
  );
  assert.match(useCases, /\/api\/custom-flow-inquiries/);
  assert.match(flowApi, /normalizeSandboxPhone/);

  // Verify Myna 4-workflow cached audio library (40 files), dwell gate & floating RAG bot
  const workflowsMod = read("lib/sandbox/cached-workflows.ts");
  const engagementMod = read("lib/sandbox/engagement.ts");
  const ragMod = read("lib/ai/synthycon-public-rag.ts");
  const conciergeApi = read("app/api/public-voice-concierge/route.ts");
  const voiceWidget = read("components/ringg-home/SynthyconVoiceWidget.tsx");
  const chrome = read("components/ringg-home/MarketingSiteChrome.tsx");
  const sandbox = read("components/sandbox/patient-experience-sandbox.tsx");

  assert.match(workflowsMod, /WORKFLOW_ORDER.*"booking".*"reminder".*"followup".*"broadcast"/);
  assert.match(engagementMod, /issueSignedEngagementToken/);
  assert.match(engagementMod, /verifySignedEngagement/);
  assert.match(ragMod, /findCachedPublicFaq/);
  assert.match(ragMod, /retrievePublicRagContext/);
  assert.match(conciergeApi, /fetchWithGroqFallback/);
  assert.match(conciergeApi, /fetchWithGeminiFallback/);
  assert.match(conciergeApi, /qwen\/qwen3\.8-27b/);
  assert.match(conciergeApi, /gemini-flash-lite-latest/);
  assert.match(conciergeApi, /sonic-3/);
  assert.match(conciergeApi, /bulbul:v3/);
  assert.match(conciergeApi, /priya/);
  assert.match(conciergeApi, /concierge_question_logs/);
  assert.match(ragMod, /composeNonRepetitiveRagReply/);
  assert.match(ragMod, /\/audio\/faq\/faq_greeting\.mp3/);
  assert.match(voiceWidget, /Maya.*Myna Voice Engine/);
  assert.match(voiceWidget, /voiceSessionActiveRef/);
  assert.match(voiceWidget, /rec\.continuous = true/);
  assert.match(voiceWidget, /dataUrlToBlobUrl/);
  assert.doesNotMatch(voiceWidget, /speechSynthesis/);
  assert.match(chrome, /<SynthyconVoiceWidget/);
  assert.match(sandbox, /Powered by Maya · Myna Voice Engine/);
  assert.match(sandbox, /getCachedDemoAudioUrl/);

  // Verify full Patient Portal preview mode and CSP audio playback support
  const patientPage = read("app/patient/page.tsx");
  const patientApi = read("app/api/patient/portal/route.ts");
  assert.match(patientPage, /demo === "portal"/);
  assert.match(patientApi, /buildDemoPortalPayload/);
});
