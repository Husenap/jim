/**
 * `@clerk/testing`'s `setupClerkTestingToken` route interceptor
 * re-fetches every FAPI request, up to 4 attempts on any throw.
 * When a test ends while clerk-js still has a background FAPI call
 * in flight (usually a `/tokens/convex` refresh), Playwright closes
 * the page/context and `route.fetch` rejects with "Test ended" or
 * "Target page, context or browser has been closed". The handler
 * cannot tell teardown apart from a transient error, so it warns
 * after exhausting its retries — even though the test already
 * passed and the request belonged to a dead page.
 *
 * Suppress exactly those two teardown signatures and nothing else:
 * a real FAPI failure ("failed with status …") or a `clerk.signIn`
 * throw still surfaces.
 */
const TEARDOWN_ERRORS = [
  "route.fetch: Test ended",
  "route.fetch: Target page, context or browser has been closed",
];

let installed = false;

export function suppressClerkTeardownNoise(): void {
  if (installed) {
    return;
  }
  installed = true;
  const originalWarn = console.warn.bind(console);
  console.warn = (...args: unknown[]) => {
    const message = args[0];
    if (
      typeof message === "string" &&
      message.startsWith("[Clerk Testing] FAPI request failed after") &&
      TEARDOWN_ERRORS.some((error) => message.includes(error))
    ) {
      return;
    }
    originalWarn(...args);
  };
}
