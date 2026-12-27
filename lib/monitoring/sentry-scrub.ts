import type * as Sentry from "@sentry/nextjs";

export function scrubSentryPhi(str: string): string {
  return str
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[REDACTED_EMAIL]")
    .replace(/(?:\+?\d[\d\s-]{8,14}\d)/g, "[REDACTED_PHONE]")
    .replace(/token=[A-Za-z0-9._-]+/gi, "token=[REDACTED]")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
}

export function sanitizeSentryEvent<T extends Sentry.Event>(event: T): T {
  const req = event.request;
  if (req) {
    if (req.headers) {
      delete req.headers.authorization;
      delete req.headers.cookie;
      delete req.headers["x-api-key"];
    }
    delete req.cookies;
    if (typeof req.url === "string") {
      req.url = scrubSentryPhi(req.url);
    }
    if (typeof req.query_string === "string") {
      req.query_string = scrubSentryPhi(req.query_string);
    }
  }
  if (typeof event.message === "string") {
    event.message = scrubSentryPhi(event.message);
  }
  for (const val of event.exception?.values ?? []) {
    if (typeof val.value === "string") {
      val.value = scrubSentryPhi(val.value);
    }
  }
  return event;
}
