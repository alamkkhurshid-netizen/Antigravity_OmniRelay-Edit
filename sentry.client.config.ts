import * as Sentry from "@sentry/nextjs";
import { sanitizeSentryEvent } from "@/lib/monitoring/sentry-scrub";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  sendDefaultPii: false,
  tracesSampleRate: 0.1,
  debug: false,
  replaysOnErrorSampleRate: 0.25,
  replaysSessionSampleRate: 0,
  beforeSend(event) {
    return sanitizeSentryEvent(event);
  },
  beforeSendTransaction(event) {
    return sanitizeSentryEvent(event);
  },
  integrations: [],
});

if (
  typeof window !== "undefined" &&
  process.env.NEXT_PUBLIC_SENTRY_DSN &&
  /^\/(?:app|admin|oem|onboarding)(?:\/|$)/.test(window.location.pathname)
) {
  const scheduleReplay = () => {
    Sentry.lazyLoadIntegration("replayIntegration")
      .then((replayFn) => {
        Sentry.addIntegration(
          replayFn({
            maskAllText: true,
            blockAllMedia: true,
          })
        );
      })
      .catch(() => {
        // Non-blocking fallback
      });
  };
  if ("requestIdleCallback" in window) {
    (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number })
      .requestIdleCallback(scheduleReplay, { timeout: 4000 });
  } else {
    globalThis.setTimeout(scheduleReplay, 2500);
  }
}
