import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  clickPrevious,
  discardFromBanner,
  fillSetValue,
  previousCellText,
  publishWorkout,
  setRowCount,
  setType,
  setValue,
  startEmptyWorkout,
  unique,
} from "./helpers/ui";

const EXERCISE = "Bench Press (Barbell)";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.owner);
});

/** All four set types set the SET-column indicator (smoke §8). */
test("set types Normal, Failure and Drop show distinct indicators", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await startEmptyWorkout(page);
  await addExercise(page, EXERCISE, EXERCISE);
  await page.getByRole("button", { name: "Add Set", exact: true }).click();
  await page.getByRole("button", { name: "Add Set", exact: true }).click();
  await page.getByRole("button", { name: "Add Set", exact: true }).click();
  await expect.poll(() => setRowCount(page, EXERCISE)).toBe(4);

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
test("previous column shows and copies the last workout's set", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await publishWorkout(
    page,
    unique("E2E Previous Source"),
    EXERCISE,
    "80",
    "5",
  );

  await startEmptyWorkout(page);
  await addExercise(page, EXERCISE, EXERCISE);
  await expect.poll(() => previousCellText(page, EXERCISE, 0)).toBe("80kg x 5");

  await clickPrevious(page, EXERCISE, 0);
  await expect
    .poll(() => setValue(page, EXERCISE, 0, "KG"), { timeout: 20_000 })
    .toBe("80");
  await expect
    .poll(() => setValue(page, EXERCISE, 0, "REPS"), { timeout: 20_000 })
    .toBe("5");

  await discardFromBanner(page);
});

/** Clearing a set cell saves as empty, not 0 or NaN (smoke §8). */
test("clearing a set value saves as empty", async ({ page }) => {
  test.setTimeout(120_000);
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
