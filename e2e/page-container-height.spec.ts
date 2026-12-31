import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";

/**
 * #132: PageContainer mounts each navbar once as a fixed bar and reserves
 * its exact height with a measured spacer in flow. This asserts, on a page
 * with both a top and a bottom navbar, that each spacer's rendered height
 * equals its fixed nav's rendered height (within 1px for fractional
 * layout) once the ResizeObserver has corrected the initial 0px.
 */
test("PageContainer spacers match fixed navbar heights", async ({ page }) => {
  test.setTimeout(120_000);

  await signInAs(page, TEST_USERS.owner);
  await page.goto("/profile");
  await expect(page).toHaveURL(/\/profile$/);
  await expect(
    page.getByRole("heading", { name: "E2E Owner", exact: true }),
  ).toBeVisible({ timeout: 20_000 });

  const measure = () =>
    page.evaluate(() =>
      Array.from(document.querySelectorAll("nav.fixed")).map((nav) => {
        const spacer = nav.previousElementSibling;
        return {
          navHeight: nav.getBoundingClientRect().height,
          spacerHeight:
            spacer instanceof HTMLElement
              ? spacer.getBoundingClientRect().height
              : Number.NaN,
          spacerIsAriaHidden: spacer?.getAttribute("aria-hidden") === "true",
          navPosition: getComputedStyle(nav).position,
        };
      }),
    );

  await expect
    .poll(async () => (await measure()).length, { timeout: 20_000 })
    .toBe(2);

  await expect
    .poll(
      async () => {
        const rows = await measure();
        return rows.every(
          (row) =>
            row.navPosition === "fixed" &&
            row.spacerIsAriaHidden &&
            row.spacerHeight > 0 &&
            Math.abs(row.spacerHeight - row.navHeight) <= 1,
        );
      },
      { timeout: 20_000 },
    )
    .toBe(true);

  const rows = await measure();
  // No duplicate (invisible placeholder) navbars remain.
  expect(await page.locator("nav").count()).toBe(2);
  expect(rows).toHaveLength(2);
  for (const row of rows) {
    expect(Math.abs(row.spacerHeight - row.navHeight)).toBeLessThanOrEqual(1);
  }
});
