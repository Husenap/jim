import { expect, type Locator, type Page } from "@playwright/test";
import { installConsoleNoiseFilter } from "./browser-noise";

/** Unique marker per run so created data never collides across runs. */
export const runId = Date.now().toString(36);
export function unique(prefix: string): string {
  return `${prefix} ${runId}`;
}

/** `PageContainer` mounts navbars twice (invisible placeholder + fixed); use `.last()`. */
export function fixedNavbar(page: Page): Locator {
  return page.locator("nav").last();
}

/**
 * Choose a value in a HeroUI `Select` via its hidden native `<select>`
 * (the popover listbox is unreliable to drive in this app). The
 * `name` is the Select's `name` prop.
 */
export async function selectNative(
  page: Page,
  name: string,
  value: string,
): Promise<void> {
  const select = page.locator(`select[name="${name}"]`);
  await expect(select).toHaveCount(1, { timeout: 10_000 });
  await select.selectOption(value);
  // Verify on the native select itself: a button-name check matches
  // unrelated exercise-list buttons behind the drawer.
  await expect(select).toHaveValue(value, { timeout: 10_000 });
}

/**
 * The live-workout set table for an exercise (`aria-label="Sets for …"`).
 * HeroUI renders it as a `grid`, not a `table`.
 */
export function setTable(page: Page, exerciseName: string): Locator {
  return page.getByRole("grid", { name: `Sets for ${exerciseName}` });
}

async function columnIndex(
  table: Locator,
  headerText: string,
): Promise<number> {
  const headers = table.getByRole("columnheader");
  const count = await headers.count();
  for (let i = 0; i < count; i++) {
    if ((await headers.nth(i).innerText()).trim() === headerText) return i;
  }
  throw new Error(`Column ${headerText} not found in set table`);
}

/** The body row for a set (the first `row` is the header row). */
function setRow(table: Locator, rowIndex: number): Locator {
  return table.getByRole("row").nth(rowIndex + 1);
}

/** The input inside a set row's cell at `col` (direct children of the row). */
function setCellInput(row: Locator, col: number): Locator {
  return row.locator(":scope > *").nth(col).locator("input");
}

/**
 * Set a KG/+KG/-KG/REPS input and blur. `DebouncedInput` only commits
 * on blur, so the mutation (and realtime propagation) happens after
 * the blur, not on typing.
 */
export async function fillSetValue(
  page: Page,
  exerciseName: string,
  rowIndex: number,
  header: "KG" | "+KG" | "-KG" | "REPS",
  value: string,
): Promise<void> {
  const table = setTable(page, exerciseName);
  await expect(table).toBeVisible({ timeout: 20_000 });
  const col = await columnIndex(table, header);
  const input = setCellInput(setRow(table, rowIndex), col);
  await expect(input).toBeEnabled({ timeout: 10_000 });
  if (value === "") {
    // `input.fill("")` does not clear this controlled HeroUI input
    // (the DOM value stays put); keyboard select-all + Backspace
    // does, and the clear survives the blur commit.
    await input.click();
    await input.press("ControlOrMeta+A");
    await input.press("Backspace");
  } else {
    await input.fill(value);
  }
  // Wait for React to commit the new value before blurring:
  // DebouncedInput's blur handler closes over `inputValue`, so
  // blurring before the re-render commits the stale previous value.
  await expect(input).toHaveValue(value, { timeout: 10_000 });
  await input.blur();
}

export async function setValue(
  page: Page,
  exerciseName: string,
  rowIndex: number,
  header: "KG" | "+KG" | "-KG" | "REPS",
): Promise<string> {
  const table = setTable(page, exerciseName);
  await expect(table).toBeVisible({ timeout: 20_000 });
  const col = await columnIndex(table, header);
  return setCellInput(setRow(table, rowIndex), col).inputValue();
}

export async function toggleSetDone(
  page: Page,
  exerciseName: string,
  rowIndex: number,
  done = true,
): Promise<void> {
  const table = setTable(page, exerciseName);
  const row = setRow(table, rowIndex);
  // HeroUI v3 Checkbox renders a visually-hidden 1x1px <input> (role
  // "checkbox") inside the wrapping <label>; the visible Control is a
  // sibling. Playwright never considers the input actionable, so click
  // the label instead — label activation toggles the input natively.
  const checkbox = row.getByRole("checkbox");
  await expect(checkbox).toBeAttached({ timeout: 10_000 });
  const checked = await checkbox.evaluate(
    (el) => (el as HTMLInputElement).checked,
  );
  if (checked !== done) {
    await checkbox.locator("xpath=ancestor::label[1]").click();
  }
}

