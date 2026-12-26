import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  discardFromBanner,
  openExerciseMenu,
  pairSuperset,
  selectNative,
  setTable,
  unique,
} from "./helpers/ui";

/** Open the exercises drawer from the routine editor. */
async function openExercisePicker(page: Page) {
  // Enter via the hub link: routine confirm navigates with
  // `router.back()`, which needs history to return to.
  await page.goto("/workout");
  await page.getByRole("button", { name: "New Routine" }).click();
  await page.getByRole("button", { name: "Add exercise" }).click();
  await expect(page.getByPlaceholder("Type to search...")).toBeVisible({
    timeout: 10_000,
  });
}

/** Pick the first exercise whose name matches (duplicate seed names exist). */
async function pickExercise(page: Page, name: string) {
  await page.getByPlaceholder("Type to search...").fill(name);
  await page
    .getByRole("button", {
      name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    })
    .first()
    .click();
}

/**
 * Routine flow, consolidated into one test with one sign-in:
 * validation, create/edit/remove, starting a routine in order,
 * routine supersets surviving save + start, and creating a custom
 * exercise (last, since it leaves a localStorage draft behind).
 */
test("routine flow: validation, CRUD, start, supersets, custom exercise", async ({
  page,
}) => {
  test.setTimeout(600_000);
  await signInAs(page, TEST_USERS.owner);

  await test.step("validation blocks empty title and empty exercise list", async () => {
    await page.goto("/workout");
    await page.getByRole("button", { name: "New Routine" }).click();
    await page
      .getByRole("button", { name: "Create", exact: true })
      .last()
      .click();
    await expect(page.getByText("Your routine needs a title.")).toBeVisible();

    await page.getByPlaceholder("Routine title").fill(unique("E2E Routine"));
    await page
      .getByRole("button", { name: "Create", exact: true })
      .last()
      .click();
    await expect(
      page.getByText("Your routine needs at least one exercise."),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/workout\/create-routine$/);
  });

  await test.step("create, edit and remove a routine", async () => {
    const name = unique("E2E Routine");
    const editedName = `${name} edited`;

    await openExercisePicker(page);
    await pickExercise(page, "Bench Press (Barbell)");
    await expect(page.getByPlaceholder("Routine title")).toBeVisible();
    await page.getByPlaceholder("Routine title").fill(name);
    await page
      .getByRole("button", { name: "Create", exact: true })
      .last()
      .click();

    await expect(page).toHaveURL(/\/workout$/);
    await expect(page.getByRole("heading", { name })).toBeVisible({
      timeout: 20_000,
    });

    // Edit via the card's icon-only menu (ellipsis, no accessible name).
    // The heading's second ancestor div is the CardHeader holding the menu.
    const card = page
      .getByRole("heading", { name })
      .locator("xpath=ancestor::div[2]");
    await card.locator("button").first().click();
    await expect(page.getByRole("menu", { name: "Routine Menu" })).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("menuitem", { name: "Edit routine" }).click();

    await expect(page).toHaveURL(/\/workout\/edit-routine\//);
    await page.getByPlaceholder("Routine title").fill(editedName);
    await page
      .getByRole("button", { name: "Update", exact: true })
      .last()
      .click();

    await expect(page).toHaveURL(/\/workout$/);
    await expect(page.getByRole("heading", { name: editedName })).toBeVisible({
      timeout: 20_000,
    });

    // Remove via the same menu, confirming the dialog.
    const editedCard = page
      .getByRole("heading", { name: editedName })
      .locator("xpath=ancestor::div[2]");
    await editedCard.locator("button").first().click();
    await page.getByRole("menuitem", { name: "Remove routine" }).click();
    await expect(
      page.getByText("Are you sure you want to remove this routine?"),
    ).toBeVisible({ timeout: 10_000 });
    await page
      .getByRole("button", { name: "Remove routine", exact: true })
      .click();

    await expect(page.getByRole("heading", { name: editedName })).toHaveCount(
      0,
      { timeout: 20_000 },
    );
  });

  await test.step("start a workout from a routine, pre-loaded in order", async () => {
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

  /**
   * Routine supersets (smoke §7): grouping in the routine editor
   * survives saving and starting the routine — the live workout opens
   * with both exercises grouped.
   */
  await test.step("routine superset survives save and start", async () => {
    const name = unique("E2E Superset Routine");

    await openExercisePicker(page);
    await pickExercise(page, "Bench Press (Barbell)");
    await page.getByRole("button", { name: "Add exercise" }).last().click();
    await expect(page.getByPlaceholder("Type to search...")).toBeVisible({
      timeout: 10_000,
    });
    await pickExercise(page, "Deadlift (Barbell)");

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

  await test.step("create a custom exercise and see it under Custom exercises", async () => {
    const name = unique("E2E Curl");
    await openExercisePicker(page);
    await page.getByRole("button", { name: "Create", exact: true }).click();

    await expect(page.getByText("Create Exercise")).toBeVisible({
      timeout: 10_000,
    });
    await page.getByLabel("Exercise Name").fill(name);
    await selectNative(page, "equipment", "dumbbell");
    await selectNative(page, "primaryMuscleGroup", "biceps");
    await selectNative(page, "exerciseType", "weight & reps");
    await page.getByRole("button", { name: "Save", exact: true }).click();

    // The create drawer closes and the new exercise appears in the picker.
    await expect(
      page.getByRole("heading", { name: "Custom exercises" }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(
      page
        .getByRole("button", {
          name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
        })
        .first(),
    ).toBeVisible();

    // Abandon the routine draft (kept in localStorage) via direct
    // navigation; the drawer does not close on Escape.
    await page.goto("/workout");
    await expect(page).toHaveURL(/\/workout$/);
  });
});
