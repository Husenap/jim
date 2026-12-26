import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";

/**
 * Regression watch list (smoke §14): no uncaught page errors and no
 * console errors on the main signed-in surfaces. Known-benign noise
 * (Clerk testing token chatter, Sentry envelope failures) is filtered;
 * anything else fails — this is the cheapest way to catch hook-order
 * and hydration regressions that only surface as console output.
 */
test("main surfaces load without page or console errors", async ({ page }) => {
  test.setTimeout(180_000);
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const failedRequests: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (
      // Only the Clerk teardown signatures suppressed in
      // helpers/clerk-noise.ts; FAPI status errors and sign-in
      // throws must still fail this spec.
      (text.startsWith("[Clerk Testing] FAPI request failed after") &&
        (text.includes("route.fetch: Test ended") ||
          text.includes(
            "route.fetch: Target page, context or browser has been closed",
          ))) ||
      text.includes("Sentry") ||
      text.includes("favicon") ||
      // Resource-load failures are attributed by URL in the
      // requestfailed listener below; the console text carries no
      // URL, so cert errors are ignored here and re-checked there.
      text.includes("ERR_CERT_") ||
      text.includes("ERR_NAME_") ||
      text.includes("ERR_CONNECTION_")
    ) {
      return;
    }
    consoleErrors.push(text);
  });
  // Cert/DNS/connection failures are real regressions when they hit
  // app dependencies (Clerk, Convex, avatar CDNs), so only the
  // Vercel platform-injected live-feedback script
  // (vercel.live/_next-live/feedback/feedback.js, which fails TLS
  // name checks from some networks) is exempted.
  page.on("requestfailed", (request) => {
    const errorText = request.failure()?.errorText ?? "";
    if (
      !errorText.includes("ERR_CERT_") &&
      !errorText.includes("ERR_NAME_") &&
      !errorText.includes("ERR_CONNECTION_")
    ) {
      return;
    }
    if (new URL(request.url()).hostname === "vercel.live") return;
    failedRequests.push(`${errorText} ${request.url()}`);
  });

  await signInAs(page, TEST_USERS.owner);
  for (const route of [
    "/home",
    "/profile",
    "/workout",
    "/profile/statistics",
    "/profile/calendar",
    "/profile/measures",
  ]) {
    await page.goto(route, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(new RegExp(`${route}$`), {
      timeout: 20_000,
    });
    // Give client queries a moment to settle.
    await page.waitForTimeout(1_500);
  }

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
});
