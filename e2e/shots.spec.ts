import { expect, test } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  fillSetValue,
  openExerciseDrawer,
  publishWorkout,
  startEmptyWorkout,
} from "./helpers/ui";

/**
 * Before/after screenshot set for the dev→main promotion PR.
 * Self-seeding: publishes one workout via the UI, then captures every
 * member-area page at the mobile viewport only (390×844). Output dir from SHOTS_DIR
 * (default test-results/shots). Local-only: run with
 * `pnpm test:shots` (the `shots` project; see
 * docs/agent/playwright.md). Self-skips unless SHOTS=1 and
 * E2E_STAGING is unset; there is no staging mirror. It leaves a
 * published post and an active live workout behind; the global
 * teardown wipes test-user data afterwards.
 */
const SHOTS_DIR = process.env.SHOTS_DIR ?? "test-results/shots";
const EXERCISE = "Bench Press (Barbell)";

async function shot(page: import("@playwright/test").Page, name: string) {
  await page
    .waitForLoadState("networkidle", { timeout: 15_000 })
    .catch(() => {});
  await page.waitForTimeout(1_500);
  await page.screenshot({ path: join(SHOTS_DIR, name) });
}

async function visit(
  page: import("@playwright/test").Page,
  url: string,
  name: string,
) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await shot(page, name);
}

test("screenshot set", async ({ browser }) => {
  test.skip(
    process.env.SHOTS !== "1" || process.env.E2E_STAGING === "1",
    "Set SHOTS=1 (locally only) to run the screenshot set.",
  );
  test.setTimeout(600_000);
  mkdirSync(SHOTS_DIR, { recursive: true });
  // Mobile only: desktop captures are not used for PR evidence.
  const viewports: Array<[string, { width: number; height: number }]> = [
    ["390", { width: 390, height: 844 }],
  ];

  for (const [vp, viewport] of viewports) {
    await test.step(`welcome page (${vp})`, async () => {
      const ctx = await browser.newContext({
        viewport,
        locale: "en-US",
        colorScheme: process.env.SHOTS_DARK === "1" ? "dark" : "light",
      });
      const page = await ctx.newPage();
      await visit(page, "/", `welcome-${vp}.png`);
      await ctx.close();
    });

    await test.step(`owner pages (${vp})`, async () => {
      const ctx = await browser.newContext({
        viewport,
        locale: "en-US",
        colorScheme: process.env.SHOTS_DARK === "1" ? "dark" : "light",
      });
      const page = await ctx.newPage();
      await signInAs(page, TEST_USERS.owner);
      const title = `Shot ${vp}`;
      await publishWorkout(page, title, EXERCISE, "80", "5");

      await visit(page, "/home", `home-${vp}.png`);

      // Post detail: open via the feed card, like publish-social does.
      await page.goto("/home", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: title })).toBeVisible({
        timeout: 20_000,
      });
      await page
        .getByText(
          new RegExp(
            `1 sets ${EXERCISE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
          ),
        )
        .first()
        .click();
      await expect(page).toHaveURL(/\/post\//, { timeout: 20_000 });
      await shot(page, `post-${vp}.png`);

      await visit(page, "/profile", `profile-${vp}.png`);
      await visit(page, "/profile/statistics", `statistics-${vp}.png`);
      await visit(page, "/profile/calendar", `calendar-${vp}.png`);
      await visit(page, "/profile/measures", `measures-${vp}.png`);
      await visit(page, "/profile/edit", `profile-edit-${vp}.png`);
      await visit(page, "/profile/settings", `settings-${vp}.png`);
      await visit(page, "/workout", `workout-hub-${vp}.png`);
      await visit(page, "/workout/create-routine", `create-routine-${vp}.png`);
      await visit(page, "/home/search", `search-${vp}.png`);

      // Live workout with a set table, then the Add-exercise drawer open.
      await startEmptyWorkout(page);
      await addExercise(page, EXERCISE, EXERCISE);
      await fillSetValue(page, EXERCISE, 0, "KG", "80");
      await fillSetValue(page, EXERCISE, 0, "REPS", "5");
      await shot(page, `live-${vp}.png`);
      await openExerciseDrawer(
        page,
        page.getByRole("button", { name: "Add exercise" }).last(),
      );
      await shot(page, `live-add-exercise-${vp}.png`);
      await ctx.close();
    });

    await test.step(`spectator viewing owner profile (${vp})`, async () => {
      const ctx = await browser.newContext({
        viewport,
        locale: "en-US",
        colorScheme: process.env.SHOTS_DARK === "1" ? "dark" : "light",
      });
      const page = await ctx.newPage();
      await signInAs(page, TEST_USERS.spectator);
      await visit(
        page,
        `/user/${TEST_USERS.owner.username}`,
        `user-profile-${vp}.png`,
      );
      await ctx.close();
    });
  }
});
