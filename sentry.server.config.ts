import * as Sentry from "@sentry/nextjs";
import { sanitizeSentryEvent } from "@/lib/monitoring/sentry-scrub";

Sentry.init({
  dsn: process.env.SENTRY_DSN || process.env.NEXT_PUBLIC_SENTRY_DSN,
  sendDefaultPii: false,
  tracesSampleRate: 0.1,
  debug: false,
  beforeSend(event) {
    return sanitizeSentryEvent(event);
  },
  beforeSendTransaction(event) {
    return sanitizeSentryEvent(event);
  },
});
