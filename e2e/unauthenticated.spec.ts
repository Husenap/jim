import { expect, test } from "@playwright/test";
import { installAssetCache } from "./helpers/asset-cache";
import { installConsoleNoiseFilter } from "./helpers/browser-noise";
import { TEST_USERS } from "./helpers/env";

/**
 * Phase 0 spike, consolidated into one flow: proves Playwright can
 * drive the real app and that the proxy (src/proxy.ts) protects
 * member-area routes when signed out. No Convex writes — signed-out
 * requests never reach a mutation.
 */
test("signed-out: welcome page, 404 and protected-route redirects", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await installAssetCache(page);
  await installConsoleNoiseFilter(page);

  await test.step("welcome page shows the hero and Sign In", async () => {
    await page.goto("/");

    await expect(
      page.getByRole("heading", { name: "Welcome to Jim!" }),
    ).toBeVisible();
    await expect(
      page.getByText("The best and fastest way to track your gym progress!"),
    ).toBeVisible();
    // Two Sign In buttons exist (header + hero) — scope to the nav.
    await expect(
      page.getByRole("navigation").getByRole("button", { name: "Sign In" }),
    ).toBeVisible();
  });

  /**
   * Unknown paths (smoke §1): signed-out requests must not be
   * auth-redirected. No page exists at `/no-such-page`, so the app
   * returns its 404 — the point is staying on the path.
   */
  await test.step("visit to /no-such-page is not auth-redirected", async () => {
    await page.goto("/no-such-page");
    await expect
      .poll(() => new URL(page.url()).pathname, { timeout: 20_000 })
      .toBe("/no-such-page");
  });

  /**
   * Redirect target (smoke §1): `auth.protect()` sends signed-out
   * users to Clerk's default sign-in page, not a dead end.
   */
  await test.step("visit to /home redirects to the sign-in page", async () => {
    await page.goto("/home");
    await expect
      .poll(() => new URL(page.url()).pathname, { timeout: 20_000 })
      .toBe("/sign-in");
  });

  for (const route of [
    // "/home" is covered above with the stronger redirect-target
    // assertion; the loop only checks "away from the protected route".
    "/workout",
    "/profile",
    `/user/${TEST_USERS.owner.username}`,
    "/post/abc123",
  ]) {
    await test.step(`visit to ${route} is redirected away`, async () => {
      await page.goto(route);

      // auth.protect() must not leave us on the protected route
      // (pathname check keeps this valid against localhost or staging).
      await expect
        .poll(() => new URL(page.url()).pathname, { timeout: 20_000 })
        .not.toBe(route);
    });
  }
});
