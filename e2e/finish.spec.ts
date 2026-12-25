import { expect, test } from "@playwright/test";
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

const EXERCISE = "Bench Press (Barbell)";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.owner);
});

/**
 * Full publish lifecycle: owner finishes a workout (with a @mention
 * in the description), the post lands on the owner's profile and in
 * the feed; a follower sees it, opens the detail page, likes and
 * comments; finally the owner deletes the post from the feed.
 */
test("finish a workout, publish, like/comment as follower, delete", async ({
  browser,
  page,
}) => {
  test.setTimeout(300_000);
  const title = unique("E2E Finished");
  const commentText = unique("Nice work");

  // --- Owner finishes ---
  let workoutUrl = "";
  await test.step("owner finishes and publishes", async () => {
    workoutUrl = await startEmptyWorkout(page);
    await addExercise(page, "Bench Press (Barbell)", EXERCISE);
    await fillSetValue(page, EXERCISE, 0, "KG", "80");
    await fillSetValue(page, EXERCISE, 0, "REPS", "5");
    await toggleSetDone(page, EXERCISE, 0);
    await openFinishDrawer(page);

    await page.getByLabel("Title").fill(title);
    const description = page.getByLabel("Description");
    await description.pressSequentially(`@${TEST_USERS.spectator.username}`);
    // Mention popover lists matching users; pick the spectator.
    await expect(page.getByText("E2E Spectator").first()).toBeVisible({
      timeout: 10_000,
    });
    await page.getByText("E2E Spectator").first().click();
    await expect(description).toHaveValue(
      new RegExp(`@${TEST_USERS.spectator.username}`),
    );
    await page.getByRole("button", { name: "Save", exact: true }).click();

    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible({
      timeout: 20_000,
    });
  });

  // --- Spectator follows the owner and sees the post in the feed ---
  const spectatorCtx = await browser.newContext();
  const spectator = await spectatorCtx.newPage();
  await test.step("spectator follows, opens post, likes and comments", async () => {
    await signInAs(spectator, TEST_USERS.spectator);
    try {
      await spectator.goto(`/user/${TEST_USERS.owner.username}`, {
        waitUntil: "domcontentloaded",
      });
      await spectator
        .getByRole("button", { name: "Follow", exact: true })
        .click();
      await expect(
        spectator.getByRole("button", { name: "Following", exact: true }),
      ).toBeVisible({ timeout: 10_000 });

      await spectator.goto("/home", { waitUntil: "domcontentloaded" });
      await expect(spectator.getByRole("heading", { name: title })).toBeVisible(
        {
          timeout: 30_000,
        },
      );
      // Only the CardBody (exercise list) navigates; the title sits in
      // the header. Click the exercise row inside the card.
      // `.first()`: the feed can render the card twice.
      await spectator
        .getByText(
          new RegExp(
            `1 sets ${EXERCISE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
          ),
        )
        .first()
        .click();
      await expect(spectator).toHaveURL(/\/post\//, { timeout: 10_000 });
      await expect(
        spectator.getByRole("heading", { name: "Muscle Split" }),
      ).toBeVisible({ timeout: 20_000 });

      // Like via the ThumbsUp icon-only button.
      const likeButton = spectator
        .locator("button")
        .filter({ has: spectator.locator("svg.lucide-thumbs-up") })
        .first();
      await expect(likeButton).toBeVisible({ timeout: 20_000 });
      await likeButton.click();
      await expect(spectator.getByText(/1 likes?/)).toBeVisible({
        timeout: 20_000,
      });

      // Comment via the MessageCircle icon-only button.
      const commentButton = spectator
        .locator("button")
        .filter({ has: spectator.locator("svg.lucide-message-circle") })
        .first();
      await expect(commentButton).toBeVisible({ timeout: 20_000 });
      await commentButton.click();
      const commentBox = spectator.getByPlaceholder("Write a comment...");
      await expect(commentBox).toBeVisible({ timeout: 10_000 });
      await commentBox.fill(commentText);
      await spectator
        .getByRole("button", { name: "Post", exact: true })
        .click();
      // Rendered twice (drawer list + preview) — first match.
      await expect(spectator.getByText(commentText).first()).toBeVisible({
        timeout: 20_000,
      });
      await spectator.keyboard.press("Escape");
    } finally {
      await spectatorCtx.close();
    }
  });

  // --- Owner deletes the post from the feed ---
  await test.step("owner deletes the post from the feed", async () => {
    await page.goto("/home", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: title })).toBeVisible({
      timeout: 30_000,
    });
    // The heading's second ancestor div is the CardHeader holding the
    // icon-only Workout Menu button.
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
  });
  expect(workoutUrl).toMatch(/\/workout\/live\//);
});

/**
 * Finish-form defaults (smoke §10): title prefilled "Workout",
 * start-time picker and duration field present; publishing clears
 * the active workout, so the bottom-navbar banner is gone on Home.
 */
test("finish form defaults and banner gone after publish", async ({ page }) => {
  test.setTimeout(180_000);
  const title = unique("E2E Defaults");
  await startEmptyWorkout(page);
  await addExercise(page, "Bench Press (Barbell)", "Bench Press (Barbell)");
  await fillSetValue(page, "Bench Press (Barbell)", 0, "KG", "80");
  await fillSetValue(page, "Bench Press (Barbell)", 0, "REPS", "5");
  await toggleSetDone(page, "Bench Press (Barbell)", 0);

  await openFinishDrawer(page);
  await expect(page.getByLabel("Title")).toHaveValue("Workout", {
    timeout: 10_000,
  });
  await expect(page.getByText("When workout started")).toBeVisible();
  await expect(page.getByText("Workout duration")).toBeVisible();

  await page.getByLabel("Title").fill(title);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page).toHaveURL(/\/profile$/);

  await page.goto("/home", { waitUntil: "domcontentloaded" });
  await expect(page.getByText("Workout in progress")).toHaveCount(0, {
    timeout: 20_000,
  });
  await expect(page.getByRole("heading", { name: title })).toBeVisible({
    timeout: 20_000,
  });
});
