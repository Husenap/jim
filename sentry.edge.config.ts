// This file configures the initialization of Sentry for edge features (middleware, edge routes, and so on).
// The config you add here will be used whenever one of the edge features is loaded.
// Note that this config is unrelated to the Vercel Edge Runtime and is also required when running locally.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://15240545f1641e125eda40ca15a88c79@o4508831071469568.ingest.de.sentry.io/4508831081103440",

  // Mirror the server config: forward browser envelopes via the tunnel.
  integrations: [Sentry.serveTunnelIntegration()],

  // Define how likely traces are sampled. Adjust this value in production, or use tracesSampler for greater control.
  tracesSampleRate: 1,

  // Setting this option to true will print useful information to the console while you're setting up Sentry.
  debug: false,

  // v11 collects everything by default; keep the v10 (unset sendDefaultPii)
  // baseline so the upgrade does not silently expand PII collection.
  dataCollection: {
    userInfo: false,
    cookies: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
    httpHeaders: {
      request: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
      response: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
    },
    httpBodies: [],
    urlQueryParams: { deny: ["forwarded", "-ip", "remote-", "via", "-user"] },
    genAI: { inputs: false, outputs: false },
    databaseQueryData: false,
  },
});
