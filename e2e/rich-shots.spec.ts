import { expect, test, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  addExerciseFromEditor,
  discardFromBanner,
  fillSetValue,
  openExerciseDrawer,
  openExercisePicker,
  openFinishDrawer,
  pairSuperset,
  publishWorkout,
  selectNative,
  setRowCount,
  setType,
  startEmptyWorkout,
  toggleSetDone,
  unique,
} from "./helpers/ui";

/**
 * Richer before/after screenshot set for PR #241 feedback: seeded
 * data so the calendar (all three ranges), the measures chart,
 * the workout-hub routine card, the create-routine editor, search
 * results, a rich live workout, the create-exercise screen, and
 * the filled finish/comments drawers all show real content.
 * 390×844 only; theme via the browser `colorScheme` from
 * SHOTS_DARK. Local-only: run with `pnpm test:shots` (the `shots`
 * project; see docs/agent/playwright.md). Self-skips unless
 * SHOTS=1 and E2E_STAGING is unset; there is no staging mirror.
 */
const SHOTS_DIR = process.env.SHOTS_DIR ?? "test-results/rich-shots";
const BENCH = "Bench Press (Barbell)";
const DEADLIFT = "Deadlift (Barbell)";

async function shot(page: Page, name: string) {
  await page
    .waitForLoadState("networkidle", { timeout: 15_000 })
    .catch(() => {});
  await page.waitForTimeout(1_500);
  await page.screenshot({ path: join(SHOTS_DIR, name) });
}

async function visit(page: Page, url: string, name: string) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await shot(page, name);
}

async function setProfileBodyweight(page: Page, value: string) {
  await page.goto("/profile/edit");
  await page.getByLabel("Bodyweight (hidden)").fill(value);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeDisabled({ timeout: 20_000 });
}

/** Publish one workout back-dated via the finish form's DatePicker. */
async function publishWorkoutOn(
  page: Page,
  title: string,
  date: { day: number; month: number; year: number },
) {
  await startEmptyWorkout(page);
  await addExercise(page, BENCH, BENCH);
  await fillSetValue(page, BENCH, 0, "KG", "80");
  await fillSetValue(page, BENCH, 0, "REPS", "5");
  await toggleSetDone(page, BENCH, 0);
  await openFinishDrawer(page);
  await page.getByLabel("Title").fill(title);
  await page.getByRole("spinbutton", { name: "Day" }).fill(String(date.day));
  await page
    .getByRole("spinbutton", { name: "Month" })
    .fill(String(date.month));
  await page.getByRole("spinbutton", { name: "Year" }).fill(String(date.year));
  await page
    .getByRole("spinbutton", { name: "hour, When workout started" })
    .fill("12");
  await page
    .getByRole("spinbutton", { name: "minute, When workout started" })
    .fill("0");
  await page
    .getByRole("spinbutton", { name: "second, When workout started" })
    .fill("0");
  await page.keyboard.press("Tab");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByRole("heading", { name: title }).first()).toBeVisible({
    timeout: 20_000,
  });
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

/** Add one set row to the exercise at `index` in DOM order. */
async function addSet(page: Page, index: number) {
  const add = page
    .getByRole("button", { name: "Add Set", exact: true })
    .nth(index);
  await expect(add).toBeVisible({ timeout: 10_000 });
  await add.click();
}

/** Switch the calendar range Select to a single category. */
async function setCalendarCategory(page: Page, on: string) {
  await page.getByRole("button", { name: "Calendar range" }).last().click();
  // Single-select: picking the new category replaces the previous one.
  await page.getByRole("option", { name: on, exact: true }).click();
  await page.keyboard.press("Escape");
}

