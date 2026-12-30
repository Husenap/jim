import { expect, test, type Page } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import { unique } from "./helpers/ui";

/** Wait until the follow-state button renders (either label). */
async function waitForFollowButton(page: Page) {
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

/** Follow the owner (the flow-start signInAs resets the spectator's data, so each run follows afresh). */
async function ensureFollowingOwner(page: Page) {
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
async function ensureUnfollowingOwner(page: Page) {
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

/**
 * Switch the Theme select (HeroUI popover, no `name` prop) via its
 * listbox, retrying the open like the feed tab switcher.
 */
async function selectTheme(
  page: Page,
  theme: "Light" | "Dark" | "System",
  expectedDark: boolean,
) {
  const trigger = page.getByRole("button", { name: /Theme/ }).last();
  await expect(trigger).toBeVisible({ timeout: 20_000 });
  let clicked = false;
  for (let attempt = 0; attempt < 3; attempt++) {
    await trigger.click();
    const option = page.getByRole("option", { name: theme, exact: true });
    if (await option.isVisible().catch(() => false)) {
      await option.click();
      clicked = true;
      break;
    }
    await page.waitForTimeout(500);
  }
  // Fail loudly if the option never landed: the app defaults to
  // "system", so a dark-OS poll alone would pass without a click.
  expect(clicked).toBe(true);
  await expect
    .poll(
      async () =>
        await page.evaluate(() =>
          document.documentElement.classList.contains("dark"),
        ),
    )
    .toBe(expectedDark);
}

/**
 * Spectator flow, consolidated into one test with one sign-in:
 * search, profile editing, dashboard tiles, empty stats pages,
 * sick leave, follow drawers, settings/theme, and finally sign-out
 * in a throwaway context. Order matters: bodyweight/link are
 * cleared before the empty-measures check, and the follow drawers
 * end unfollowed.
 */
test("spectator flow: search, profile, follow, settings, sign-out", async ({
  browser,
  page,
}) => {
  test.setTimeout(900_000);
  await signInAs(page, TEST_USERS.spectator);

  await test.step("search finds users by username", async () => {
    await page.goto("/home/search");
    const search = page.getByPlaceholder("Type to search…").last();
    await expect(search).toBeVisible({ timeout: 10_000 });
    // The page occasionally crashes to the Next.js error page on the
    // first hit after a cold compile; retry once from a fresh load.
    for (let attempt = 0; attempt < 2; attempt++) {
      await search.fill(TEST_USERS.owner.username);
      try {
        await expect(
          page.getByRole("link", { name: /E2E Owner/ }).first(),
        ).toBeVisible({ timeout: attempt === 0 ? 10_000 : 20_000 });
        return;
      } catch {
        if (attempt === 1) throw new Error("search result never appeared");
        await page.goto("/home/search");
        await expect(search).toBeVisible({ timeout: 10_000 });
      }
    }
  });

  /** Search with no matches shows the empty state, not a crash (§6). */
  await test.step("search with no results shows No users found", async () => {
    await page.goto("/home/search");
    const search = page.getByPlaceholder("Type to search…").last();
    await expect(search).toBeVisible({ timeout: 10_000 });
    await search.fill("zzz-no-such-user-zzz");
    await expect(page.getByText("No users found.")).toBeVisible({
      timeout: 20_000,
    });
  });

  /** Edit profile link + bodyweight persist; clearing stays cleared (§5). */
  await test.step("edit profile link and bodyweight, then clear them", async () => {
    await page.goto("/profile/edit");
    await page.getByLabel("Link").fill("example.com");
    await page.getByLabel("Bodyweight (hidden)").fill("75.5");
    await page.getByRole("button", { name: "Save", exact: true }).click();

    await page.goto("/profile/edit");
    await expect(page.getByLabel("Link")).toHaveValue("example.com", {
      timeout: 20_000,
    });
    await expect(page.getByLabel("Bodyweight (hidden)")).toHaveValue("75.5");

    await page.getByLabel("Link").fill("");
    await page.getByLabel("Bodyweight (hidden)").fill("");
    await page.getByRole("button", { name: "Save", exact: true }).click();

    await page.goto("/profile/edit");
    await expect(page.getByLabel("Link")).toHaveValue("", {
      timeout: 20_000,
    });
    await expect(page.getByLabel("Bodyweight (hidden)")).toHaveValue("");
  });

  await test.step("edit profile bio and see it on the profile", async () => {
    const bio = unique("Hello from E2E");
    await page.goto("/profile/edit");
    await page.getByLabel("Bio").fill(bio);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    // Save submits the mutation but does not navigate away.
    await page.goto("/profile");
    await expect(page.getByText(bio)).toBeVisible({ timeout: 20_000 });
  });

  await test.step("dashboard Exercises tile opens the exercise picker", async () => {
    await page.goto("/profile");
    await page.getByRole("button", { name: "Exercises", exact: true }).click();
    await expect(page.getByText("Exercises").first()).toBeVisible({
      timeout: 10_000,
    });
    await page.keyboard.press("Escape");
  });

  await test.step("stats, calendar and measures pages load without crashing", async () => {
    await page.goto("/profile/statistics");
    await expect(page).toHaveURL(/\/profile\/statistics$/);
    await expect(page.getByText(/Loading/)).toHaveCount(0, {
      timeout: 20_000,
    });

    await page.goto("/profile/calendar");
    await expect(page).toHaveURL(/\/profile\/calendar$/);
    await expect(
      page.getByText("You haven't finished any workouts yet."),
    ).toBeVisible({ timeout: 20_000 });

    await page.goto("/profile/measures");
    await expect(page).toHaveURL(/\/profile\/measures$/);
    await expect(
      page.getByText("You don't have any bodyweight measurements yet."),
    ).toBeVisible({ timeout: 20_000 });
  });

  await test.step("log and remove a sick-leave entry", async () => {
    await page.goto("/profile/calendar/sick-leave");
    // Duplicated navbar (placeholder + fixed): last match is visible.
    await expect(
      page.getByText("Sick Leave", { exact: true }).last(),
    ).toBeVisible({ timeout: 20_000 });
    await page.getByRole("button", { name: "Log", exact: true }).last().click();
    await expect(page.getByText("Add a new sick leave entry")).toBeVisible({
      timeout: 10_000,
    });

    // The picker's bounds are both `now` in UTC (minValue = maxValue
    // via fromAbsolute(..., "utc")), so only the UTC date is selectable:
    // a single-day range. Derive it in UTC — local time can already be
    // the next day while the picker still shows yesterday as today.
    const now = new Date();
    const today = {
      day: now.getUTCDate(),
      month: now.getUTCMonth(),
      year: now.getUTCFullYear(),
    };
    const MONTHS = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    // Calendar buttons are named like
    // "Today, Friday, December 25, 2026, First available date"
    // (RAC renders en-US order).
    const todayButton = page
      .getByRole("button", {
        name: new RegExp(`${MONTHS[today.month]} ${today.day}, ${today.year}`),
      })
      .first();
    await todayButton.click();
    // RangeCalendar needs a second click to set the range end.
    await todayButton.click();
    await page
      .getByRole("button", { name: "Register sick leave", exact: true })
      .click();

    const fmt = (d: { day: number; month: number; year: number }) =>
      `${d.year}/${String(d.month + 1).padStart(2, "0")}/${String(d.day).padStart(2, "0")}`;
    // The entry renders the range with non-breaking spaces around "—".
    const rangePattern = new RegExp(
      `${fmt(today).replace(/\//g, "\\/")}\\s*—\\s*${fmt(today).replace(/\//g, "\\/")}`,
    );
    await expect(page.getByText(rangePattern)).toBeVisible({
      timeout: 20_000,
    });

    // Remove it again (icon-only trash button, then confirm).
    await page
      .locator("button")
      .filter({ has: page.locator("svg.lucide-trash") })
      .first()
      .click();
    await expect(
      page.getByText("Are you sure you want to remove this sick leave entry?"),
    ).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText(rangePattern)).toHaveCount(0, {
      timeout: 20_000,
    });
  });

  await test.step("followers and followees drawers list the right people", async () => {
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
    ).toBeVisible({ timeout: 20_000 });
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
    ).toBeVisible({ timeout: 20_000 });

    await ensureUnfollowingOwner(page);
  });

  await test.step("dashboard tiles navigate to statistics, measures and calendar", async () => {
    await page.goto("/profile");

    await page.getByRole("link", { name: "Muscles", exact: true }).click();
    await expect(page).toHaveURL(/\/profile\/statistics$/, {
      timeout: 20_000,
    });

    await page.goto("/profile");
    await page.getByRole("link", { name: "Bodyweight", exact: true }).click();
    await expect(page).toHaveURL(/\/profile\/measures$/, {
      timeout: 20_000,
    });

    await page.goto("/profile");
    await page.getByRole("link", { name: "Calendar", exact: true }).click();
    await expect(page).toHaveURL(/\/profile\/calendar$/, {
      timeout: 20_000,
    });
  });

  await test.step("visitor sees no edit affordance; own profile shows empty state", async () => {
    await page.goto(`/user/${TEST_USERS.owner.username}`, {
      waitUntil: "domcontentloaded",
    });
    // Heading, not getByText: the profile also renders the owner's
    // workout cards (with their name), which made getByText ambiguous
    // whenever they had a fresh post (same latent bug as signed-in).
    await expect(
      page.getByRole("heading", { name: "E2E Owner", exact: true }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: "Edit Profile" })).toHaveCount(
      0,
    );

    // The spectator has published nothing (the flow-start signInAs wiped its data first).
    await page.goto("/profile");
    await expect(
      page.getByText("No workouts yet.", { exact: true }),
    ).toBeVisible({ timeout: 20_000 });
  });

  await test.step("settings page loads and theme switches persist after reload", async () => {
    await page.goto("/profile/settings", { waitUntil: "domcontentloaded" });
    await expect(
      page.getByText("Notifications", { exact: true }).last(),
    ).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByText("Account details", { exact: true }).last(),
    ).toBeVisible({ timeout: 20_000 });
    // Notification switch renders (its enabled state depends on push
    // support in the browser; toggling it is out of scope for desktop).
    await expect(page.getByRole("switch")).toBeVisible({ timeout: 20_000 });

    await selectTheme(page, "Dark", true);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect
      .poll(
        async () =>
          await page.evaluate(() =>
            document.documentElement.classList.contains("dark"),
          ),
      )
      .toBe(true);

    await selectTheme(page, "Light", false);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect
      .poll(
        async () =>
          await page.evaluate(() =>
            document.documentElement.classList.contains("dark"),
          ),
      )
      .toBe(false);
  });

  /**
   * System theme follows the OS colour scheme (smoke §12): emulate a
   * dark OS, switch to System, and the app goes dark; flip the OS to
   * light and it follows without touching the selector.
   */
  await test.step("System theme follows the OS colour scheme", async () => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/profile/settings", { waitUntil: "domcontentloaded" });
    await selectTheme(page, "System", true);
    const isDark = () =>
      page.evaluate(() => document.documentElement.classList.contains("dark"));
    await page.emulateMedia({ colorScheme: "light" });
    await expect.poll(isDark).toBe(false);
  });

  /**
   * Color identity switching persists: pick a non-default palette,
   * then reload — the pre-hydration script must restore
   * `data-color-theme` from localStorage before first paint.
   */
  await test.step("color theme switch persists after reload", async () => {
    await page.goto("/profile/settings", { waitUntil: "domcontentloaded" });
    const trigger = page.getByRole("button", { name: "Color theme" }).last();
    await expect(trigger).toBeVisible({ timeout: 20_000 });
    await trigger.click();
    const option = page.getByRole("option", { name: "Green", exact: true });
    await expect(option).toBeVisible({ timeout: 10_000 });
    await option.click();
    await expect
      .poll(
        async () =>
          await page.evaluate(() =>
            document.documentElement.getAttribute("data-color-theme"),
          ),
      )
      .toBe("volt-iron");
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect
      .poll(
        async () =>
          await page.evaluate(() =>
            document.documentElement.getAttribute("data-color-theme"),
          ),
      )
      .toBe("volt-iron");
  });

  /**
   * Sign out in a throwaway context so the browser session is
   * isolated. The settings page itself is covered above; this step
   * only proves sign-out behaviour (signInAs still resets the
   * user's Convex data first, as it does for every sign-in).
   */
  await test.step("signing out redirects to the welcome page", async () => {
    const ctx = await browser.newContext();
    const signoutPage = await ctx.newPage();
    try {
      await signInAs(signoutPage, TEST_USERS.spectator);
      await signoutPage.goto("/profile/settings");
      await signoutPage
        .getByRole("button", { name: "Sign Out", exact: true })
        .click();
      await expect(signoutPage).toHaveURL(/\/$/, { timeout: 20_000 });
      await expect(
        signoutPage
          .getByRole("navigation")
          .getByRole("button", { name: "Sign In" }),
      ).toBeVisible({ timeout: 20_000 });
      // Protected routes stay protected again after sign-out.
      await signoutPage.goto("/home");
      await expect
        .poll(() => new URL(signoutPage.url()).pathname, { timeout: 20_000 })
        .toBe("/sign-in");
    } finally {
      await ctx.close();
    }
  });
});
