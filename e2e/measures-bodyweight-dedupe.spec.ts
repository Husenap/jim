import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  fillSetValue,
  openFinishDrawer,
  startEmptyWorkout,
  toggleSetDone,
  unique,
} from "./helpers/ui";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.owner);
});

async function setProfileBodyweight(page: Page, value: string) {
  await page.goto("/profile/edit");
  await page.getByLabel("Bodyweight (hidden)").fill(value);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeDisabled({ timeout: 20_000 });
}

/**
 * Publish one workout back-dated via the finish form's
 * "When workout started" DatePicker segments.
 */
async function publishWorkoutOn(
  page: Page,
  title: string,
  date: { day: number; month: number; year: number },
) {
  await startEmptyWorkout(page);
  const exerciseName = "Bench Press (Barbell)";
  await addExercise(page, exerciseName, exerciseName);
  await fillSetValue(page, exerciseName, 0, "KG", "80");
  await fillSetValue(page, exerciseName, 0, "REPS", "5");
  await toggleSetDone(page, exerciseName, 0);
  await openFinishDrawer(page);
  await page.getByLabel("Title").fill(title);
  await page.getByRole("spinbutton", { name: "Day" }).fill(String(date.day));
  await page
    .getByRole("spinbutton", { name: "Month" })
    .fill(String(date.month));
  await page.getByRole("spinbutton", { name: "Year" }).fill(String(date.year));
  // Pin the time to noon: the DatePicker keeps the workout's real
  // start time, and a mid-day time keeps the stored instant safely
  // on the intended calendar day in any zone (docs/agent/dates-charts.md).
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

/**
 * Verification for the bodyweight dedupe: raw entries
 * 80, 80, 80, 85, 85 (oldest first) must plot as 4 chart points
 * (first and last untouched, interior runs collapsed to their
 * leftmost point), and the history list is filtered the same way
 * (Jan 1, Feb 1, Apr 1, May 1 — only Mar 1 dropped).
 */
test("bodyweight chart collapses consecutive duplicate points", async ({
  page,
}) => {
  test.setTimeout(600_000);

  await setProfileBodyweight(page, "80");
  for (const [i, month] of [1, 2, 3].entries()) {
    await publishWorkoutOn(page, unique(`E2E Dedupe 80-${i}`), {
      day: 1,
      month,
      year: 2024,
    });
  }

  await setProfileBodyweight(page, "85");
  for (const [i, month] of [4, 5].entries()) {
    await publishWorkoutOn(page, unique(`E2E Dedupe 85-${i}`), {
      day: 1,
      month,
      year: 2024,
    });
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/profile/measures");
  await expect(page.getByText("Bodyweight history")).toBeVisible({
    timeout: 20_000,
  });

  // Nivo renders one <circle> per plotted point; poll until the
  // deduped count settles rather than asserting after a fixed wait.
  // Scope to the chart SVG (role="img"): a bare "svg circle" also
  // matches the head circle of the navbar's PersonStanding icon,
  // rendered twice by PageContainer's duplicate navbars.
  await expect
    .poll(async () => page.locator('svg[role="img"] circle').count(), {
      timeout: 20_000,
    })
    .toBe(4);

  // Written to gitignored test-results/ so test runs don't
  // dirty the tree; upload it as a PR attachment when needed.
  await page.screenshot({
    path: "test-results/bodyweight-chart-dedupe.png",
    fullPage: true,
  });

  // History list, newest first, with date <-> weight pairing:
  // only Mar 1 (interior duplicate) is dropped.
  const history = page.locator('h1:text-is("Bodyweight history") + div');
  await expect(history.locator("div.flex-1.text-left")).toHaveText([
    "May 1, 2024",
    "Apr 1, 2024",
    "Feb 1, 2024",
    "Jan 1, 2024",
  ]);
  await expect(history.locator("div.text-right")).toHaveText([
    "85",
    "85",
    "80",
    "80",
  ]);
  await expect(page.getByText("Mar 1, 2024", { exact: true })).toHaveCount(0);
});
