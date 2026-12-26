import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import { selectNative, unique } from "./helpers/ui";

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

/**
 * Set a filter Select via its hidden native `<select>` (the popover
 * options expose no accessible name). The filter Selects have no
 * `name` prop; in the picker the Equipment select is first and the
 * Muscle Group select second.
 */
async function setFilter(
  page: Page,
  which: "Equipment" | "Muscle Group",
  value: string,
) {
  const select = page.locator("select").nth(which === "Equipment" ? 0 : 1);
  await expect(select).toHaveCount(1, { timeout: 10_000 });
  await select.selectOption(value);
}

const benchPress = (page: Page) =>
  page.getByRole("button", { name: /Bench Press \(Barbell\)/ }).first();

/**
 * Exercise library, consolidated into one flow with one owner
 * sign-in: builtin filters first, then custom-exercise visibility
 * (creator-only) across two contexts.
 */
test("exercise library filters and custom-exercise visibility", async ({
  browser,
  page,
}) => {
  test.setTimeout(300_000);
  await signInAs(page, TEST_USERS.owner);

  /**
   * Exercise library filters (smoke §6): equipment and muscle-group
   * filters narrow the builtin list; changing a filter re-narrows it.
   */
  await test.step("equipment and muscle-group filters narrow the list", async () => {
    await openExercisePicker(page);
    await expect(
      page.getByRole("heading", { name: "Built-in exercises" }),
    ).toBeVisible({ timeout: 20_000 });

    await page.getByPlaceholder("Type to search...").fill("Bench Press");
    await expect(benchPress(page)).toBeVisible({ timeout: 20_000 });

    // Dumbbell-only filter hides the barbell bench press.
    await setFilter(page, "Equipment", "dumbbell");
    await expect(benchPress(page)).toHaveCount(0, { timeout: 20_000 });

    // Switching back to barbell brings it back.
    await setFilter(page, "Equipment", "barbell");
    await expect(benchPress(page)).toBeVisible({ timeout: 20_000 });

    // Upper-chest filter keeps it; biceps filter hides it.
    await setFilter(page, "Muscle Group", "upper chest");
    await expect(benchPress(page)).toBeVisible({ timeout: 20_000 });
    await setFilter(page, "Muscle Group", "biceps");
    await expect(benchPress(page)).toHaveCount(0, { timeout: 20_000 });

    // Combined search + equipment + muscle filters narrow together:
    // bench press survives the upper-chest/barbell filters, but a
    // search that excludes it hides it again.
    await setFilter(page, "Muscle Group", "upper chest");
    await page.getByPlaceholder("Type to search...").fill("Bench Press");
    await expect(benchPress(page)).toBeVisible({ timeout: 20_000 });
    await page.getByPlaceholder("Type to search...").fill("Deadlift");
    await expect(benchPress(page)).toHaveCount(0, { timeout: 20_000 });
  });

  /**
   * Custom exercises are per-user (smoke §6): visible to the creator
   * after reload, invisible to another member.
   */
  await test.step("custom exercises are visible only to their creator", async () => {
    const name = unique("E2E Secret Curl");

    const ownerCtx = await browser.newContext();
    const owner = await ownerCtx.newPage();
    try {
      await signInAs(owner, TEST_USERS.owner);
      await openExercisePicker(owner);
      await owner.getByRole("button", { name: "Create", exact: true }).click();
      await expect(owner.getByText("Create Exercise")).toBeVisible({
        timeout: 10_000,
      });
      await owner.getByLabel("Exercise Name").fill(name);
      await selectNative(owner, "equipment", "dumbbell");
      await selectNative(owner, "primaryMuscleGroup", "biceps");
      await selectNative(owner, "exerciseType", "weight & reps");
      await owner.getByRole("button", { name: "Save", exact: true }).click();
      await expect(
        owner.getByRole("heading", { name: "Custom exercises" }).first(),
      ).toBeVisible({ timeout: 20_000 });

      // After re-entering the picker the custom exercise is still listed.
      await openExercisePicker(owner);
      await owner.getByPlaceholder("Type to search...").last().fill(name);
      await expect(
        owner
          .getByRole("button", {
            name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
          })
          .first(),
      ).toBeVisible({ timeout: 20_000 });
    } finally {
      await ownerCtx.close();
    }

    // The spectator cannot see it (no Custom exercises heading at all
    // for a fresh account, and the name does not match anything).
    const spectatorCtx = await browser.newContext();
    const spectator = await spectatorCtx.newPage();
    try {
      await signInAs(spectator, TEST_USERS.spectator);
      await openExercisePicker(spectator);
      await spectator.getByPlaceholder("Type to search...").fill(name);
      await expect(
        spectator
          .getByRole("button", {
            name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
          })
          .first(),
      ).toHaveCount(0, { timeout: 20_000 });
      await expect(
        spectator.getByRole("heading", { name: "Custom exercises" }),
      ).toHaveCount(0);
    } finally {
      await spectatorCtx.close();
    }
  });
});
