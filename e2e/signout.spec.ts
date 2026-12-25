import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.spectator);
});

test("settings page loads with theme, notifications and account sections", async ({
  page,
}) => {
  await page.goto("/profile/settings");
  await expect(page.getByText("Notifications", { exact: true })).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText("Appearance", { exact: true })).toBeVisible();
  await expect(
    page.getByText("Account details", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Sign Out", exact: true }),
  ).toBeVisible();
});

/**
 * Sign out in a throwaway context so the shared test state is
 * unaffected.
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
  } finally {
    await ctx.close();
  }
});
