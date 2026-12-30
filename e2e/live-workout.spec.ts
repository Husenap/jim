import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import {
  installConsoleNoiseFilter,
  removeConsoleNoisePatterns,
} from "./helpers/browser-noise";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  clickPrevious,
  discardFromBanner,
  discardWorkout,
  fillSetValue,
  fixedNavbar,
  openExerciseDrawer,
  openExerciseMenu,
  selectNative,
  openFinishDrawer,
  openSetMenu,
  pairSuperset,
  previousCellText,
  publishWorkout,
  removeFromSuperset,
  setRowCount,
  setTable,
  setType,
  setValue,
  startEmptyWorkout,
  toggleSetDone,
  unique,
} from "./helpers/ui";

const EXERCISE = "Bench Press (Barbell)";

/**
 * Live-workout flow, consolidated into one test with one sign-in:
 * set grid, banner, finish-form and rejection behaviour, exercise
 * menu, supersets, set types and the PREVIOUS column. Each step
 * starts a fresh empty workout and discards it before the next, so
 * no step inherits an active workout. Order matters in two places:
 * clearing runs before any publish (its "no previous set" premise),
 * and the PREVIOUS column runs last (it publishes a source workout).
 */
test("live workout flow: sets, finish gating, supersets, previous column", async ({
  page,
}) => {
  test.setTimeout(900_000);
  await signInAs(page, TEST_USERS.owner);

  /** Clearing a set cell saves as empty, not 0 or NaN (smoke §8). */
  await test.step("clearing a set value saves as empty", async () => {
    await startEmptyWorkout(page);
    await addExercise(page, EXERCISE, EXERCISE);
    // First-ever workout for this exercise: no previous set yet.
    await expect(previousCellText(page, EXERCISE, 0)).resolves.toBe("-");
    await fillSetValue(page, EXERCISE, 0, "KG", "60");
    await expect.poll(() => setValue(page, EXERCISE, 0, "KG")).toBe("60");

    await fillSetValue(page, EXERCISE, 0, "KG", "");
    await expect
      .poll(() => setValue(page, EXERCISE, 0, "KG"), { timeout: 20_000 })
      .toBe("");

    await page.reload({ waitUntil: "domcontentloaded" });
    await expect
      .poll(() => setValue(page, EXERCISE, 0, "KG"), { timeout: 20_000 })
      .toBe("");

    await discardFromBanner(page);
  });

  /**
   * Set-grid behaviour (smoke §8): set-type menu colours/persists,
   * Add/Remove Set, exercise note commit-on-blur, and Finish gating
   * (disabled until every set is done).
   */
  await test.step("set types, add/remove set, note and Finish gating", async () => {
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
    const note = page.getByPlaceholder("Add a note…");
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
  await test.step("banner Resume returns to the live workout", async () => {
    const workoutUrl = await startEmptyWorkout(page);
    await addExercise(page, "Bench Press (Barbell)", EXERCISE);

    await page.goto("/home", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Workout in progress").last()).toBeVisible({
      timeout: 20_000,
    });
    await page
      .getByRole("link", { name: "Resume", exact: true })
      .last()
      .click();
    await expect(page).toHaveURL(workoutUrl, { timeout: 20_000 });
    await expect(setTable(page, EXERCISE)).toBeVisible({ timeout: 20_000 });

    // Set is undone, so Finish is disabled; discard via the banner.
    await discardFromBanner(page);
  });

  /** Closing the finish form keeps the workout active and editable (§10). */
  await test.step("cancelling the finish form keeps the workout active", async () => {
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
  await test.step("starting a second workout is rejected with a toast", async () => {
    await startEmptyWorkout(page);
    // The rejection is the pinned behaviour (toast below); silence the
    // expected Convex server error so it does not flood the output.
    await installConsoleNoiseFilter(page, [
      "activeWorkouts:create",
      "Can't get current user",
      "User already has active workout!",
    ]);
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

    // Scope the rejection signature to this step only: the two
    // `startEmptyWorkout` signatures above stay installed (that
    // helper is reused below), but nothing later needs to silence
    // a duplicate-workout rejection.
    await removeConsoleNoisePatterns(page, [
      "User already has active workout!",
    ]);

    await discardFromBanner(page);
  });

  /** Exercise menu: replace an exercise, then remove it (smoke §8). */
  await test.step("exercise menu replaces and removes an exercise", async () => {
    await startEmptyWorkout(page);
    await addExercise(page, "Bench Press (Barbell)", EXERCISE);

    await openExerciseMenu(page, EXERCISE);
    await page.getByRole("menuitem", { name: "Replace Exercise" }).click();
    await expect(page.getByPlaceholder("Type to search…")).toBeVisible({
      timeout: 10_000,
    });
    await page.getByPlaceholder("Type to search…").fill("Deadlift (Barbell)");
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

    // Leave no active workout for the next step (a fresh sign-in used
    // to wipe this in the old separate test).
    await discardFromBanner(page);
  });

  /**
   * Live-workout supersets (smoke §8): pairing two exercises puts both
   * in one group (menu offers "Remove from Superset"); ungrouping
   * restores "Add to Superset".
   */
  await test.step("live superset: pair then ungroup two exercises", async () => {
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

  /** All four set types set the SET-column indicator (smoke §8). */
  await test.step("set types Normal, Failure and Drop show distinct indicators", async () => {
    await startEmptyWorkout(page);
    await addExercise(page, EXERCISE, EXERCISE);
    // Click one set at a time, waiting for each row: rapid-fire clicks
    // against the re-rendering button intermittently drop one.
    let count = await setRowCount(page, EXERCISE);
    while (count < 4) {
      await page.getByRole("button", { name: "Add Set", exact: true }).click();
      await expect
        .poll(() => setRowCount(page, EXERCISE), { timeout: 10_000 })
        .toBeGreaterThan(count);
      count = await setRowCount(page, EXERCISE);
    }

    await setType(page, EXERCISE, 1, "Failure Set");
    await setType(page, EXERCISE, 2, "Drop Set");
    await setType(page, EXERCISE, 3, "Normal Set");

    const indicator = (row: number) =>
      page
        .getByRole("grid", { name: `Sets for ${EXERCISE}` })
        .getByRole("row")
        .nth(row + 1)
        .locator(":scope > *")
        .first();
    await expect(indicator(1).getByText("F", { exact: true })).toBeVisible();
    await expect(indicator(2).getByText("D", { exact: true })).toBeVisible();
    // A normal set shows its ordinal (warm-up sets excluded; none here).
    await expect(indicator(3).getByText("4", { exact: true })).toBeVisible();

    await discardFromBanner(page);
  });

  /**
   * Previous column (smoke §8): after publishing a workout, the next
   * workout for the same exercise shows the previous set; clicking it
   * copies reps/weight. First-ever workout shows "-".
   */
  await test.step("previous column shows and copies the last workout's set", async () => {
    await publishWorkout(
      page,
      unique("E2E Previous Source"),
      EXERCISE,
      "80",
      "5",
    );

    await startEmptyWorkout(page);
    await addExercise(page, EXERCISE, EXERCISE);
    await expect
      .poll(() => previousCellText(page, EXERCISE, 0))
      .toBe("80kg x 5");

    await clickPrevious(page, EXERCISE, 0);
    await expect
      .poll(() => setValue(page, EXERCISE, 0, "KG"), { timeout: 20_000 })
      .toBe("80");
    await expect
      .poll(() => setValue(page, EXERCISE, 0, "REPS"), { timeout: 20_000 })
      .toBe("5");

    await discardFromBanner(page);
  });

  /** Setting bodyweight from the live workout persists and clears the
   *  warning triangle (smoke: bodyweight exercise in a fresh workout). */
  await test.step("live bodyweight submit clears the warning", async () => {
    // Clear any stored bodyweight so the warning triangle appears.
    await page.goto("/profile/edit");
    await page.getByLabel("Bodyweight (hidden)").fill("");
    const save = page.getByRole("button", { name: "Save", exact: true });
    await expect(save).toBeVisible({ timeout: 20_000 });
    if (await save.isEnabled()) {
      await save.click();
      await expect(save).toBeDisabled({ timeout: 20_000 });
    }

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
    await page.keyboard.press("Escape");
    await expect(page.getByPlaceholder("Type to search…").last()).toBeHidden({
      timeout: 10_000,
    });

    await addExercise(page, exerciseName, exerciseName);
    const triangle = page.getByLabel("No bodyweight set");
    await expect(triangle).toBeVisible({ timeout: 20_000 });

    await openExerciseMenu(page, exerciseName, "live");
    await page.getByRole("menuitem", { name: "Update Bodyweight" }).click();
    await expect(
      page.getByRole("heading", { name: "Set Bodyweight" }),
    ).toBeVisible({ timeout: 10_000 });
    await page.getByLabel("Today's Bodyweight").fill("80");
    await page.getByRole("button", { name: "Set Bodyweight" }).click();
    await expect(
      page.getByRole("heading", { name: "Set Bodyweight" }),
    ).toBeHidden({ timeout: 20_000 });
    await expect(triangle).toBeHidden({ timeout: 20_000 });

    await discardFromBanner(page);
  });
});
