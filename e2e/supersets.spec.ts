import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  discardFromBanner,
  openExerciseMenu,
  pairSuperset,
  removeFromSuperset,
  startEmptyWorkout,
  unique,
} from "./helpers/ui";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.owner);
});

/**
 * Live-workout supersets (smoke §8): pairing two exercises puts both
 * in one group (menu offers "Remove from Superset"); ungrouping
 * restores "Add to Superset".
 */
test("live superset: pair then ungroup two exercises", async ({ page }) => {
  test.setTimeout(120_000);
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)", "Bench Press (Barbell)");
  await addExercise(page, "Deadlift (Barbell)", "Deadlift (Barbell)");

  await pairSuperset(page, "Bench Press (Barbell)", "Deadlift (Barbell)");
  // The partner is grouped too.
  await openExerciseMenu(page, "Deadlift (Barbell)");
  await expect(
    page.getByRole("menuitem", { name: "Remove from Superset" }),
  ).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");

  await removeFromSuperset(page, "Bench Press (Barbell)");
  await openExerciseMenu(page, "Deadlift (Barbell)");
  await expect(
    page.getByRole("menuitem", { name: "Add to Superset" }),
  ).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");

  await discardFromBanner(page);
});

/**
 * Routine supersets (smoke §7): grouping in the routine editor
 * survives saving and starting the routine — the live workout opens
 * with both exercises grouped.
 */
test("routine superset survives save and start", async ({ page }) => {
  test.setTimeout(120_000);
  const name = unique("E2E Superset Routine");

  await page.goto("/workout");
  await page.getByRole("button", { name: "New Routine" }).click();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await expect(page.getByPlaceholder("Type to search...")).toBeVisible({
    timeout: 10_000,
  });
  const pick = async (exercise: string) => {
    await page.getByPlaceholder("Type to search...").fill(exercise);
    await page
      .getByRole("button", {
        name: new RegExp(exercise.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
      })
      .first()
      .click();
  };
  await pick("Bench Press (Barbell)");
  await page.getByRole("button", { name: "Add exercise" }).last().click();
  await expect(page.getByPlaceholder("Type to search...")).toBeVisible({
    timeout: 10_000,
  });
  await pick("Deadlift (Barbell)");

  await pairSuperset(
    page,
    "Bench Press (Barbell)",
    "Deadlift (Barbell)",
    "routine",
  );

  await page.getByPlaceholder("Routine title").fill(name);
  await page
    .getByRole("button", { name: "Create", exact: true })
    .last()
    .click();
  await expect(page).toHaveURL(/\/workout$/);
  await expect(page.getByRole("heading", { name })).toBeVisible({
    timeout: 20_000,
  });

  const card = page
    .getByRole("heading", { name })
    .locator("xpath=ancestor::div[3]");
  await card.getByRole("button", { name: "Start Routine" }).click();
  await expect(page).toHaveURL(/\/workout\/live\//, { timeout: 20_000 });

  // Grouping persisted into the live workout.
  await openExerciseMenu(page, "Bench Press (Barbell)");
  await expect(
    page.getByRole("menuitem", { name: "Remove from Superset" }),
  ).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");

  await discardFromBanner(page);
});
