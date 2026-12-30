import { expect, test, type Browser, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  addExerciseFromEditor,
  openExercisePicker,
  setTable,
  startEmptyWorkout,
  unique,
} from "./helpers/ui";

/**
 * Bottom-sheet (DrawerMenu) menu captures: live set-type and
 * exercise menus, routine-editor exercise menu, and routine hub
 * menu. Local-only: run with `pnpm test:shots` (the `shots`
 * project; see docs/agent/playwright.md). Self-skips unless
 * SHOTS=1 and E2E_STAGING is unset; there is no staging mirror.
 */
const SHOTS_DIR = process.env.SHOTS_DIR ?? "test-results/menu-shots";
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
  // Create the output dir here, not in beforeAll, so skipped
  // (non-capture) runs leave no stray directory behind.
  mkdirSync(SHOTS_DIR, { recursive: true });
  await page
    .waitForLoadState("networkidle", { timeout: 15_000 })
    .catch(() => {});
  await page.waitForTimeout(1_000);
  await page.screenshot({ path: join(SHOTS_DIR, name) });
}

/** Pick the first exercise whose name matches (duplicate seed names exist). */
async function pickExercise(page: Page, name: string) {
  await page.getByPlaceholder("Type to search...").last().fill(name);
  await page
    .getByRole("button", {
      name: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    })
    .first()
    .click();
  // `.first()`: the picker still lists the exercise (headings too).
  await expect(
    page.getByRole("heading", { name, exact: true }).first(),
  ).toBeVisible({ timeout: 20_000 });
}

test("live set and exercise menus", async ({ browser }) => {
  test.skip(
    process.env.SHOTS !== "1" || process.env.E2E_STAGING === "1",
    "Set SHOTS=1 (locally only) to run the menu captures.",
  );
  test.setTimeout(300_000);
  const page = await newShotsPage(browser);
  try {
    await signInAs(page, TEST_USERS.owner);

    await startEmptyWorkout(page);
    // Full name: a bare "Bench" filter matches Incline Bench first.
    await addExercise(page, BENCH, BENCH);

    // Set-type menu: click the first cell (set indicator) of row 1.
    const table = setTable(page, BENCH);
    await expect(table).toBeVisible({ timeout: 20_000 });
    await table.getByRole("row").nth(1).locator(":scope > *").first().click();
    await expect(page.getByRole("menu", { name: "Set Menu" })).toBeVisible({
      timeout: 10_000,
    });
    await shot(page, "menu-set-390.png");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu", { name: "Set Menu" })).toBeHidden({
      timeout: 10_000,
    });

    // Exercise menu: the first "Exercise menu" ellipsis trigger.
    await page.getByRole("button", { name: "Exercise menu" }).first().click();
    await expect(page.getByRole("menu", { name: "Exercise Menu" })).toBeVisible(
      { timeout: 10_000 },
    );
    await shot(page, "menu-exercise-390.png");
  } finally {
    await page.context().close();
  }
});

test("routine-editor exercise menu", async ({ browser }) => {
  test.skip(
    process.env.SHOTS !== "1" || process.env.E2E_STAGING === "1",
    "Set SHOTS=1 (locally only) to run the menu captures.",
  );
  test.setTimeout(300_000);
  const page = await newShotsPage(browser);
  try {
    await signInAs(page, TEST_USERS.owner);

    await openExercisePicker(page);
    await pickExercise(page, BENCH);
    await addExerciseFromEditor(page);
    await pickExercise(page, "Deadlift (Barbell)");

    await page.getByRole("button", { name: "Exercise menu" }).first().click();
    await expect(page.getByRole("menu", { name: "Exercise Menu" })).toBeVisible(
      { timeout: 10_000 },
    );
    await shot(page, "menu-routine-exercise-390.png");
  } finally {
    await page.context().close();
  }
});

test("routine hub menu", async ({ browser }) => {
  test.skip(
    process.env.SHOTS !== "1" || process.env.E2E_STAGING === "1",
    "Set SHOTS=1 (locally only) to run the menu captures.",
  );
  test.setTimeout(300_000);
  const page = await newShotsPage(browser);
  try {
    await signInAs(page, TEST_USERS.owner);

    await openExercisePicker(page);
    await pickExercise(page, BENCH);
    const title = unique("Menu Routine");
    await page.getByPlaceholder("Routine title").fill(title);
    await page
      .getByRole("button", { name: "Create", exact: true })
      .last()
      .click();
    await expect(page).toHaveURL(/\/workout$/, { timeout: 20_000 });
    await expect(page.getByRole("heading", { name: title })).toBeVisible({
      timeout: 20_000,
    });

    // The hub card's ellipsis trigger has no aria-label; lucide's
    // `lucide-ellipsis` class is unique on this page.
    await page.locator("button:has(svg.lucide-ellipsis)").click();
    await expect(page.getByRole("menu", { name: "Routine Menu" })).toBeVisible({
      timeout: 10_000,
    });
    await shot(page, "menu-routine-hub-390.png");
  } finally {
    await page.context().close();
  }
});
