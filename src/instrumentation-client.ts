import * as Sentry from "@sentry/nextjs";
import { resolveSentryDsn } from "./lib/sentry-dsn";

const SENSITIVE_SPAN_DATA_KEYS = [
  "url",
  "url.full",
  "url.query",
  "http.url",
  "http.target",
  "http.request.header.cookie",
  "http.request.header.authorization",
  "http.request.header.set-cookie",
];

function scrubSpanData<T extends object>(data: T | undefined): T {
  const scrubbed = { ...(data ?? ({} as T)) } as T;
  const attributes = scrubbed as Record<string, unknown>;
  for (const key of SENSITIVE_SPAN_DATA_KEYS) delete attributes[key];
  return scrubbed;
}

Sentry.init({
  dsn: resolveSentryDsn(process.env.NEXT_PUBLIC_SENTRY_DSN),
  environment: process.env.NODE_ENV,
  // Capture 100% of error events. This is separate from performance transaction sampling below.
  sampleRate: 1.0,
  tracesSampleRate: process.env.NODE_ENV === "production" ? 0.1 : 1.0,
  // Keep transaction-level privacy scrubbing active; the default stream lifecycle ignores beforeSendTransaction.
  traceLifecycle: "static",
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
  beforeSend(event) {
    // Remove account identifiers and request secrets from error events.
    delete event.user;
    if (event.request) {
      delete event.request.cookies;
      delete event.request.headers;
      delete event.request.data;
      delete event.request.query_string;
      if (event.request.url) {
        event.request.url = event.request.url.split("?")[0];
      }
    }
    return event;
  },
  beforeSendTransaction(event) {
    // This hook applies when Sentry uses its static transaction lifecycle.
    delete event.user;
    if (event.request) {
      delete event.request.cookies;
      delete event.request.headers;
      delete event.request.data;
      delete event.request.query_string;
      if (event.request.url) {
        event.request.url = event.request.url.split("?")[0];
      }
    }
    // Transaction context and extra fields may contain request-derived secrets.
    delete event.extra;
    if (event.contexts) {
      const contexts = { ...event.contexts };
      delete contexts.request;
      delete contexts.response;
      // Static lifecycle keeps root-span attributes under contexts.trace.data.
      const traceContext = contexts.trace;
      if (traceContext?.data) {
        contexts.trace = {
          ...traceContext,
          data: scrubSpanData(traceContext.data),
        };
      }
      event.contexts = contexts;
    }
    if (event.spans) {
      event.spans = event.spans.map((span) =>
        span.data ? { ...span, data: scrubSpanData(span.data) } : span,
      );
    }
    return event;
  },
  beforeSendSpan: Sentry.withStaticSpan((span) => {
    // Static lifecycle requires withStaticSpan; scrub root and linked span data.
    const links = span.links?.map((link) => ({
      ...link,
      ...(link.attributes ? { attributes: scrubSpanData(link.attributes) } : {}),
    }));
    return {
      ...span,
      ...(span.data ? { data: scrubSpanData(span.data) } : {}),
      ...(links ? { links } : {}),
    };
  }),
  // Enable SDK diagnostics only when explicitly requested in a non-production investigation.
  debug: process.env.NEXT_PUBLIC_SENTRY_DEBUG === "true",
});

// Enables Sentry to instrument client-side App Router navigations.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
