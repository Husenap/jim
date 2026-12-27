import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  discardFromBanner,
  discardWorkout,
  fillSetValue,
  openFinishDrawer,
  setTable,
  setValue,
  startEmptyWorkout,
  toggleSetDone,
  unique,
} from "./helpers/ui";

const EXERCISE = "Bench Press (Barbell)";

/**
 * Realtime spectating, consolidated into one test: three two-context
 * scenarios, each with fresh contexts and fresh sign-ins, run as
 * steps. Assets are served from the cross-test asset cache
 * (helpers/asset-cache.ts) via `signInAs`.
 */
test("live spectating: realtime, non-follower, and Home strip", async ({
  browser,
}) => {
  test.setTimeout(600_000);

  /**
   * Realtime spectating: the owner edits a set (blur-commit) and marks
   * it done; the spectator, on the same workout URL in a second
   * browser context, must see the values without reloading, and the
   * spectator's inputs must be read-only.
   */
  await test.step("owner edits a set and the spectator sees it in realtime", async () => {
    const ownerCtx = await browser.newContext();
    const spectatorCtx = await browser.newContext();
    const owner = await ownerCtx.newPage();
    const spectator = await spectatorCtx.newPage();
    try {
      await signInAs(owner, TEST_USERS.owner);
      await signInAs(spectator, TEST_USERS.spectator);

      // Live reads are owner-or-follower only (#110): the spectator
      // must follow the owner to view the workout.
      await spectator.goto(`/user/${TEST_USERS.owner.username}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(async () => {
        expect(
          (await spectator
            .getByRole("button", { name: "Follow", exact: true })
            .isVisible()
            .catch(() => false)) ||
            (await spectator
              .getByRole("button", { name: "Following", exact: true })
              .isVisible()
              .catch(() => false)),
        ).toBe(true);
      }).toPass({ timeout: 20_000 });
      const following = spectator.getByRole("button", {
        name: "Following",
        exact: true,
      });
      if (!(await following.isVisible().catch(() => false))) {
        await spectator
          .getByRole("button", { name: "Follow", exact: true })
          .click();
        await expect(following).toBeVisible({ timeout: 20_000 });
      }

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

      // Spectators get no owner controls: no Finish, no Add exercise,
      // no per-exercise menu, and no done checkboxes.
      await expect(
        spectator.getByRole("button", { name: "Finish", exact: true }),
      ).toHaveCount(0);
      await expect(
        spectator.getByRole("button", { name: "Add exercise", exact: true }),
      ).toHaveCount(0);
      await expect(
        spectator.getByRole("button", { name: "Exercise menu" }),
      ).toHaveCount(0);
      await expect(
        spectator.getByRole("checkbox", { name: /^Mark set .* as done$/ }),
      ).toHaveCount(0);

      // Marking the set done propagates: spectator navbar shows 1/1
      // and the volume (60 kg × 10 reps) without reloading.
      await toggleSetDone(owner, EXERCISE, 0);
      await expect
        .poll(async () => spectator.locator("nav").last().innerText(), {
          timeout: 20_000,
        })
        .toContain("1/1");
      await expect
        .poll(async () => spectator.locator("nav").last().innerText(), {
          timeout: 20_000,
        })
        .toContain("600 kg");
      await expect(spectator.locator("nav").last()).toContainText("Duration");

      // Owner discards the workout at the end of the test.
      await discardWorkout(owner);
    } finally {
      await ownerCtx.close();
      await spectatorCtx.close();
    }
  });

  /**
   * Non-follower direct URL (smoke §9): live reads are owner-or-follower
   * only (#110), so a non-follower opening the live URL directly gets
   * the access-denied view instead of the workout.
   */
  await test.step("non-follower opening the live URL gets the access-denied view", async () => {
    const ownerCtx = await browser.newContext();
    const spectatorCtx = await browser.newContext();
    const owner = await ownerCtx.newPage();
    const spectator = await spectatorCtx.newPage();
    try {
      await signInAs(owner, TEST_USERS.owner);
      await signInAs(spectator, TEST_USERS.spectator);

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
      }
      // Re-prove the non-follower premise before opening the live URL.
      await expect(
        spectator.getByRole("button", { name: "Follow", exact: true }),
      ).toBeVisible({ timeout: 20_000 });

      const workoutUrl = await startEmptyWorkout(owner);
      await addExercise(owner, "Bench Press (Barbell)", EXERCISE);

      await spectator.goto(workoutUrl);
      await expect(
        spectator.getByText("You don't have access to this workout", {
          exact: true,
        }),
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        spectator.getByText("Spectate Workout", { exact: true }),
      ).toHaveCount(0);
      await expect(setTable(spectator, EXERCISE)).toHaveCount(0);

      // Set is undone, so Finish is disabled; discard via the banner.
      await discardFromBanner(owner);
    } finally {
      await ownerCtx.close();
      await spectatorCtx.close();
    }
  });

  /**
   * Live strip (smoke §3/§9): a follower finds the owner's active
   * workout in the Home live strip and enters from there; once the
   * owner finishes, the strip entry disappears.
   */
  await test.step("follower enters live workout from the Home live strip", async () => {
    const ownerCtx = await browser.newContext();
    const spectatorCtx = await browser.newContext();
    const owner = await ownerCtx.newPage();
    const spectator = await spectatorCtx.newPage();
    try {
      await signInAs(owner, TEST_USERS.owner);
      await signInAs(spectator, TEST_USERS.spectator);

      // Spectator follows the owner.
      await spectator.goto(`/user/${TEST_USERS.owner.username}`, {
        waitUntil: "domcontentloaded",
      });
      await expect(async () => {
        expect(
          (await spectator
            .getByRole("button", { name: "Follow", exact: true })
            .isVisible()
            .catch(() => false)) ||
            (await spectator
              .getByRole("button", { name: "Following", exact: true })
              .isVisible()
              .catch(() => false)),
        ).toBe(true);
      }).toPass({ timeout: 20_000 });
      const following = spectator.getByRole("button", {
        name: "Following",
        exact: true,
      });
      if (!(await following.isVisible().catch(() => false))) {
        await spectator
          .getByRole("button", { name: "Follow", exact: true })
          .click();
        await expect(following).toBeVisible({ timeout: 20_000 });
      }

      const workoutUrl = await startEmptyWorkout(owner);
      await addExercise(owner, "Bench Press (Barbell)", EXERCISE);

      // Strip entry: link to the live workout, "live" badge, username.
      await spectator.goto("/home", { waitUntil: "domcontentloaded" });
      const stripLink = spectator.locator(
        `a[href="${new URL(workoutUrl).pathname}"]`,
      );
      await expect(stripLink).toBeVisible({ timeout: 20_000 });
      await expect(stripLink.getByText("live", { exact: true })).toBeVisible();
      await stripLink.click();
      await expect(spectator).toHaveURL(workoutUrl, { timeout: 20_000 });
      await expect(setTable(spectator, EXERCISE)).toBeVisible({
        timeout: 20_000,
      });

      // Owner finishes; the strip entry goes away for the spectator.
      await fillSetValue(owner, EXERCISE, 0, "KG", "60");
      await fillSetValue(owner, EXERCISE, 0, "REPS", "10");
      await toggleSetDone(owner, EXERCISE, 0);
      await openFinishDrawer(owner);
      await owner.getByLabel("Title").fill(unique("E2E Strip Finish"));
      await owner.getByRole("button", { name: "Save", exact: true }).click();
      await expect(owner).toHaveURL(/\/profile$/, { timeout: 20_000 });

      await spectator.goto("/home", { waitUntil: "domcontentloaded" });
      await expect(spectator.locator('a[href^="/workout/live/"]')).toHaveCount(
        0,
        { timeout: 20_000 },
      );
    } finally {
      await ownerCtx.close();
      await spectatorCtx.close();
    }
  });
});
