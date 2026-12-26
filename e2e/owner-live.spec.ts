import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  discardFromBanner,
  discardWorkout,
  fillSetValue,
  fixedNavbar,
  openExerciseMenu,
  openFinishDrawer,
  openSetMenu,
  setRowCount,
  setTable,
  setValue,
  startEmptyWorkout,
  toggleSetDone,
} from "./helpers/ui";

const EXERCISE = "Bench Press (Barbell)";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.owner);
});

/**
 * Set-grid behaviour (smoke §8): set-type menu colours/persists,
 * Add/Remove Set, exercise note commit-on-blur, and Finish gating
 * (disabled until every set is done).
 */
test("set types, add/remove set, note and Finish gating", async ({ page }) => {
  test.setTimeout(120_000);
  const workoutUrl = await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)", EXERCISE);
  expect(await setRowCount(page, EXERCISE)).toBe(1);

  // Finish is disabled until the only set is marked done.
  const finishButton = page
    .getByRole("button", { name: "Finish", exact: true })
    .last();
  await expect(finishButton).toBeDisabled();

  // Mark the set Warm Up via the SET-column menu; indicator shows "W".
  await openSetMenu(page, EXERCISE, 0);
  await page.getByRole("menuitem", { name: "Warm Up Set" }).click();
  await expect(
    setTable(page, EXERCISE)
      .getByRole("row")
      .nth(1)
      .locator(":scope > *")
      .first()
      .getByText("W", { exact: true }),
  ).toBeVisible({ timeout: 10_000 });

  // Add a second set, then remove it again.
  await page.getByRole("button", { name: "Add Set", exact: true }).click();
  await expect.poll(() => setRowCount(page, EXERCISE)).toBe(2);
  await openSetMenu(page, EXERCISE, 1);
  await page.getByRole("menuitem", { name: "Remove Set" }).click();
  await expect.poll(() => setRowCount(page, EXERCISE)).toBe(1);

  // Exercise note commits on blur and survives a reload.
  const note = page.getByPlaceholder("Add a note...");
  await note.fill("felt strong today");
  await expect(note).toHaveValue("felt strong today", { timeout: 10_000 });
  await note.blur();
  // The blur commit is fire-and-forget; give the mutation time to
  // reach the server before reloading, or the reload races it.
  await page.waitForTimeout(2_000);
  await page.reload();
  await expect(page.getByText("felt strong today")).toBeVisible({
    timeout: 20_000,
  });
  // Warm Up type also persists after reload.
  await expect(
    setTable(page, EXERCISE)
      .getByRole("row")
      .nth(1)
      .locator(":scope > *")
      .first()
      .getByText("W", { exact: true }),
  ).toBeVisible({ timeout: 10_000 });

  // Values + done state enable Finish; navbar shows 1/1.
  await fillSetValue(page, EXERCISE, 0, "KG", "100");
  await fillSetValue(page, EXERCISE, 0, "REPS", "3");
  await expect.poll(() => setValue(page, EXERCISE, 0, "KG")).toBe("100");
  await toggleSetDone(page, EXERCISE, 0);
  await expect(fixedNavbar(page)).toContainText("1/1");
  // Navbar strip (smoke §8): volume sums done sets (100 kg × 3 reps)
  // and the duration ticks from the workout start.
  await expect(fixedNavbar(page)).toContainText("300 kg");
  await expect(fixedNavbar(page)).toContainText("Duration");
  await expect(fixedNavbar(page)).toContainText(/\d+s/);
  await expect(finishButton).toBeEnabled();

  // Refreshing mid-workout restores values and done state.
  await page.reload({ waitUntil: "domcontentloaded" });
  await expect
    .poll(() => setValue(page, EXERCISE, 0, "KG"), { timeout: 20_000 })
    .toBe("100");
  await expect
    .poll(() => setValue(page, EXERCISE, 0, "REPS"), { timeout: 20_000 })
    .toBe("3");
  await expect(fixedNavbar(page)).toContainText("1/1");
  await expect(
    page.getByRole("button", { name: "Finish", exact: true }).last(),
  ).toBeEnabled();

  // Discard to leave no active workout behind.
  await discardWorkout(page);
  expect(workoutUrl).toMatch(/\/workout\/live\//);
});

