import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import { deletePostFromFeed, publishWorkout, unique } from "./helpers/ui";

/**
 * Post detail (smoke §4): deep-link loads for another member, like
 * persists across reload and unlikes on second tap, comment drawer
 * posts a comment, stats match the live entry, share is disabled on
 * desktop (no navigator.share), and cancelling delete keeps the post.
 */
test("post detail: like persistence, comments, stats, share, cancel delete", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const title = unique("E2E Post Detail");
  const commentText = unique("Solid effort");

  const ownerCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  await signInAs(owner, TEST_USERS.owner);

  await publishWorkout(owner, title, "Bench Press (Barbell)", "80", "5");

  // Open the detail via the card body (exercise list) and capture the
  // URL for a direct deep-link visit.
  await owner
    .getByText(new RegExp(`1 sets Bench Press \\(Barbell\\)`))
    .first()
    .click();
  await expect(owner).toHaveURL(/\/post\//, { timeout: 20_000 });
  const postUrl = owner.url();

  const spectatorCtx = await browser.newContext();
  const spectator = await spectatorCtx.newPage();
  await signInAs(spectator, TEST_USERS.spectator);

  try {
    await test.step("deep link loads the post with matching stats", async () => {
      await spectator.goto(postUrl, { waitUntil: "domcontentloaded" });
      await expect(spectator.getByRole("heading", { name: title })).toBeVisible(
        { timeout: 30_000 },
      );
      // 1 set × 80 kg × 5 reps = 400 kg.
      await expect(spectator.getByText("400 kg", { exact: true })).toBeVisible({
        timeout: 10_000,
      });
      await expect(spectator.getByText("1 sets", { exact: true })).toBeVisible({
        timeout: 10_000,
      });
      await expect(
        spectator.getByRole("heading", { name: "Muscle Split" }),
      ).toBeVisible({ timeout: 10_000 });
      // Muscle split renders percentages; stats show the duration.
      await expect(spectator.getByText(/\d+%/).first()).toBeVisible({
        timeout: 10_000,
      });
      await expect(spectator.getByText("Time", { exact: true })).toBeVisible({
        timeout: 10_000,
      });
    });

    await test.step("like persists after reload and unlikes on second tap", async () => {
      const likeButton = spectator.locator("button:has(svg.lucide-thumbs-up)");
      await likeButton.first().click();
      await expect(spectator.getByText("1 likes", { exact: true })).toBeVisible(
        { timeout: 10_000 },
      );
      await spectator.reload({ waitUntil: "domcontentloaded" });
      await expect(spectator.getByText("1 likes", { exact: true })).toBeVisible(
        { timeout: 20_000 },
      );
      await likeButton.first().click();
      await expect(spectator.getByText("0 likes", { exact: true })).toBeVisible(
        { timeout: 10_000 },
      );
    });

    await test.step("comment drawer posts a comment", async () => {
      await spectator.getByRole("link", { name: "0 comments" }).click();
      const textarea = spectator.getByPlaceholder("Write a comment...");
      await expect(textarea).toBeVisible({ timeout: 10_000 });
      await textarea.fill(commentText);
      await spectator
        .getByRole("button", { name: "Post", exact: true })
        .click();
      // Rendered twice (drawer list + preview) — first match.
      await expect(spectator.getByText(commentText).first()).toBeVisible({
        timeout: 20_000,
      });
      // The comment carries its author's name (smoke §4).
      await expect(spectator.getByText("E2E Spectator").first()).toBeVisible({
        timeout: 20_000,
      });
      await spectator.keyboard.press("Escape");
    });

    await test.step("share is disabled on desktop (no Web Share)", async () => {
      await expect(
        spectator.locator("button:has(svg.lucide-share)").first(),
      ).toBeDisabled({ timeout: 10_000 });
    });
  } finally {
    await spectatorCtx.close();
  }

  await test.step("owner cancelling delete keeps the post", async () => {
    await owner.goto("/home", { waitUntil: "domcontentloaded" });
    await expect(owner.getByRole("heading", { name: title })).toBeVisible({
      timeout: 30_000,
    });
    const card = owner
      .getByRole("heading", { name: title })
      .locator("xpath=ancestor::div[2]");
    await card.locator("button").first().click();
    await owner.getByRole("menuitem", { name: "Remove workout" }).click();
    await expect(
      owner.getByText("Are you sure you want to remove this workout?"),
    ).toBeVisible({ timeout: 10_000 });
    await owner.getByRole("button", { name: "Cancel", exact: true }).click();
    await expect(owner.getByRole("heading", { name: title })).toBeVisible({
      timeout: 10_000,
    });
  });

  await deletePostFromFeed(owner, title);
  await ownerCtx.close();
});
