import * as Sentry from "@sentry/nextjs";

// Own tunnel route, replacing the one `withSentryConfig` would generate on
// Vercel builds (it still adds the `/:path*` envelope rewrite pointing here).
// The generated handler calls `handleTunnelRequest(request)` with no
// `allowedDsns`, so it depends on `getClient()` returning an initialized
// server client — which does not hold in this route's isolated Vercel
// function, where the handler answered `500 Tunnel not configured` even
// though a local `next start` (one shared process) returned 200. Passing
// the DSN explicitly makes the route independent of ambient client state.
// Keep in sync with the DSN in the three Sentry config files.
const DSN =
  "https://15240545f1641e125eda40ca15a88c79@o4508831071469568.ingest.de.sentry.io/4508831081103440";

export async function POST(request: Request) {
  return Sentry.handleTunnelRequest(request, { allowedDsns: [DSN] });
}
