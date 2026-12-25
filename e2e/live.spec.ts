import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  discardFromBanner,
  discardWorkout,
  fillSetValue,
  setTable,
  setValue,
  startEmptyWorkout,
  toggleSetDone,
} from "./helpers/ui";

const EXERCISE = "Bench Press (Barbell)";

/**
 * Realtime spectating: the owner edits a set (blur-commit) and marks
 * it done; the spectator, on the same workout URL in a second
 * browser context, must see the values without reloading, and the
 * spectator's inputs must be read-only.
 */
test("owner edits a set and the spectator sees it in realtime", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const ownerCtx = await browser.newContext();
  const spectatorCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  const spectator = await spectatorCtx.newPage();
  await signInAs(owner, TEST_USERS.owner);
  await signInAs(spectator, TEST_USERS.spectator);

  try {
    const workoutUrl = await startEmptyWorkout(owner);
    await addExercise(owner, "Bench Press (Barbell)", EXERCISE);

    // Spectator joins the live workout.
    await spectator.goto(workoutUrl);
    await expect(
      spectator.getByText("Spectate Workout", { exact: true }).last(),
    ).toBeVisible({ timeout: 20_000 });
    await expect(setTable(spectator, EXERCISE)).toBeVisible({
      timeout: 20_000,
    });

    // Owner fills KG/REPS; DebouncedInput commits on blur.
    await fillSetValue(owner, EXERCISE, 0, "KG", "60");
    await fillSetValue(owner, EXERCISE, 0, "REPS", "10");

    // Spectator sees the values without reloading.
    await expect
      .poll(async () => await setValue(spectator, EXERCISE, 0, "KG"), {
        timeout: 20_000,
      })
      .toBe("60");
    await expect
      .poll(async () => await setValue(spectator, EXERCISE, 0, "REPS"), {
        timeout: 20_000,
      })
      .toBe("10");

    // Spectator inputs are read-only (KG is the third cell).
    const spectatorInput = setTable(spectator, EXERCISE)
      .getByRole("row")
      .nth(1)
      .locator(":scope > *")
      .nth(2)
      .locator("input");
    await expect(spectatorInput)
      .toBeDisabled()
      .catch(async () => {
        await expect(spectatorInput).toHaveAttribute("readonly", "");
      });

    // Marking the set done propagates: spectator navbar shows 1/1.
    await toggleSetDone(owner, EXERCISE, 0);
    await expect
      .poll(async () => spectator.locator("nav").last().innerText(), {
        timeout: 20_000,
      })
      .toContain("1/1");

    // Owner discards the workout at the end of the test.
    await discardWorkout(owner);
  } finally {
    await ownerCtx.close();
    await spectatorCtx.close();
  }
});

/**
 * Non-follower direct URL (smoke §9): pin current behaviour — a
 * non-follower opening the live URL directly still gets the
 * read-only spectate view (no Finish button, no edit access).
 * TODO: confirm this is the intended policy vs. blocking.
 */
test("non-follower opening the live URL gets read-only spectate view", async ({
  browser,
}) => {
  test.setTimeout(120_000);
  const ownerCtx = await browser.newContext();
  const spectatorCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  const spectator = await spectatorCtx.newPage();
  await signInAs(owner, TEST_USERS.owner);
  await signInAs(spectator, TEST_USERS.spectator);

  try {
    // Ensure the spectator does not follow the owner.
    await spectator.goto(`/user/${TEST_USERS.owner.username}`, {
      waitUntil: "domcontentloaded",
    });
    await expect(async () => {
      const follow = spectator.getByRole("button", {
        name: "Follow",
        exact: true,
      });
      const following = spectator.getByRole("button", {
        name: "Following",
        exact: true,
      });
      expect(
        (await follow.isVisible().catch(() => false)) ||
          (await following.isVisible().catch(() => false)),
      ).toBe(true);
    }).toPass({ timeout: 20_000 });
    const following = spectator.getByRole("button", {
      name: "Following",
      exact: true,
    });
    if (await following.isVisible().catch(() => false)) {
      await following.click();
      await expect(
        spectator.getByRole("button", { name: "Follow", exact: true }),
      ).toBeVisible({ timeout: 20_000 });
    }

    const workoutUrl = await startEmptyWorkout(owner);
    await addExercise(owner, "Bench Press (Barbell)", EXERCISE);

    await spectator.goto(workoutUrl);
    await expect(
      spectator.getByText("Spectate Workout", { exact: true }).last(),
    ).toBeVisible({ timeout: 20_000 });
    await expect(setTable(spectator, EXERCISE)).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      spectator.getByRole("button", { name: "Finish", exact: true }),
    ).toHaveCount(0);

    // Set is undone, so Finish is disabled; discard via the banner.
    await discardFromBanner(owner);
  } finally {
    await ownerCtx.close();
    await spectatorCtx.close();
  }
});