/** Wait for the live-workout page and return its URL. */
export async function waitForLive(page: Page): Promise<string> {
  await expect(page).toHaveURL(/\/workout\/live\//, { timeout: 20_000 });
  return page.url();
}

/**
 * Start an empty workout from the hub and wait for the live page.
 * The click can be swallowed before hydration attaches the handler,
 * so retry until the URL changes.
 */
export async function startEmptyWorkout(page: Page): Promise<string> {
  // A first click can fire before the Clerk token is attached, so
  // `activeWorkouts:create` throws "Can't get current user" once
  // before the retry succeeds. That error is expected here (the
  // retry below is the handling), so swallow only those signatures.
  // The patterns are intentionally left installed for the rest of
  // the context: this helper is called repeatedly per test, and
  // `removeConsoleNoisePatterns` is sticky (tombstone), so removing
  // them after one success would un-suppress the same transient
  // error on later calls. No clean-console assertion runs in the
  // specs that use this helper.
  await installConsoleNoiseFilter(page, [
    "activeWorkouts:create",
    "Can't get current user",
  ]);
  await page.goto("/workout");
  const button = page.getByRole("button", { name: "Start Empty Workout" });
  await expect(button).toBeVisible({ timeout: 20_000 });
  for (let attempt = 0; attempt < 3; attempt++) {
    await button.click();
    try {
      await page.waitForURL(/\/workout\/live\//, { timeout: 10_000 });
      return page.url();
    } catch {
      // Click was swallowed; retry.
    }
  }
  return waitForLive(page);
}

/**
 * Add an exercise via the "Add exercise" drawer: filter by search
 * text, click the first matching row (duplicate names exist in the
 * builtin seed), and wait for the set table to appear.
 */
export async function addExercise(
  page: Page,
  searchText: string,
  exerciseName: string,
): Promise<void> {
  await page.getByRole("button", { name: "Add exercise" }).last().click();
  const search = page.getByPlaceholder("Type to search...").last();
  await expect(search).toBeVisible({ timeout: 10_000 });
  await search.fill(searchText);
  await page
    .getByRole("button", {
      name: new RegExp(searchText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    })
    .first()
    .click();
  await expect(setTable(page, exerciseName)).toBeVisible({ timeout: 20_000 });
}

/** Open the finish drawer (`.last()` — the navbar is duplicated). */
export async function openFinishDrawer(page: Page): Promise<void> {
  await page
    .getByRole("button", { name: "Finish", exact: true })
    .last()
    .click();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeVisible({
    timeout: 10_000,
  });
}

/**
 * Open the per-exercise ellipsis menu. In a live workout the name is a
 * `span` whose parent row holds the menu trigger; in the routine
 * editor it is a `heading` inside a `Reorder.Item` row.
 */
export async function openExerciseMenu(
  page: Page,
  exerciseName: string,
  where: "live" | "routine" = "live",
): Promise<void> {
  const trigger =
    where === "live"
      ? page
          .getByText(exerciseName, { exact: true })
          .locator("xpath=ancestor::div[1]//button")
          .last()
      : // Menu trigger is the last button in the card (after the
        // Move up/down buttons).
        page
          .getByRole("heading", { name: exerciseName, exact: true })
          .locator("xpath=ancestor::div[3]//button")
          .last();
  await expect(trigger).toBeVisible({ timeout: 20_000 });
  await trigger.click();
  await expect(page.getByRole("menu", { name: "Exercise Menu" })).toBeVisible({
    timeout: 10_000,
  });
}

/** Set the type of a set via its SET-column menu. */
export async function setType(
  page: Page,
  exerciseName: string,
  rowIndex: number,
  label: "Normal Set" | "Warm Up Set" | "Failure Set" | "Drop Set",
): Promise<void> {
  await openSetMenu(page, exerciseName, rowIndex);
  await page.getByRole("menuitem", { name: label }).click();
}

/** Pair `exerciseName` with `partnerName` into one superset group. */
export async function pairSuperset(
  page: Page,
  exerciseName: string,
  partnerName: string,
  where: "live" | "routine" = "live",
): Promise<void> {
  await openExerciseMenu(page, exerciseName, where);
  await page.getByRole("menuitem", { name: "Add to Superset" }).click();
  await expect(page.getByRole("menu", { name: "Superset Menu" })).toBeVisible({
    timeout: 10_000,
  });
  await page.getByRole("menuitem", { name: partnerName, exact: true }).click();
  // The drawer closes on select; the menu now offers ungrouping.
  await openExerciseMenu(page, exerciseName, where);
  await expect(
    page.getByRole("menuitem", { name: "Remove from Superset" }),
  ).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");
}

/** Ungroup `exerciseName` from its superset (menu returns to "Add to Superset"). */
export async function removeFromSuperset(
  page: Page,
  exerciseName: string,
  where: "live" | "routine" = "live",
): Promise<void> {
  await openExerciseMenu(page, exerciseName, where);
  await page.getByRole("menuitem", { name: "Remove from Superset" }).click();
  await openExerciseMenu(page, exerciseName, where);
  await expect(
    page.getByRole("menuitem", { name: "Add to Superset" }),
  ).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press("Escape");
}

/** Text of the PREVIOUS cell for a set row (e.g. "80kg x 5", or "-"). */
export async function previousCellText(
  page: Page,
  exerciseName: string,
  rowIndex: number,
): Promise<string> {
  const table = setTable(page, exerciseName);
  await expect(table).toBeVisible({ timeout: 20_000 });
  const col = await columnIndex(table, "PREVIOUS");
  return (
    await setRow(table, rowIndex).locator(":scope > *").nth(col).innerText()
  ).trim();
}

/** Click the PREVIOUS cell (owner only: copies reps/weight/type). */
export async function clickPrevious(
  page: Page,
  exerciseName: string,
  rowIndex: number,
): Promise<void> {
  const table = setTable(page, exerciseName);
  const col = await columnIndex(table, "PREVIOUS");
  await setRow(table, rowIndex).locator(":scope > *").nth(col).click();
}

/** Number of body rows (sets) in an exercise's set table. */
export async function setRowCount(
  page: Page,
  exerciseName: string,
): Promise<number> {
  const table = setTable(page, exerciseName);
  await expect(table).toBeVisible({ timeout: 20_000 });
  return (await table.getByRole("row").count()) - 1;
}

/**
 * Open the "Set Menu" drawer for a set by clicking its SET-column
 * indicator (the first cell of the row).
 */
export async function openSetMenu(
  page: Page,
  exerciseName: string,
  rowIndex: number,
): Promise<void> {
  const table = setTable(page, exerciseName);
  await expect(table).toBeVisible({ timeout: 20_000 });
  await setRow(table, rowIndex).locator(":scope > *").first().click();
  await expect(page.getByRole("menu", { name: "Set Menu" })).toBeVisible({
    timeout: 10_000,
  });
}

/**
 * Start an empty workout, add one exercise, mark its first set done
 * with the given values, and publish it via the finish form. Leaves
 * the page on `/profile` with the new post visible.
 */
export async function publishWorkout(
  page: Page,
  title: string,
  exerciseName = "Bench Press (Barbell)",
  kg = "80",
  reps = "5",
): Promise<string> {
  const workoutUrl = await startEmptyWorkout(page);
  await addExercise(page, exerciseName, exerciseName);
  await fillSetValue(page, exerciseName, 0, "KG", kg);
  await fillSetValue(page, exerciseName, 0, "REPS", reps);
  await toggleSetDone(page, exerciseName, 0);
  await openFinishDrawer(page);
  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole("heading", { name: title })).toBeVisible({
    timeout: 20_000,
  });
  return workoutUrl;
}

/**
 * Delete a published post from the owner's `/home` feed card,
 * confirming the dialog. Leaves the heading gone.
 */
export async function deletePostFromFeed(
  page: Page,
  title: string,
): Promise<void> {
  await page.goto("/home", { waitUntil: "domcontentloaded" });
  // The card may be on a later page (initial 5, newest first) — scroll
  // down in wheel steps until it renders.
  await expect
    .poll(
      async () => {
        await page.mouse.move(640, 400);
        await page.mouse.wheel(0, 3000);
        await page.waitForTimeout(300);
        return await page.getByRole("heading", { name: title }).count();
      },
      { timeout: 60_000, intervals: [1000] },
    )
    .toBeGreaterThan(0);
  const card = page
    .getByRole("heading", { name: title })
    .locator("xpath=ancestor::div[2]");
  await card.locator("button").first().click();
  await expect(page.getByRole("menu", { name: "Workout Menu" })).toBeVisible({
    timeout: 10_000,
  });
  await page.getByRole("menuitem", { name: "Remove workout" }).click();
  await expect(
    page.getByText("Are you sure you want to remove this workout?"),
  ).toBeVisible({ timeout: 10_000 });
  await page
    .getByRole("button", { name: "Remove workout", exact: true })
    .click();
  await expect(page.getByRole("heading", { name: title })).toHaveCount(0, {
    timeout: 20_000,
  });
}

/**
 * Discard the active workout from the bottom-navbar "Workout in
 * progress" banner. Works even when Finish is disabled (undone sets).
 */
export async function discardFromBanner(page: Page): Promise<void> {
  // The live page has no bottom navbar; the banner only shows on
  // pages that render it (Home / Workout hub / Profile).
  await page.goto("/home", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Workout in progress").last()).toBeVisible({
    timeout: 20_000,
  });
  await page
    .getByRole("button", { name: "Discard", exact: true })
    .last()
    .click();
  await expect(
    page.getByText("Are you sure you want to discard the workout in progress?"),
  ).toBeVisible({ timeout: 10_000 });
  await page
    .getByRole("button", { name: "Discard Workout", exact: true })
    .click();
  await expect(page.getByText("Workout in progress")).toHaveCount(0, {
    timeout: 20_000,
  });
}

/** Discard the active workout from the finish drawer, confirming the dialog. */
export async function discardWorkout(page: Page): Promise<void> {
  await openFinishDrawer(page);
  await page
    .getByRole("button", { name: "Discard Workout", exact: true })
    .click();
  await expect(
    page.getByText("Are you sure you want to discard this workout?"),
  ).toBeVisible({ timeout: 10_000 });
  await page
    .getByRole("button", { name: "Discard Workout", exact: true })
    .last()
    .click();
  await expect(page.getByText("Workout is finished!")).toBeVisible({
    timeout: 20_000,
  });
}

/**
 * Click a drawer trigger and wait for the exercise picker. The first
 * click after client-side navigation can land before hydration wires
 * `onPress`, and drawer opening can lag on a cold dev server, so retry
 * once — but only after a grace poll confirms the picker is still
 * closed, which shrinks (but cannot fully eliminate) the window in
 * which a second click would toggle an already-open drawer shut.
 */
export async function openExerciseDrawer(
  page: Page,
  trigger: Locator,
): Promise<void> {
  await expect(trigger).toBeVisible({ timeout: 10_000 });
  const search = page.getByPlaceholder("Type to search...").last();
  for (let attempt = 0; attempt < 2; attempt++) {
    await trigger.click();
    try {
      await expect(search).toBeVisible({ timeout: 5_000 });
      return;
    } catch {
      // Picker may have opened just after the wait expired; give it a
      // grace poll before deciding to click again.
      try {
        await expect(search).toBeVisible({ timeout: 1_500 });
        return;
      } catch {
        // Still closed; click again.
      }
    }
  }
  await expect(search).toBeVisible({ timeout: 10_000 });
}

/** Navigate from the workout hub to the routine editor. */
export async function openCreateRoutine(page: Page): Promise<void> {
  await page.goto("/workout");
  // The first click can land before hydration wires `onPress`; retry
  // once if the navigation has not happened.
  const newRoutine = page.getByRole("button", { name: "New Routine" });
  for (let attempt = 0; attempt < 2; attempt++) {
    await newRoutine.click();
    try {
      await expect(page).toHaveURL(/\/workout\/create-routine$/, {
        timeout: 5_000,
      });
      return;
    } catch {
      // A first click may have navigated just as the poll expired;
      // only click again if still on the hub.
      if (page.url().endsWith("/workout/create-routine")) return;
    }
  }
  await expect(page).toHaveURL(/\/workout\/create-routine$/, {
    timeout: 10_000,
  });
}

/** Open the exercises drawer from the routine editor (via the hub). */
export async function openExercisePicker(page: Page): Promise<void> {
  // Enter via the hub link: routine confirm navigates with
  // `router.back()`, which needs history to return to.
  await openCreateRoutine(page);
  await openExerciseDrawer(
    page,
    page.getByRole("button", { name: "Add exercise" }),
  );
}

/** Add another exercise from an editor that already lists one. */
export async function addExerciseFromEditor(page: Page): Promise<void> {
  await openExerciseDrawer(
    page,
    page.getByRole("button", { name: "Add exercise" }).last(),
  );
}
