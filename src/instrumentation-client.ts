import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NODE_ENV,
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
      event.contexts = contexts;
    }
    if (event.spans) {
      event.spans = event.spans.map((span) => {
        if (!span.data) return span;
        const data = { ...span.data };
        for (const key of [
          "url",
          "url.full",
          "url.query",
          "http.url",
          "http.target",
          "http.request.header.cookie",
          "http.request.header.authorization",
          "http.request.header.set-cookie",
        ]) {
          delete data[key];
        }
        return { ...span, data };
      });
    }
    return event;
  },
  beforeSendSpan(span) {
    // Scrub URL/query and credential attributes from performance spans as well.
    const attributes = { ...(span.attributes ?? {}) };
    for (const key of [
      "url",
      "url.full",
      "url.query",
      "http.url",
      "http.target",
      "http.request.header.cookie",
      "http.request.header.authorization",
      "http.request.header.set-cookie",
    ]) {
      delete attributes[key];
    }
    // Scrub request URL/query information from span links too.
    const links = span.links?.map((link) => {
      if (!link.attributes) return link;
      const linkAttributes = { ...link.attributes };
      for (const key of [
        "url",
        "url.full",
        "url.query",
        "http.url",
        "http.target",
        "http.request.header.cookie",
        "http.request.header.authorization",
        "http.request.header.set-cookie",
      ]) {
        delete linkAttributes[key];
      }
      return { ...link, attributes: linkAttributes };
    });
    return { ...span, attributes, ...(links ? { links } : {}) };
  },
  debug: false,
});

// Enables Sentry to instrument client-side App Router navigations.
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
