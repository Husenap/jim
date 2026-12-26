import { expect, test } from "@playwright/test";
import { TEST_USERS } from "./helpers/env";

/**
 * Phase 0 spike: proves Playwright can drive the real app and that the
 * proxy (src/proxy.ts) protects member-area routes when signed out.
 * No Convex writes — signed-out requests never reach a mutation.
 */

test("welcome page shows the hero and Sign In", async ({ page }) => {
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
 * returns its 404 — the point is staying on the path. (The Sentry
 * tunnel uses a DSN-hash path and bypasses the proxy on envelope
 * POSTs; see `src/proxy.ts`.)
 */
test("signed-out visit to /no-such-page is not auth-redirected", async ({
  page,
}) => {
  await page.goto("/no-such-page");
  await expect
    .poll(() => new URL(page.url()).pathname, { timeout: 20_000 })
    .toBe("/no-such-page");
});

/**
 * Redirect target (smoke §1): `auth.protect()` sends signed-out
 * users to Clerk's default sign-in page, not a dead end.
 */
test("signed-out visit to /home redirects to the sign-in page", async ({
  page,
}) => {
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
  test(`signed-out visit to ${route} is redirected away`, async ({ page }) => {
    await page.goto(route);

    // auth.protect() must not leave us on the protected route
    // (pathname check keeps this valid against localhost or staging).
    await expect
      .poll(() => new URL(page.url()).pathname, { timeout: 20_000 })
      .not.toBe(route);
    test.info().annotations.push({
      type: "redirected-to",
      description: page.url(),
    });
  });
}
