import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";

/**
 * Authenticated layer: proves a fresh `clerk.signIn` establishes a real
 * Clerk + Convex session. Runs under both the `authenticated-owner` and
 * `authenticated-spectator` projects.
 */
test.beforeEach(async ({ page }) => {
  const isOwner = test.info().project.name === "authenticated-owner";
  await signInAs(page, isOwner ? TEST_USERS.owner : TEST_USERS.spectator);
});
test("signed-in home shows the feed selector and bottom tabs", async ({
  page,
}) => {
  await page.goto("/home");

  await expect(page).toHaveURL(/\/home$/);
  // HeroUI Select renders as a button whose accessible name merges the
  // selected value with the aria-label ("Home Feed selection").
  await expect(
    page.getByRole("button", { name: /Feed selection/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Home", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Workout", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Profile", exact: true }),
  ).toBeVisible();
  // Only the fixed navbars are visible; the `invisible` placeholders
  // reserve space but must not be interactive duplicates (smoke §2).
  await expect(page.locator("nav.fixed")).toHaveCount(2, { timeout: 10_000 });
  await expect(page.locator("nav.invisible")).toHaveCount(2);
  // Tapping each bottom tab navigates (`.last()` = fixed navbar).
  await page
    .getByRole("button", { name: "Workout", exact: true })
    .last()
    .click();
  await expect(page).toHaveURL(/\/workout$/);
  await page
    .getByRole("button", { name: "Profile", exact: true })
    .last()
    .click();
  await expect(page).toHaveURL(/\/profile$/);
  await page.getByRole("button", { name: "Home", exact: true }).last().click();
  await expect(page).toHaveURL(/\/home$/);
  // Refresh stays on the feed without flashing the welcome page.
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/home$/);
  await expect(
    page.getByRole("button", { name: /Feed selection/ }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByRole("heading", { name: "Welcome to Jim!" }),
  ).toHaveCount(0);
});

test("signed-in profile shows the current user's name", async ({ page }) => {
  const isOwner = test.info().project.name === "authenticated-owner";
  const expectedName = isOwner ? "E2E Owner" : "E2E Spectator";

  await page.goto("/profile");

  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByText(expectedName)).toBeVisible({ timeout: 20_000 });
});

test("signed-in user can view the other test user's profile", async ({
  page,
}) => {
  const other =
    test.info().project.name === "authenticated-owner"
      ? TEST_USERS.spectator
      : TEST_USERS.owner;

  await page.goto(`/user/${other.username}`);

  await expect(page).toHaveURL(new RegExp(`/user/${other.username}$`));
  await expect(
    page.getByText(`${other.firstName} ${other.lastName}`),
  ).toBeVisible({ timeout: 20_000 });
});