test("rich screenshot set", async ({ browser }) => {
  test.skip(
    process.env.SHOTS !== "1" || process.env.E2E_STAGING === "1",
    "Set SHOTS=1 (locally only) to run the rich screenshot set.",
  );
  test.setTimeout(900_000);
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

    // Profile-edit on a fresh account (Save button state).
    await visit(page, "/profile/edit", "profile-edit-390.png");

    // Three bodyweight points across months for the measures chart.
    await setProfileBodyweight(page, "80");
    await publishWorkoutOn(page, unique("Rich 80"), {
      day: 1,
      month: 1,
      year: 2024,
    });
    await setProfileBodyweight(page, "82");
    await publishWorkoutOn(page, unique("Rich 82"), {
      day: 1,
      month: 2,
      year: 2024,
    });
    await setProfileBodyweight(page, "85");
    await publishWorkoutOn(page, unique("Rich 85"), {
      day: 1,
      month: 3,
      year: 2024,
    });

    // One workout today: home feed card, current-month calendar mark,
    // and the post used for the comments-drawer capture.
    const postTitle = unique("Rich Shot");
    await publishWorkout(page, postTitle, BENCH, "80", "5");

    await visit(page, "/home", "home-390.png");

    // Calendar: month (default), then year only, then multi-year only.
    await visit(page, "/profile/calendar", "calendar-month-390.png");
    await setCalendarCategory(page, "Year");
    await shot(page, "calendar-year-390.png");
    await setCalendarCategory(page, "Multi-year");
    await shot(page, "calendar-multi-year-390.png");

    // Wait for the chart + history to render (Convex data, not
    // just networkidle), so the screenshot shows real points.
    await page.goto("/profile/measures", { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Bodyweight history")).toBeVisible({
      timeout: 20_000,
    });
    await expect
      .poll(async () => page.locator("svg circle").count(), {
        timeout: 20_000,
      })
      .toBeGreaterThanOrEqual(3);
    await shot(page, "measures-data-390.png");

    // Create-routine editor with two exercises in a superset, then
    // save it so the hub shows a routine card.
    await openExercisePicker(page);
    await pickExercise(page, BENCH);
    await addExerciseFromEditor(page);
    await pickExercise(page, DEADLIFT);
    await pairSuperset(page, BENCH, DEADLIFT, "routine");
    await page.getByPlaceholder("Routine title").fill(unique("Rich Routine"));
    await shot(page, "create-routine-390.png");
    await page
      .getByRole("button", { name: "Create", exact: true })
      .last()
      .click();
    await expect(page).toHaveURL(/\/workout$/, { timeout: 20_000 });
    await expect(
      page.getByRole("heading", { name: /Rich Routine/ }),
    ).toBeVisible({
      timeout: 20_000,
    });
    await shot(page, "workout-hub-390.png");

    // Search with results. Wait for the initial (empty-query)
    // subscription to resolve before filling, so the fill does not
    // race the handler, then give the filtered query time to return.
    // The query excludes the current user, so the `E` results are
    // the spectator, not the signed-in owner.
    const searchInput = page.getByPlaceholder("Type to search...").last();
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.goto("/home/search", { waitUntil: "domcontentloaded" });
      await expect(searchInput).toBeVisible({ timeout: 10_000 });
      await expect(page.getByText("No users found.")).toBeVisible({
        timeout: 20_000,
      });
      await searchInput.fill("E");
      try {
        await expect(
          page.getByRole("button", { name: /E2E Spectator/ }).first(),
        ).toBeVisible({ timeout: 30_000 });
        break;
      } catch {
        console.log(
          `search attempt ${attempt} body:`,
          await page
            .locator("body")
            .innerText()
            .catch(() => "<unreadable>"),
        );
        if (attempt === 2) throw new Error("search results never appeared");
      }
    }
    await expect(
      page.getByText(`@${TEST_USERS.spectator.username}`, { exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    await shot(page, "search-390.png");

    // Rich live workout: superset, 3 Bench sets (1 warm-up, 2 done),
    // 2 Deadlift sets (1 done), notes on both.
    await startEmptyWorkout(page);
    await addExercise(page, BENCH, BENCH);
    await addSet(page, 0);
    await addSet(page, 0);
    await expect.poll(() => setRowCount(page, BENCH)).toBe(3);
    await setType(page, BENCH, 0, "Warm Up Set");
    await fillSetValue(page, BENCH, 0, "KG", "60");
    await fillSetValue(page, BENCH, 0, "REPS", "8");
    await fillSetValue(page, BENCH, 1, "KG", "80");
    await fillSetValue(page, BENCH, 1, "REPS", "5");
    await fillSetValue(page, BENCH, 2, "KG", "85");
    await fillSetValue(page, BENCH, 2, "REPS", "5");
    await toggleSetDone(page, BENCH, 1);
    await toggleSetDone(page, BENCH, 2);
    const benchNote = page.getByLabel("Exercise note").first();
    await benchNote.fill("Paused reps, belt on");
    await benchNote.blur();
    await page.waitForTimeout(1_500);

    await addExercise(page, DEADLIFT, DEADLIFT);
    await addSet(page, 1);
    await expect.poll(() => setRowCount(page, DEADLIFT)).toBe(2);
    await fillSetValue(page, DEADLIFT, 0, "KG", "120");
    await fillSetValue(page, DEADLIFT, 0, "REPS", "5");
    await fillSetValue(page, DEADLIFT, 1, "KG", "130");
    await fillSetValue(page, DEADLIFT, 1, "REPS", "3");
    await toggleSetDone(page, DEADLIFT, 0);
    const deadliftNote = page.getByLabel("Exercise note").last();
    await deadliftNote.fill("Hook grip");
    await deadliftNote.blur();
    await page.waitForTimeout(1_500);

    await pairSuperset(page, BENCH, DEADLIFT);
    // Guard the seeding: the capture must show the 3 done sets, not
    // an empty/unmarked table if a toggle silently failed to persist.
    await expect
      .poll(() => page.getByRole("checkbox", { checked: true }).count(), {
        timeout: 10_000,
      })
      .toBeGreaterThanOrEqual(3);
    await shot(page, "live-390.png");

    // Add-exercise drawer, then the create-exercise form filled in.
    await openExerciseDrawer(
      page,
      page.getByRole("button", { name: "Add exercise" }).last(),
    );
    await shot(page, "live-add-exercise-390.png");
    await page
      .getByRole("button", { name: "Create", exact: true })
      .last()
      .click();
    await expect(page.getByText("Create Exercise")).toBeVisible({
      timeout: 10_000,
    });
    await page.getByLabel("Exercise Name").fill(unique("E2E Rich Curl"));
    await selectNative(page, "equipment", "dumbbell");
    await selectNative(page, "primaryMuscleGroup", "biceps");
    await selectNative(page, "exerciseType", "weight & reps");
    await shot(page, "create-exercise-390.png");

    // Discard the rich live workout so a fresh one can be started
    // for the finish-drawer capture.
    await discardFromBanner(page);

    // Finish drawer with a title and a description mentioning the
    // spectator, then the discard confirmation on top of it.
    await startEmptyWorkout(page);
    await addExercise(page, BENCH, BENCH);
    await fillSetValue(page, BENCH, 0, "KG", "80");
    await fillSetValue(page, BENCH, 0, "REPS", "5");
    await toggleSetDone(page, BENCH, 0);
    await openFinishDrawer(page);
    await page.getByLabel("Title").fill(unique("Rich Finish"));
    const description = page.getByLabel("Description");
    await description.pressSequentially(`@${TEST_USERS.spectator.username}`);
    await expect(
      page.getByText(`@${TEST_USERS.spectator.username}`, { exact: true }),
    ).toBeVisible({ timeout: 10_000 });
    await page
      .getByText(`@${TEST_USERS.spectator.username}`, { exact: true })
      .click();
    await expect(description).toHaveValue(
      new RegExp(`@${TEST_USERS.spectator.username}`),
    );
    // Dismiss the mention suggestion popover before capturing:
    // it only renders while the field is focused, and clicking a
    // suggestion re-focuses the field. Tab moves focus away;
    // Escape would close the whole drawer.
    await page.keyboard.press("Tab");
    await expect(
      page.getByRole("button", { name: /E2E Spectator/ }).first(),
    ).toBeHidden({ timeout: 10_000 });
    await shot(page, "finish-drawer-390.png");
    await page
      .getByRole("button", { name: "Discard Workout", exact: true })
      .first()
      .click();
    await expect(
      page.getByText("Are you sure you want to discard this workout?"),
    ).toBeVisible({ timeout: 10_000 });
    await shot(page, "discard-modal-390.png");

    // Comments drawer with a posted comment.
    await page.goto("/home", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: postTitle })).toBeVisible({
      timeout: 20_000,
    });
    await page
      .getByText(
        new RegExp(`1 sets ${BENCH.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`),
      )
      .first()
      .click();
    await expect(page).toHaveURL(/\/post\//, { timeout: 20_000 });
    await page
      .locator("button")
      .filter({ has: page.locator("svg.lucide-message-circle") })
      .first()
      .click();
    const commentBox = page.getByPlaceholder("Write a comment…");
    await expect(commentBox).toBeVisible({ timeout: 10_000 });
    const commentText = unique("Great session");
    await commentBox.fill(commentText);
    await page.getByRole("button", { name: "Post", exact: true }).click();
    await expect(page.getByText(commentText).first()).toBeVisible({
      timeout: 20_000,
    });
    await shot(page, "comments-drawer-390.png");
  } finally {
    await ctx.close();
  }
});
