import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import {
  addExercise,
  deletePostFromFeed,
  fillSetValue,
  openFinishDrawer,
  publishWorkout,
  startEmptyWorkout,
  toggleSetDone,
  unique,
} from "./helpers/ui";

const EXERCISE = "Bench Press (Barbell)";

/**
 * Publish → social lifecycle, consolidated into one flow with one
 * owner sign-in: a post-detail round-trip (deep link, stats, like
 * persistence, comment drawer, share, cancel delete) followed by a
 * finish-with-@mention round-trip (follower feed, like/comment via
 * icon buttons, delete). Each round-trip publishes its own post so
 * every original assertion keeps its exact preconditions; the
 * spectator context is re-created (and re-signed-in) between them.
 */
test("publish a workout, then post-detail and finish/social flows", async ({
  browser,
  page,
}) => {
  test.setTimeout(600_000);
  await signInAs(page, TEST_USERS.owner);

  // --- Post detail (smoke §4) ---
  const postTitle = unique("E2E Post Detail");
  const postComment = unique("Solid effort");
  let postUrl = "";
  await test.step("owner publishes a workout", async () => {
    await publishWorkout(page, postTitle, EXERCISE, "80", "5");
    // Open the detail via the card body (exercise list) and capture the
    // URL for a direct deep-link visit.
    await page
      .getByText(new RegExp(`1 sets Bench Press \\(Barbell\\)`))
      .first()
      .click();
    await expect(page).toHaveURL(/\/post\//, { timeout: 20_000 });
    postUrl = page.url();
  });

  let spectatorCtx: BrowserContext | undefined;
  try {
    const spectator = await openSpectator(browser);
    spectatorCtx = spectator.ctx;
    await test.step("deep link loads the post with matching stats", async () => {
      await spectator.page.goto(postUrl, { waitUntil: "domcontentloaded" });
      await expect(
        spectator.page.getByRole("heading", { name: postTitle }),
      ).toBeVisible({ timeout: 30_000 });
      // 1 set × 80 kg × 5 reps = 400 kg.
      await expect(
        spectator.page.getByText("400 kg", { exact: true }),
      ).toBeVisible({ timeout: 10_000 });
      await expect(
        spectator.page.getByText("1 sets", { exact: true }),
      ).toBeVisible({ timeout: 10_000 });
      await expect(
        spectator.page.getByRole("heading", { name: "Muscle Split" }),
      ).toBeVisible({ timeout: 10_000 });
      // Muscle split renders percentages; stats show the duration.
      await expect(spectator.page.getByText(/\d+%/).first()).toBeVisible({
        timeout: 10_000,
      });
      await expect(
        spectator.page.getByText("Time", { exact: true }),
      ).toBeVisible({ timeout: 10_000 });
    });

    await test.step("like persists after reload and unlikes on second tap", async () => {
      const likeButton = spectator.page.locator(
        "button:has(svg.lucide-thumbs-up)",
      );
      await likeButton.first().click();
      await expect(
        spectator.page.getByText("1 likes", { exact: true }),
      ).toBeVisible({ timeout: 10_000 });
      await spectator.page.reload({ waitUntil: "domcontentloaded" });
      await expect(
        spectator.page.getByText("1 likes", { exact: true }),
      ).toBeVisible({ timeout: 20_000 });
      await likeButton.first().click();
      await expect(
        spectator.page.getByText("0 likes", { exact: true }),
      ).toBeVisible({ timeout: 10_000 });
    });

    await test.step("comment drawer posts a comment", async () => {
      await spectator.page.getByRole("link", { name: "0 comments" }).click();
      const textarea = spectator.page.getByPlaceholder("Write a comment...");
      await expect(textarea).toBeVisible({ timeout: 10_000 });
      await textarea.fill(postComment);
      await spectator.page
        .getByRole("button", { name: "Post", exact: true })
        .click();
      // Rendered twice (drawer list + preview) — first match.
      await expect(spectator.page.getByText(postComment).first()).toBeVisible({
        timeout: 20_000,
      });
      // The comment carries its author's name (smoke §4).
      await expect(
        spectator.page.getByText("E2E Spectator").first(),
      ).toBeVisible({ timeout: 20_000 });
      await spectator.page.keyboard.press("Escape");
    });

    await test.step("share is disabled on desktop (no Web Share)", async () => {
      await expect(
        spectator.page.locator("button:has(svg.lucide-share)").first(),
      ).toBeDisabled({ timeout: 10_000 });
    });
  } finally {
    await spectatorCtx?.close();
  }

  await test.step("owner cancelling delete keeps the post", async () => {
    await page.goto("/home", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: postTitle })).toBeVisible({
      timeout: 30_000,
    });
    const card = page
      .getByRole("heading", { name: postTitle })
      .locator("xpath=ancestor::div[2]");
    await card.locator("button").first().click();
    await page.getByRole("menuitem", { name: "Remove workout" }).click();
    await expect(
      page.getByText("Are you sure you want to remove this workout?"),
    ).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(page.getByRole("heading", { name: postTitle })).toBeVisible({
      timeout: 10_000,
    });
  });
  await deletePostFromFeed(page, postTitle);

  // --- Finish with @mention, follower like/comment, delete ---
  const title = unique("E2E Finished");
  const commentText = unique("Nice work");
  let workoutUrl = "";
  await test.step("owner finishes and publishes (with @mention)", async () => {
    workoutUrl = await startEmptyWorkout(page);
    await addExercise(page, "Bench Press (Barbell)", EXERCISE);
    await fillSetValue(page, EXERCISE, 0, "KG", "80");
    await fillSetValue(page, EXERCISE, 0, "REPS", "5");
    await toggleSetDone(page, EXERCISE, 0);
    await openFinishDrawer(page);

    // Finish-form defaults (§10): title prefilled, start/duration present.
    await expect(page.getByLabel("Title")).toHaveValue("Workout", {
      timeout: 10_000,
    });
    await expect(page.getByText("When workout started")).toBeVisible();
    await expect(page.getByText("Workout duration")).toBeVisible();

    await page.getByLabel("Title").fill(title);
    const description = page.getByLabel("Description");
    await description.pressSequentially(`@${TEST_USERS.spectator.username}`);
    // Mention popover lists matching users; pick this machine's spectator
    // by exact @username — display names are shared across machines, so
    // matching on "E2E Spectator" can pick another machine's spectator.
    await expect(
      page.getByText(`@${TEST_USERS.spectator.username}`, { exact: true }),
    ).toBeVisible({ timeout: 10_000 });
    await page
      .getByText(`@${TEST_USERS.spectator.username}`, { exact: true })
      .click();
    await expect(description).toHaveValue(
      new RegExp(`@${TEST_USERS.spectator.username}`),
    );
    await page.getByRole("button", { name: "Save", exact: true }).click();

    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByRole("heading", { name: title })).toBeVisible({
      timeout: 20_000,
    });
  });

  spectatorCtx = undefined;
  try {
    const spectator = await openSpectator(browser);
    spectatorCtx = spectator.ctx;
    await test.step("spectator follows, opens post, likes and comments", async () => {
      await spectator.page.goto(`/user/${TEST_USERS.owner.username}`, {
        waitUntil: "domcontentloaded",
      });
      await spectator.page
        .getByRole("button", { name: "Follow", exact: true })
        .click();
      await expect(
        spectator.page.getByRole("button", {
          name: "Following",
          exact: true,
        }),
      ).toBeVisible({ timeout: 10_000 });

      await spectator.page.goto("/home", { waitUntil: "domcontentloaded" });
      await expect(
        spectator.page.getByRole("heading", { name: title }),
      ).toBeVisible({ timeout: 30_000 });
      // Only the CardBody (exercise list) navigates; the title sits in
      // the header. Click the exercise row inside the card.
      // `.first()`: the feed can render the card twice.
      await spectator.page
        .getByText(
          new RegExp(
            `1 sets ${EXERCISE.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
          ),
        )
        .first()
        .click();
      await expect(spectator.page).toHaveURL(/\/post\//, {
        timeout: 10_000,
      });
      await expect(
        spectator.page.getByRole("heading", { name: "Muscle Split" }),
      ).toBeVisible({ timeout: 20_000 });

      // Like via the ThumbsUp icon-only button.
      const likeButton = spectator.page
        .locator("button")
        .filter({ has: spectator.page.locator("svg.lucide-thumbs-up") })
        .first();
      await expect(likeButton).toBeVisible({ timeout: 20_000 });
      await likeButton.click();
      await expect(spectator.page.getByText(/1 likes?/)).toBeVisible({
        timeout: 20_000,
      });

      // Comment via the MessageCircle icon-only button.
      const commentButton = spectator.page
        .locator("button")
        .filter({ has: spectator.page.locator("svg.lucide-message-circle") })
        .first();
      await expect(commentButton).toBeVisible({ timeout: 20_000 });
      await commentButton.click();
      const commentBox = spectator.page.getByPlaceholder("Write a comment...");
      await expect(commentBox).toBeVisible({ timeout: 10_000 });
      await commentBox.fill(commentText);
      await spectator.page
        .getByRole("button", { name: "Post", exact: true })
        .click();
      // Rendered twice (drawer list + preview) — first match.
      await expect(spectator.page.getByText(commentText).first()).toBeVisible({
        timeout: 20_000,
      });
      await spectator.page.keyboard.press("Escape");
    });
  } finally {
    await spectatorCtx?.close();
  }

  await test.step("owner deletes the post from the feed", async () => {
    await page.goto("/home", { waitUntil: "domcontentloaded" });
    // Publishing cleared the active workout: no banner (§10).
    await expect(page.getByText("Workout in progress")).toHaveCount(0, {
      timeout: 20_000,
    });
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

  async function openSpectator(
    browser: import("@playwright/test").Browser,
  ): Promise<{ ctx: BrowserContext; page: Page }> {
    const ctx = await browser.newContext();
    const spectatorPage = await ctx.newPage();
    await signInAs(spectatorPage, TEST_USERS.spectator);
    return { ctx, page: spectatorPage };
  }
});
