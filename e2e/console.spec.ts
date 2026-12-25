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
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() !== "error") return;
    const text = msg.text();
    if (
      text.includes("[Clerk Testing]") ||
      text.includes("Sentry") ||
      text.includes("favicon") ||
      // Vercel's platform-injected live-feedback script
      // (vercel.live/_next-live/feedback/feedback.js) fails TLS name
      // checks from some networks; it is not app code and app assets
      // are same-origin, so cert-name errors can only come from
      // external hosts.
      text.includes("ERR_CERT_COMMON_NAME_INVALID")
    ) {
      return;
    }
    consoleErrors.push(text);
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
});
