import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import { publishWorkout, unique } from "./helpers/ui";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.owner);
});

/**
 * Stats/calendar/measures with real data (smoke §11): a published
 * Bench Press workout must light up statistics (muscle table, no
 * NaN), mark the current month on the calendar, and — with a
 * bodyweight set on the profile — appear in Measures history.
 * Also pins edit-profile bodyweight persistence (§5).
 */
test("published workout appears in statistics, calendar and measures", async ({
  page,
}) => {
  test.setTimeout(240_000);

  // Bodyweight on the profile seeds new active workouts.
  await page.goto("/profile/edit");
  await page.getByLabel("Bodyweight (hidden)").fill("80");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // updateProfile is fire-and-forget: wait until the query reflects
  // the saved value (Save re-disables) before navigating, or the
  // reload can race the mutation and read the old value.
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeDisabled({ timeout: 20_000 });
  await page.goto("/profile/edit");
  await expect(page.getByLabel("Bodyweight (hidden)")).toHaveValue("80", {
    timeout: 20_000,
  });

  await publishWorkout(page, unique("E2E Stats"), "Bench Press (Barbell)");

  await page.goto("/profile/statistics");
  await expect(page.getByText("Body Distribution").last()).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText("Muscle Distribution").last()).toBeVisible();
  await expect(page.getByText("Upper chest")).toBeVisible({ timeout: 20_000 });
  await expect(page.locator("body")).not.toContainText("NaN");

  const now = new Date();
  const monthHeading = now.toLocaleDateString("en-GB", {
    month: "long",
    year: "numeric",
  });
  await page.goto("/profile/calendar");
  await expect(
    page.getByText("You haven't finished any workouts yet."),
  ).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: monthHeading })).toBeVisible({
    timeout: 20_000,
  });

  await page.goto("/profile/measures");
  await expect(page.getByText("Bodyweight history")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText("80", { exact: true }).first()).toBeVisible({
    timeout: 10_000,
  });
});
