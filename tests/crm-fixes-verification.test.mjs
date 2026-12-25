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
