import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import { selectNative, unique } from "./helpers/ui";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.owner);
});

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

test("routine validation blocks empty title and empty exercise list", async ({
  page,
}) => {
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

test("create, edit and remove a routine", async ({ page }) => {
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

  await expect(page.getByRole("heading", { name: editedName })).toHaveCount(0, {
    timeout: 20_000,
  });
});

test("create a custom exercise and see it under Custom exercises", async ({
  page,
}) => {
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