/** The bottom-navbar banner resumes the live workout (smoke §2/§8). */
test("banner Resume returns to the live workout", async ({ page }) => {
  test.setTimeout(120_000);
  const workoutUrl = await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)", EXERCISE);

  await page.goto("/home", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Workout in progress").last()).toBeVisible({
    timeout: 20_000,
  });
  await page
    .getByRole("button", { name: "Resume", exact: true })
    .last()
    .click();
  await expect(page).toHaveURL(workoutUrl, { timeout: 20_000 });
  await expect(setTable(page, EXERCISE)).toBeVisible({ timeout: 20_000 });

  // Set is undone, so Finish is disabled; discard via the banner.
  await discardFromBanner(page);
});

/** Closing the finish form keeps the workout active and editable (§10). */
test("cancelling the finish form keeps the workout active", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const workoutUrl = await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)", EXERCISE);
  await fillSetValue(page, EXERCISE, 0, "KG", "60");
  await fillSetValue(page, EXERCISE, 0, "REPS", "10");
  await toggleSetDone(page, EXERCISE, 0);

  await openFinishDrawer(page);
  // The drawer has no close button; dismiss via Escape, falling back
  // to a backdrop click.
  await page.keyboard.press("Escape");
  try {
    await expect(
      page.getByRole("button", { name: "Save", exact: true }),
    ).toHaveCount(0, { timeout: 5_000 });
  } catch {
    await page.mouse.click(100, 400);
    await expect(
      page.getByRole("button", { name: "Save", exact: true }),
    ).toHaveCount(0, { timeout: 10_000 });
  }

  await expect(page).toHaveURL(workoutUrl);
  await expect
    .poll(() => setValue(page, EXERCISE, 0, "KG"), { timeout: 20_000 })
    .toBe("60");
  await expect(
    page.getByRole("button", { name: "Finish", exact: true }).last(),
  ).toBeEnabled();

  await discardWorkout(page);
});

/** Starting a second workout while one is active is rejected (§8). */
test("starting a second workout is rejected with a toast", async ({ page }) => {
  test.setTimeout(120_000);
  await startEmptyWorkout(page);
  await page.goto("/workout", { waitUntil: "domcontentloaded" });
  const start = page.getByRole("button", { name: "Start Empty Workout" });
  await expect(start).toBeVisible({ timeout: 20_000 });
  // First click can be swallowed before hydration; retry until the
  // toast shows (it auto-dismisses, so poll after each click).
  for (let attempt = 0; attempt < 3; attempt++) {
    await start.click();
    try {
      await expect(page.getByText("Failed to start workout")).toBeVisible({
        timeout: 3_000,
      });
      break;
    } catch {
      // Click swallowed; retry.
    }
  }
  await expect(page.getByText("Failed to start workout")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page).toHaveURL(/\/workout$/);

  await discardFromBanner(page);
});

/** Exercise menu: replace an exercise, then remove it (smoke §8). */
test("exercise menu replaces and removes an exercise", async ({ page }) => {
  test.setTimeout(120_000);
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)", EXERCISE);

  await openExerciseMenu(page, EXERCISE);
  await page.getByRole("menuitem", { name: "Replace Exercise" }).click();
  await expect(page.getByPlaceholder("Type to search...")).toBeVisible({
    timeout: 10_000,
  });
  await page.getByPlaceholder("Type to search...").fill("Deadlift (Barbell)");
  await page
    .getByRole("button", {
      name: /Deadlift \(Barbell\)/,
    })
    .first()
    .click();
  await expect(setTable(page, "Deadlift (Barbell)")).toBeVisible({
    timeout: 20_000,
  });
  await expect(setTable(page, EXERCISE)).toHaveCount(0);

  await openExerciseMenu(page, "Deadlift (Barbell)");
  await page.getByRole("menuitem", { name: "Remove Exercise" }).click();
  await expect(setTable(page, "Deadlift (Barbell)")).toHaveCount(0, {
    timeout: 20_000,
  });
});
