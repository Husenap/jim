import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.spectator);
});

/** Wait until the follow-state button renders (either label). */
async function waitForFollowButton(page: import("@playwright/test").Page) {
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
}

/** Follow the owner (signInAs resets the spectator's data, so each test follows afresh). */
async function ensureFollowingOwner(page: import("@playwright/test").Page) {
  await page.goto(`/user/${TEST_USERS.owner.username}`, {
    waitUntil: "domcontentloaded",
  });
  await waitForFollowButton(page);
  const follow = page.getByRole("button", { name: "Follow", exact: true });
  if (await follow.isVisible().catch(() => false)) {
    await follow.click();
    await expect(
      page.getByRole("button", { name: "Following", exact: true }),
    ).toBeVisible({ timeout: 20_000 });
  }
}

/** Unfollow the owner if currently following. */
async function ensureUnfollowingOwner(page: import("@playwright/test").Page) {
  await page.goto(`/user/${TEST_USERS.owner.username}`, {
    waitUntil: "domcontentloaded",
  });
  await waitForFollowButton(page);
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

test("followers and followees drawers list the right people", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await ensureFollowingOwner(page);

  // Counts (smoke §5): owner gains one follower, follows nobody yet.
  const ownerFollowers = page
    .getByText("Followers", { exact: true })
    .first()
    .locator("xpath=ancestor::div[1]");
  await expect(ownerFollowers).toContainText("1", { timeout: 20_000 });
  const ownerFollowing = page
    .getByText("Following", { exact: true })
    .first()
    .locator("xpath=ancestor::div[1]");
  await expect(ownerFollowing).toContainText("0", { timeout: 20_000 });

  // Owner's Followers drawer lists the spectator; tapping navigates.
  // Scope to the dialog: a published post can mention the spectator
  // elsewhere on the page.
  await page.getByText("Followers", { exact: true }).first().click();
  const followersDialog = page.getByRole("dialog").last();
  await expect(followersDialog).toBeVisible({ timeout: 20_000 });
  await expect(
    followersDialog.getByText(`@${TEST_USERS.spectator.username}`),
  ).toBeVisible({
    timeout: 20_000,
  });
  // Click the row link, not the inner span (unstable while the
  // drawer settles). HeroUI Button as={Link} renders an <a>.
  await followersDialog
    .getByText(`@${TEST_USERS.spectator.username}`)
    .locator("xpath=ancestor::a[1]")
    .click();
  await expect(page).toHaveURL(
    new RegExp(`\\/user\\/${TEST_USERS.spectator.username}$`),
    { timeout: 20_000 },
  );

  // Own Following drawer lists the owner.
  await page.goto("/profile");
  await page.getByText("Following", { exact: true }).first().click();
  const followingDialog = page.getByRole("dialog").last();
  await expect(followingDialog).toBeVisible({ timeout: 20_000 });
  await expect(
    followingDialog.getByText(`@${TEST_USERS.owner.username}`),
  ).toBeVisible({
    timeout: 20_000,
  });

  await ensureUnfollowingOwner(page);
});

test("dashboard tiles navigate to statistics, measures and calendar", async ({
  page,
}) => {
  await page.goto("/profile");

  await page.getByRole("button", { name: "Muscles", exact: true }).click();
  await expect(page).toHaveURL(/\/profile\/statistics$/, {
    timeout: 20_000,
  });

  await page.goto("/profile");
  await page.getByRole("button", { name: "Bodyweight", exact: true }).click();
  await expect(page).toHaveURL(/\/profile\/measures$/, { timeout: 20_000 });

  await page.goto("/profile");
  await page.getByRole("button", { name: "Calendar", exact: true }).click();
  await expect(page).toHaveURL(/\/profile\/calendar$/, { timeout: 20_000 });
});

test("visitor sees no edit affordance; own profile shows empty state", async ({
  page,
}) => {
  await page.goto(`/user/${TEST_USERS.owner.username}`, {
    waitUntil: "domcontentloaded",
  });
  await expect(page.getByText("E2E Owner")).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("button", { name: "Edit Profile" })).toHaveCount(
    0,
  );

  // The spectator has published nothing (signInAs wipes its data first).
  await page.goto("/profile");
  await expect(page.getByText("No workouts yet.", { exact: true })).toBeVisible(
    { timeout: 20_000 },
  );
});
