// This file configures the initialization of Sentry on the server.
// The config you add here will be used whenever the server handles a request.
// https://docs.sentry.io/platforms/javascript/guides/nextjs/

import * as Sentry from "@sentry/nextjs";

Sentry.init({
  dsn: "https://15240545f1641e125eda40ca15a88c79@o4508831071469568.ingest.de.sentry.io/4508831081103440",

  // Forward browser envelopes sent via the client `tunnel: true` to Sentry.
  // On Vercel the generated /sentry-tunnel route answers instead of the SDK
  // (intercept defaults to false there), so no path option is needed here.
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
