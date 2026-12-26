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
 * Only cacheable static content is stored — documents, XHR/fetch
 * (Clerk, Convex), anything non-200, and responses marked
 * `no-store`/`no-cache`/`private` pass through. Next.js build assets
 * are content-hashed in the URL, so a cached entry can never go
 * stale for a given URL; unhashed public files (e.g. `sw.js`) are
 * only stored when the server marks them cacheable.
 */

interface CacheEntry {
  status: number;
  headers: Record<string, string>;
  body: Buffer;
}

const cache = new Map<string, CacheEntry>();
const MAX_ENTRIES = 200;

const installed = new WeakSet<Page>();

function isCacheableRequest(route: Route): boolean {
  const request = route.request();
  if (request.method() !== "GET") return false;
  if (
    !["script", "stylesheet", "font", "image"].includes(request.resourceType())
  ) {
    return false;
  }
  let pathname: string;
  try {
    pathname = new URL(request.url()).pathname;
  } catch {
    return false;
  }
  if (pathname.startsWith("/_next/static/")) return true;
  if (pathname.startsWith("/_next/image")) return true;
  return /\.(?:js|css|woff2?|ttf|otf|png|jpe?g|gif|svg|webp|avif|ico)$/i.test(
    pathname,
  );
}

function isCacheableResponse(headers: Record<string, string>): boolean {
  if (headers["cache-control"]?.match(/no-store|no-cache|private/)) {
    return false;
  }
  const contentType = headers["content-type"] ?? "";
  return (
    contentType.startsWith("text/javascript") ||
    contentType.startsWith("application/javascript") ||
    contentType.startsWith("text/css") ||
    contentType.startsWith("font/") ||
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
  await page.route("**/*", async (route) => {
    const url = route.request().url();
    if (!isCacheableRequest(route)) {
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
