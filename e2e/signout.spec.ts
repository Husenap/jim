import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";

// The settings page itself is covered by settings-theme.spec.ts;
// this file only proves sign-out behaviour, in a throwaway context
// so the browser session is isolated (signInAs still resets the
// user's Convex data first, as it does for every test).

/**
 * Sign out in a throwaway context so the browser session is
 * isolated.
 */
test("signing out redirects to the welcome page", async ({ browser }) => {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  try {
    await signInAs(page, TEST_USERS.spectator);
    await page.goto("/profile/settings");
    await page.getByRole("button", { name: "Sign Out", exact: true }).click();
    await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
    await expect(
      page.getByRole("navigation").getByRole("button", { name: "Sign In" }),
    ).toBeVisible({ timeout: 20_000 });
    // Protected routes stay protected again after sign-out.
    await page.goto("/home");
    await expect
      .poll(() => new URL(page.url()).pathname, { timeout: 20_000 })
      .toBe("/sign-in");
  } finally {
    await ctx.close();
  }
});
