import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import { discardFromBanner, setTable, unique } from "./helpers/ui";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.owner);
});

/** Pick the first exercise whose name matches (duplicate seed names exist). */
async function pickExercise(
  page: import("@playwright/test").Page,
  name: string,
) {
  await page.getByPlaceholder("Type to search...").fill(name);
  await page
    .getByRole("button", {
      name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    })
    .first()
    .click();
}

/** Open the exercises drawer from the routine editor. */
async function openExercisePicker(page: import("@playwright/test").Page) {
  // Enter via the hub link: routine confirm navigates with
  // `router.back()`, which needs history to return to.
  await page.goto("/workout");
  await page.getByRole("button", { name: "New Routine" }).click();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await expect(page.getByPlaceholder("Type to search...")).toBeVisible({
    timeout: 10_000,
  });
}

test("start a workout from a routine, pre-loaded in order", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const name = unique("E2E Routine");

  await openExercisePicker(page);
  await pickExercise(page, "Bench Press (Barbell)");
  // Add a second exercise from the same editor.
  await page.getByRole("button", { name: "Add exercise" }).last().click();
  await expect(page.getByPlaceholder("Type to search...")).toBeVisible({
    timeout: 10_000,
  });
  await pickExercise(page, "Deadlift (Barbell)");

  await page.getByPlaceholder("Routine title").fill(name);
  await page
    .getByRole("button", { name: "Create", exact: true })
    .last()
    .click();
  await expect(page).toHaveURL(/\/workout$/);
  await expect(page.getByRole("heading", { name })).toBeVisible({
    timeout: 20_000,
  });

  // Start from the routine card (heading's third ancestor div is the Card).
  const card = page
    .getByRole("heading", { name })
    .locator("xpath=ancestor::div[3]");
  await card.getByRole("button", { name: "Start Routine" }).click();
  await expect(page).toHaveURL(/\/workout\/live\//, { timeout: 20_000 });

  // Both exercises pre-loaded, in routine order.
  const bench = setTable(page, "Bench Press (Barbell)");
  const deadlift = setTable(page, "Deadlift (Barbell)");
  await expect(bench).toBeVisible({ timeout: 20_000 });
  await expect(deadlift).toBeVisible({ timeout: 20_000 });
  const benchBox = await bench.boundingBox();
  const deadliftBox = await deadlift.boundingBox();
  expect(benchBox?.y).toBeLessThan(deadliftBox?.y ?? Infinity);

  // No sets done, so Finish is disabled; discard via the banner.
  await discardFromBanner(page);
});
