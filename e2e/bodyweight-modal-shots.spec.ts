import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  discardFromBanner,
  openExerciseDrawer,
  openExerciseMenu,
  selectNative,
  startEmptyWorkout,
  unique,
} from "./helpers/ui";

/**
 * Bodyweight-modal capture for PR #241 feedback: with no bodyweight
 * set, a bodyweight exercise shows the warning triangle in the live
 * workout, and the "Set Bodyweight" modal must match the v2 layout
 * (placeholder inside the field, full-width primary button, centred
 * Cancel) whether opened from the triangle or from the exercise
 * menu. 390×844 only; theme via the browser `colorScheme` from
 * SHOTS_DARK. Local-only: run with `pnpm test:shots` (the `shots`
 * project; see docs/agent/playwright.md). Self-skips unless
 * SHOTS=1 and E2E_STAGING is unset; there is no staging mirror.
 */
const SHOTS_DIR =
  process.env.SHOTS_DIR ?? "test-results/bodyweight-modal-shots";

async function shot(page: Page, name: string) {
  await page
    .waitForLoadState("networkidle", { timeout: 15_000 })
    .catch(() => {});
  await page.waitForTimeout(1_500);
  await page.screenshot({ path: join(SHOTS_DIR, name) });
}

/** Clear the profile bodyweight so a new workout inherits none. */
async function clearProfileBodyweight(page: Page) {
  await page.goto("/profile/edit");
  await page.getByLabel("Bodyweight (hidden)").fill("");
  // signInAs wipes Convex data, so the field (and Save) may already
  // be clean: only save when the button is enabled, else the click
  // waits forever on a disabled button.
  const save = page.getByRole("button", { name: "Save", exact: true });
  await expect(save).toBeVisible({ timeout: 20_000 });
  if (await save.isEnabled()) {
    await save.click();
    await expect(save).toBeDisabled({ timeout: 20_000 });
  }
}

test("bodyweight modal screenshot set", async ({ browser }) => {
  test.skip(
    process.env.SHOTS !== "1" || process.env.E2E_STAGING === "1",
    "Set SHOTS=1 (locally only) to run the bodyweight-modal screenshot set.",
  );
  test.setTimeout(300_000);
  mkdirSync(SHOTS_DIR, { recursive: true });
  const colorScheme = process.env.SHOTS_DARK === "1" ? "dark" : "light";
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "en-US",
    colorScheme,
  });
  const page = await ctx.newPage();
  try {
    await signInAs(page, TEST_USERS.owner);
    await clearProfileBodyweight(page);

    // Create a bodyweight exercise (submission only registers it;
    // it is not added to the workout automatically).
    await startEmptyWorkout(page);
    await openExerciseDrawer(
      page,
      page.getByRole("button", { name: "Add exercise" }).last(),
    );
    await page
      .getByRole("button", { name: "Create", exact: true })
      .last()
      .click();
    await expect(page.getByText("Create Exercise")).toBeVisible({
      timeout: 10_000,
    });
    const exerciseName = unique("E2E BW Pull Up");
    await page.getByLabel("Exercise Name").fill(exerciseName);
    await selectNative(page, "equipment", "dumbbell");
    await selectNative(page, "primaryMuscleGroup", "biceps");
    await selectNative(page, "exerciseType", "bodyweight reps");
    await page
      .getByRole("button", { name: "Save", exact: true })
      .last()
      .click();
    await expect(page.getByText("Create Exercise")).toBeHidden({
      timeout: 20_000,
    });
    // The drawer is still open; dismiss it (Escape) before re-opening
    // via addExercise, whose "Add exercise" click would otherwise
    // wait forever behind the overlay.
    await page.keyboard.press("Escape");
    await expect(page.getByPlaceholder("Type to search...").last()).toBeHidden({
      timeout: 10_000,
    });

    // Add it to the workout: with no bodyweight set, the warning
    // triangle must appear next to the exercise header.
    await addExercise(page, exerciseName, exerciseName);
    // getByLabel, not getByRole: the Tooltip.Trigger wrapper div
    // also exposes role="button" with the same name.
    const triangle = page.getByLabel("No bodyweight set");
    await expect(triangle).toBeVisible({ timeout: 20_000 });
    await shot(page, "live-bodyweight-warning-390.png");

    // Triangle opens the modal.
    await triangle.click();
    await expect(
      page.getByRole("heading", { name: "Set Bodyweight" }),
    ).toBeVisible({ timeout: 10_000 });
    await shot(page, "bodyweight-modal-390.png");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Set Bodyweight" }),
    ).toBeHidden({ timeout: 10_000 });

    // The exercise-menu path opens the same modal.
    await openExerciseMenu(page, exerciseName, "live");
    await page.getByRole("menuitem", { name: "Update Bodyweight" }).click();
    await expect(
      page.getByRole("heading", { name: "Set Bodyweight" }),
    ).toBeVisible({ timeout: 10_000 });
    await shot(page, "bodyweight-modal-menu-390.png");
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Set Bodyweight" }),
    ).toBeHidden({ timeout: 10_000 });

    await discardFromBanner(page);
  } finally {
    await ctx.close();
  }
});
