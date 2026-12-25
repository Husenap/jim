import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.spectator);
});

/**
 * Switch the Theme select (HeroUI popover, no `name` prop) via its
 * listbox, retrying the open like the feed tab switcher.
 */
async function selectTheme(
  page: import("@playwright/test").Page,
  theme: "Light" | "Dark" | "System",
) {
  const trigger = page.getByRole("button", { name: /Theme/ }).last();
  await expect(trigger).toBeVisible({ timeout: 20_000 });
  for (let attempt = 0; attempt < 3; attempt++) {
    await trigger.click();
    const option = page.getByRole("option", { name: theme, exact: true });
    if (await option.isVisible().catch(() => false)) {
      await option.click();
      break;
    }
    await page.waitForTimeout(500);
  }
  await expect
    .poll(
      async () =>
        await page.evaluate(() =>
          document.documentElement.classList.contains("dark"),
        ),
    )
    .toBe(theme === "Dark");
}

test("settings page loads and theme switches persist after reload", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await page.goto("/profile/settings", { waitUntil: "domcontentloaded" });
  await expect(
    page.getByText("Notifications", { exact: true }).last(),
  ).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByText("Account details", { exact: true }).last(),
  ).toBeVisible({ timeout: 20_000 });
  // Notification switch renders (its enabled state depends on push
  // support in the browser; toggling it is out of scope for desktop).
  await expect(page.getByRole("switch")).toBeVisible({ timeout: 20_000 });

  await selectTheme(page, "Dark");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect
    .poll(
      async () =>
        await page.evaluate(() =>
          document.documentElement.classList.contains("dark"),
        ),
    )
    .toBe(true);

  await selectTheme(page, "Light");
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect
    .poll(
      async () =>
        await page.evaluate(() =>
          document.documentElement.classList.contains("dark"),
        ),
    )
    .toBe(false);
});
