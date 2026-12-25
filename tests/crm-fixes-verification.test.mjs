import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("action-centre, operational-wallet, whatsapp-delivery, and doctor-name normalization contracts hold", () => {
  const doctorFmt = readFileSync(new URL("../lib/format-doctor-name.ts", import.meta.url), "utf8");
  assert.match(doctorFmt, /\^\(\?:dr\\\.\?\\s\+\)\+/i);

  const templatesRoute = readFileSync(new URL("../app/api/integrations/templates/route.ts", import.meta.url), "utf8");
  assert.match(templatesRoute, /"doctor_daily_roster_summary"/);
  assert.match(templatesRoute, /"booking_resume"/);
  assert.doesNotMatch(templatesRoute, /Hello Dr\. \{\{1\}\}, Sir/);

  const shiftAlerts = readFileSync(new URL("../app/api/cron/doctor-shift-alerts/route.ts", import.meta.url), "utf8");
  assert.doesNotMatch(shiftAlerts, /Hello Dr\. \$\{doc\.doctorName\}, Sir/);
  assert.match(shiftAlerts, /stripDoctorHonorific/);

  const doctorWa = readFileSync(new URL("../lib/network/doctor-whatsapp.ts", import.meta.url), "utf8");
  assert.match(doctorWa, /error_data\?\.details/);
  assert.match(doctorWa, /statusPayload/);
  assert.match(doctorWa, /source/);

  const reportsSummary = readFileSync(new URL("../lib/reports/period-summary.ts", import.meta.url), "utf8");
  assert.match(reportsSummary, /booking_payments/);
  assert.match(reportsSummary, /reminder_events/);
  assert.match(reportsSummary, /appointment_queue_entries/);
  assert.doesNotMatch(reportsSummary, /appointment_payments|appointment_reminders|patient_queue/);

  const threadView = readFileSync(new URL("../components/conversations/thread-view.tsx", import.meta.url), "utf8");
  assert.match(threadView, /bg-rose-50/);
  assert.match(threadView, /failure\.code/);
  assert.match(threadView, /failure\.detail/);

  const appShell = readFileSync(new URL("../components/app-shell.tsx", import.meta.url), "utf8");
  assert.match(appShell, /Reviews, GEO & AEO/);
  assert.match(appShell, /GEO & AEO Radar/);
  assert.match(appShell, /Reports & Updates/);
  assert.match(appShell, /CommandPalette/);
  assert.match(appShell, /QuickBookingCalendar/);
  assert.match(appShell, /WhatsAppCostCalculator/);

  const wabaCalc = readFileSync(new URL("../components/whatsapp-cost-calculator.tsx", import.meta.url), "utf8");
  assert.match(wabaCalc, /createPortal/);
  assert.match(wabaCalc, /Plan a Typical OPD Month/);

  const quickCal = readFileSync(new URL("../components/quick-booking-calendar.tsx", import.meta.url), "utf8");
  assert.match(quickCal, /createPortal/);
  assert.match(quickCal, /\/api\/appointments\/quick-calendar/);
  assert.match(quickCal, /QUICK ACCESS CALENDAR/);

  const convUtils = readFileSync(new URL("../app/app/conversations/utils.ts", import.meta.url), "utf8");
  assert.match(convUtils, /normalizeConversationText/);
});

test("navigation, pwa install, billing alignment, campaigns, agents, readiness, and css contrast hold", () => {
  const brand = readFileSync(new URL("../components/brand.tsx", import.meta.url), "utf8");
  assert.match(brand, /href\?: string/);
  assert.match(brand, /Dashboard home/);

  const appShell = readFileSync(new URL("../components/app-shell.tsx", import.meta.url), "utf8");
  assert.match(appShell, /<Brand compact href="\/app" \/>/);
  assert.match(appShell, /<Brand href="\/app"/);
  assert.match(appShell, /<PwaInstallBanner \/>/);
  assert.match(appShell, /Install App/);
  assert.match(appShell, /Enable browser notifications/);
  assert.doesNotMatch(appShell, /Enable PWA & push alerts/);

  const pwaBanner = readFileSync(new URL("../components/pwa-install-banner.tsx", import.meta.url), "utf8");
  assert.match(pwaBanner, /synthycon:open-pwa-install/);
  assert.match(pwaBanner, /beforeinstallprompt/);

  const appLayout = readFileSync(new URL("../app/app/layout.tsx", import.meta.url), "utf8");
  assert.match(appLayout, /from\("entitlements"\)/);
  assert.match(appLayout, /from\("saas_plans"\)/);

  const billingPage = readFileSync(new URL("../app/app/billing/page.tsx", import.meta.url), "utf8");
  assert.match(billingPage, /BillingTabs/);
  assert.doesNotMatch(billingPage, /Paid access.*until.*not scheduled/);

  const campaignsWorkspace = readFileSync(new URL("../app/app/campaigns/campaign-workspace.tsx", import.meta.url), "utf8");
  assert.match(campaignsWorkspace, /e\.key === "Escape"/);
  assert.match(campaignsWorkspace, /aria-modal="true"/);

  const campaignList = readFileSync(new URL("../app/app/campaigns/campaign-list.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(campaignList, /\bprompt\(/);
  assert.match(campaignList, /Test WhatsApp phone number/);

  const knowledgeMetrics = readFileSync(new URL("../components/agents/knowledge-metrics.tsx", import.meta.url), "utf8");
  assert.match(knowledgeMetrics, /text-slate-900/);
  assert.doesNotMatch(knowledgeMetrics, /className="knowledge-metrics"/);

  const readinessPage = readFileSync(new URL("../app/app/readiness/page.tsx", import.meta.url), "utf8");
  assert.match(readinessPage, /Computed Gate Status/);
  assert.match(readinessPage, /DEVELOPER &amp; QA HARNESS/);

  const globalsCss = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.equal((globalsCss.match(/color\s*:\s*var\(--muted\)/g) || []).length, 0);

  const appointmentsPage = readFileSync(new URL("../app/app/appointments/page.tsx", import.meta.url), "utf8");
  assert.ok(appointmentsPage.indexOf("<ReceptionBoard") < appointmentsPage.indexOf("<FollowUpReportsPanel"));
});
