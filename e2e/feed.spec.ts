import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import { deletePostFromFeed, publishWorkout, unique } from "./helpers/ui";

/**
 * Switch the Home feed selector to the given tab via its listbox.
 * The popover intermittently fails to open on the first click, so
 * retry; scope to the visible (`.last()`) trigger — the navbar is
 * mounted twice, placeholder + fixed.
 */
async function selectFeedTab(
  page: import("@playwright/test").Page,
  tab: "Home" | "Discover",
) {
  const trigger = page.getByRole("button", { name: /Feed selection/ }).last();
  await expect(trigger).toBeVisible({ timeout: 20_000 });
  for (let attempt = 0; attempt < 3; attempt++) {
    await trigger.click();
    const option = page.getByRole("option", { name: tab, exact: true });
    if (await option.isVisible().catch(() => false)) {
      await option.click();
      break;
    }
    await page.waitForTimeout(500);
  }
  // The trigger's accessible name merges the value with the aria-label.
  await expect(
    page.getByRole("button", { name: new RegExp(`${tab}.*Feed selection`) }),
  ).toBeVisible({ timeout: 10_000 });
}

/** Ensure the spectator is not following the owner. */
async function unfollowOwnerIfNeeded(page: import("@playwright/test").Page) {
  await page.goto(`/user/${TEST_USERS.owner.username}`, {
    waitUntil: "domcontentloaded",
  });
  // Wait for either follow-state button before deciding (page load race).
  await expect(async () => {
    const follow = page.getByRole("button", { name: "Follow", exact: true });
    const following = page.getByRole("button", {
      name: "Following",
      exact: true,
    });
    expect(
      (await follow.isVisible().catch(() => false)) ||
        (await following.isVisible().catch(() => false)),
    ).toBe(true);
  }).toPass({ timeout: 20_000 });
  const following = page.getByRole("button", {
    name: "Following",
    exact: true,
  });
  if (await following.isVisible().catch(() => false)) {
    await following.click();
    await expect(
      page.getByRole("button", { name: "Follow", exact: true }),
    ).toBeVisible({ timeout: 20_000 });
  }
}

/**
 * Feed visibility + infinite scroll (smoke §3): a non-follower sees
 * the owner's posts only in the Discover tab, a follower sees them in
 * the Home tab, and scrolling loads page two (initialNumItems = 5).
 */
test("feed tabs, follow visibility and infinite scroll", async ({
  browser,
}) => {
  test.setTimeout(300_000);
  const titles = Array.from({ length: 6 }, (_, i) => unique(`E2E Feed ${i}`));

  const ownerCtx = await browser.newContext();
  const owner = await ownerCtx.newPage();
  const spectatorCtx = await browser.newContext();
  const spectator = await spectatorCtx.newPage();
  await signInAs(owner, TEST_USERS.owner);
  await signInAs(spectator, TEST_USERS.spectator);

  try {
    await test.step("owner publishes six workouts", async () => {
      for (const title of titles) {
        await publishWorkout(owner, title);
      }
    });

    await test.step("non-follower: hidden in Home tab, visible in Discover", async () => {
      await unfollowOwnerIfNeeded(spectator);
      await spectator.goto("/home", { waitUntil: "domcontentloaded" });
      await expect(
        spectator.getByRole("heading", { name: titles[0] }),
      ).toHaveCount(0, { timeout: 20_000 });

      await selectFeedTab(spectator, "Discover");
      // Newest first: page one (initial 5) holds titles[1]..titles[5].
      await expect(
        spectator.getByRole("heading", { name: titles[5] }),
      ).toBeVisible({ timeout: 30_000 });

      // Infinite scroll: the oldest post (titles[0]) is on page two.
      // Wheel down repeatedly (real scroll events for the InView
      // sentinel) and poll until it appears. Also scroll to the very
      // bottom programmatically so the sentinel is reached even if a
      // wheel event is swallowed (hover target, scroll chaining).
      await expect
        .poll(
          async () => {
            await spectator.mouse.move(640, 400);
            await spectator.mouse.wheel(0, 3000);
            await spectator.evaluate(() =>
              window.scrollTo(0, document.body.scrollHeight),
            );
            await spectator.waitForTimeout(400);
            return await spectator
              .getByRole("heading", { name: titles[0] })
              .count();
          },
          { timeout: 60_000, intervals: [1000] },
        )
        .toBe(1);
      // No duplicates after paging.
      await expect(
        spectator.getByRole("heading", { name: titles[5] }),
      ).toHaveCount(1);
    });

    await test.step("follower sees the posts in the Home tab", async () => {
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
      await expect(
        spectator.getByRole("heading", { name: titles[5] }),
      ).toBeVisible({ timeout: 30_000 });
    });

    await test.step("unfollow hides them from the Home tab again", async () => {
      await spectator.goto(`/user/${TEST_USERS.owner.username}`, {
        waitUntil: "domcontentloaded",
      });
      await spectator
        .getByRole("button", { name: "Following", exact: true })
        .click();
      await expect(
        spectator.getByRole("button", { name: "Follow", exact: true }),
      ).toBeVisible({ timeout: 10_000 });

      await spectator.goto("/home", { waitUntil: "domcontentloaded" });
      await expect(
        spectator.getByRole("heading", { name: titles[5] }),
      ).toHaveCount(0, { timeout: 20_000 });
      // The page settles (no stuck spinner): bottom tabs are present.
      await expect(
        spectator.getByRole("button", { name: "Profile", exact: true }),
      ).toBeVisible();
    });

    await test.step("own workouts appear in the owner's Home tab", async () => {
      await owner.goto("/home", { waitUntil: "domcontentloaded" });
      await expect(owner.getByRole("heading", { name: titles[5] })).toBeVisible(
        { timeout: 30_000 },
      );
    });
  } finally {
    await spectatorCtx.close();
  }

  await test.step("owner deletes all six posts", async () => {
    for (const title of titles) {
      await deletePostFromFeed(owner, title);
    }
  });
  await ownerCtx.close();
});
