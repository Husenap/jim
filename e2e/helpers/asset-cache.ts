import type { Page, Route } from "@playwright/test";

/**
 * Cross-test cache for static assets (JS, CSS, fonts, images).
 *
 * Every Playwright test gets a fresh browser context, so the browser
 * HTTP cache never survives between tests and each sign-in re-downloads
 * the same `/_next/static` bundles from the CDN. This installs a
 * `page.route` handler (once per page, before the first navigation)
 * backed by a module-level Map keyed by URL: the first fetch stores the
 * response, later tests in the same worker are fulfilled from memory
 * without touching the network.
 *
 * Only same-origin, cacheable static content is stored — documents,
 * XHR/fetch (Clerk, Convex), cross-origin responses, anything
 * non-200, and responses marked `no-store`/`no-cache`/`private`
 * pass through. A response is cacheable only when its
 * `cache-control` carries `immutable` or a positive `max-age`
 * (an `expires`-only response is not stored). Next.js build assets
 * are content-hashed in the URL, so a cached entry can never go
 * stale for a given URL; unhashed public files are only stored when
 * the server marks them cacheable this way (e.g. `sw.js` is served
 * `no-cache` and is never stored). Cached `max-age` entries are
 * served for the rest of the run without revalidation — acceptable
 * here because the suite never changes public files mid-run.
 */

interface CacheEntry {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
}

const cache = new Map<string, CacheEntry>();
const MAX_ENTRIES = 200;

const installed = new WeakSet<Page>();

function isCacheableRequest(
  route: Route,
  baseOrigin: string | undefined,
): boolean {
  const request = route.request();
  if (request.method() !== "GET") return false;
  if (
    !["script", "stylesheet", "font", "image"].includes(request.resourceType())
  ) {
    return false;
  }
  let url: URL;
  try {
    url = new URL(request.url());
  } catch {
    return false;
  }
  // Same origin only: cross-origin script/font/image responses
  // (Clerk's CDN, avatars, ...) are served fresh so a stale or
  // version-skewed entry can never mask a real regression.
  if (baseOrigin === undefined || url.origin !== baseOrigin) return false;
  if (url.pathname.startsWith("/_next/static/")) return true;
  if (url.pathname.startsWith("/_next/image")) return true;
  return /\.(?:js|css|woff2?|ttf|otf|png|jpe?g|gif|svg|webp|avif|ico)$/i.test(
    url.pathname,
  );
}

export function isCacheableResponse(headers: Record<string, string>): boolean {
  const cacheControl = headers["cache-control"] ?? "";
  if (/(?:^|,\s*)(?:no-store|no-cache|private)\b/i.test(cacheControl)) {
    return false;
  }
  // Require an explicit freshness lifetime: `immutable` (content-
  // hashed build assets) or a positive `max-age`. A `max-age=0`
  // overrides `immutable` (no freshness at all), and responses
  // with only an `expires` header, or no freshness directive at
  // all, pass through uncached.
  const maxAge = /(?:^|,\s*)max-age\s*=\s*(\d+)/i.exec(cacheControl);
  if (maxAge !== null && Number(maxAge[1]) <= 0) {
    return false;
  }
  if (!/(?:^|,\s*)immutable\b/i.test(cacheControl) && maxAge === null) {
    return false;
  }
  const contentType = headers["content-type"] ?? "";
  return (
    contentType.startsWith("text/javascript") ||
    contentType.startsWith("application/javascript") ||
    contentType.startsWith("text/css") ||
    contentType.startsWith("font/") ||
    contentType.startsWith("application/font") ||
    contentType.startsWith("image/")
  );
}

function fulfillableHeaders(
  headers: Record<string, string>,
): Record<string, string> {
  const out = { ...headers };
  // The stored body is already decompressed by Playwright; forwarding
  // the original framing headers would corrupt the fulfilment.
  delete out["content-encoding"];
  delete out["content-length"];
  delete out["transfer-encoding"];
  return out;
}

export async function installAssetCache(page: Page): Promise<void> {
  if (installed.has(page)) return;
  installed.add(page);
  // The first document request reveals the app origin; assets are
  // only cached for that origin (see isCacheableRequest).
  let baseOrigin: string | undefined;
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (route.request().resourceType() === "document") {
      try {
        baseOrigin ??= new URL(url).origin;
      } catch {
        // Unparseable document URL: leave baseOrigin unset.
      }
      await route.continue();
      return;
    }
    if (!isCacheableRequest(route, baseOrigin)) {
      await route.continue();
      return;
    }
    const cached = cache.get(url);
    if (cached) {
      await route.fulfill({
        status: cached.status,
        headers: cached.headers,
        body: cached.body,
      });
      return;
    }
    try {
      const response = await route.fetch();
      const headers: Record<string, string> = {};
      for (const [key, value] of Object.entries(response.headers())) {
        headers[key.toLowerCase()] = value;
      }
      const body = await response.body();
      if (response.status() === 200 && isCacheableResponse(headers)) {
        cache.set(url, {
          status: response.status(),
          headers: fulfillableHeaders(headers),
          body,
        });
        if (cache.size > MAX_ENTRIES) {
          // FIFO eviction: drop the oldest entry.
          const oldest = cache.keys().next().value;
          if (oldest !== undefined) cache.delete(oldest);
        }
      }
      await route.fulfill({
        status: response.status(),
        headers: fulfillableHeaders(headers),
        body,
      });
    } catch {
      await route.continue().catch(() => undefined);
    }
  });
}
