import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  discardFromBanner,
  fillSetValue,
  setRowCount,
  setTable,
  startEmptyWorkout,
  toggleSetDone,
} from "./helpers/ui";

/**
 * Swipe-to-delete captures (#28): the set table closed, mid-drag,
 * with the Delete action revealed, and after the set is deleted.
 * Local-only: run with `SHOTS=1` and `--project=shots` (see
 * docs/agent/playwright.md). Self-skips unless `SHOTS=1` and
 * `E2E_STAGING` is unset; there is no staging mirror.
 */
const SHOTS_DIR = process.env.SHOTS_DIR ?? "test-results/swipe-shots";
const BENCH = "Bench Press (Barbell)";

async function newShotsPage(browser: Browser): Promise<Page> {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "en-US",
    colorScheme: process.env.SHOTS_DARK === "1" ? "dark" : "light",
  });
  return ctx.newPage();
}

async function shot(page: Page, name: string) {
  mkdirSync(SHOTS_DIR, { recursive: true });
  await page
    .waitForLoadState("networkidle", { timeout: 15_000 })
    .catch(() => {});
  await page.waitForTimeout(1_000);
  await page.screenshot({ path: join(SHOTS_DIR, name) });
}

/** Add a set row via the "Add Set" button (first exercise on the page). */
async function addSet(page: Page) {
  const add = page
    .getByRole("button", { name: "Add Set", exact: true })
    .first();
  await expect(add).toBeVisible({ timeout: 10_000 });
  await add.click();
}

test("swipe a set to reveal Delete", async ({ browser }) => {
  test.skip(
    process.env.SHOTS !== "1" || process.env.E2E_STAGING === "1",
    "Set SHOTS=1 (locally only) to run the swipe captures.",
  );
  test.setTimeout(300_000);
  const page = await newShotsPage(browser);
  try {
    await signInAs(page, TEST_USERS.owner);

    await startEmptyWorkout(page);
    await addExercise(page, BENCH, BENCH);
    await addSet(page);
    await addSet(page);
    await expect.poll(() => setRowCount(page, BENCH)).toBe(3);
    await fillSetValue(page, BENCH, 0, "KG", "60");
    await fillSetValue(page, BENCH, 0, "REPS", "8");
    await fillSetValue(page, BENCH, 1, "KG", "80");
    await fillSetValue(page, BENCH, 1, "REPS", "5");
    await fillSetValue(page, BENCH, 2, "KG", "85");
    await fillSetValue(page, BENCH, 2, "REPS", "5");
    await toggleSetDone(page, BENCH, 0);

    const table = setTable(page, BENCH);
    await expect(table).toBeVisible({ timeout: 20_000 });
    await shot(page, "swipe-closed-390.png");

    // Drag from inside the second set's Weight input: the input
    // fills its column, so a swipe must start there, not only on
    // empty row surface. Taps still focus the input; the drag only
    // takes over past the horizontal threshold.
    const weightInput = page.getByLabel("Weight for set 2");
    await expect(weightInput).toBeVisible({ timeout: 10_000 });
    const box = await weightInput.boundingBox();
    if (!box) throw new Error("Weight input has no bounding box");
    const startX = box.x + box.width / 2;
    const startY = box.y + box.height / 2;

    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX - 48, startY, { steps: 6 });
    await page.screenshot({ path: join(SHOTS_DIR, "swipe-mid-drag-390.png") });
    await page.mouse.move(startX - 130, startY, { steps: 6 });
    await page.mouse.up();
    // Let the spring settle on the open position.
    await expect(
      page.getByRole("button", { name: "Delete set 2" }),
    ).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(600);
    await shot(page, "swipe-open-390.png");

    await page.getByRole("button", { name: "Delete set 2" }).click();
    await expect.poll(() => setRowCount(page, BENCH)).toBe(2);
    await shot(page, "swipe-after-delete-390.png");

    await discardFromBanner(page);
  } finally {
    await page.context().close();
  }
});
