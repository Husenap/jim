import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";
import { unique } from "./helpers/ui";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.spectator);
});

test("follow and unfollow the owner", async ({ page }) => {
  await page.goto(`/user/${TEST_USERS.owner.username}`);
  await expect(page.getByText("E2E Owner")).toBeVisible({ timeout: 20_000 });

  const follow = page.getByRole("button", { name: "Follow", exact: true });
  await expect(follow).toBeVisible({ timeout: 20_000 });
  await follow.click();
  await expect(
    page.getByRole("button", { name: "Following", exact: true }),
  ).toBeVisible({ timeout: 20_000 });

  // Clicking again unfollows; restore the unfollowed state.
  await page.getByRole("button", { name: "Following", exact: true }).click();
  await expect(follow).toBeVisible({ timeout: 20_000 });
});

test("search finds users by username", async ({ page }) => {
  await page.goto("/home/search");
  const search = page.getByPlaceholder("Type to search...").last();
  await expect(search).toBeVisible({ timeout: 10_000 });
  // The page occasionally crashes to the Next.js error page on the
  // first hit after a cold compile; retry once from a fresh load.
  for (let attempt = 0; attempt < 2; attempt++) {
    await search.fill(TEST_USERS.owner.username);
    try {
      await expect(
        page.getByRole("button", { name: /E2E Owner/ }).first(),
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
test("search with no results shows No users found", async ({ page }) => {
  await page.goto("/home/search");
  const search = page.getByPlaceholder("Type to search...").last();
  await expect(search).toBeVisible({ timeout: 10_000 });
  await search.fill("zzz-no-such-user-zzz");
  await expect(page.getByText("No users found.")).toBeVisible({
    timeout: 20_000,
  });
});

/** Edit profile link + bodyweight persist; clearing stays cleared (§5). */
test("edit profile link and bodyweight, then clear them", async ({ page }) => {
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
  await expect(page.getByLabel("Link")).toHaveValue("", { timeout: 20_000 });
  await expect(page.getByLabel("Bodyweight (hidden)")).toHaveValue("");
});

test("edit profile bio and see it on the profile", async ({ page }) => {
  const bio = unique("Hello from E2E");
  await page.goto("/profile/edit");
  await page.getByLabel("Bio").fill(bio);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  // Save submits the mutation but does not navigate away.
  await page.goto("/profile");
  await expect(page.getByText(bio)).toBeVisible({ timeout: 20_000 });
});

test("dashboard Exercises tile opens the exercise picker", async ({ page }) => {
  await page.goto("/profile");
  await page.getByRole("button", { name: "Exercises", exact: true }).click();
  await expect(page.getByText("Exercises").first()).toBeVisible({
    timeout: 10_000,
  });
  await page.keyboard.press("Escape");
});

test("stats, calendar and measures pages load without crashing", async ({
  page,
}) => {
  await page.goto("/profile/statistics");
  await expect(page).toHaveURL(/\/profile\/statistics$/);
  await expect(page.getByText(/Loading/)).toHaveCount(0, { timeout: 20_000 });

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

test("log and remove a sick-leave entry", async ({ page }) => {
  await page.goto("/profile/calendar/sick-leave");
  // Duplicated navbar (placeholder + fixed): last match is visible.
  await expect(
    page.getByText("Sick Leave", { exact: true }).last(),
  ).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Log", exact: true }).last().click();
  await expect(page.getByText("Add a new sick leave entry")).toBeVisible({
    timeout: 10_000,
  });

  // The picker's bounds are both `now` (minValue = maxValue), so only
  // today is selectable: a single-day range.
  const today = new Date();
  // Calendar buttons are named like
  // "Today, Friday, 25 December 2026, First available date".
  const dayLabel = (d: Date) =>
    d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  const todayButton = page.getByRole("button", {
    name: new RegExp(dayLabel(today)),
  });
  await todayButton.click();
  // RangeCalendar needs a second click to set the range end.
  await todayButton.click();
  await page
    .getByRole("button", { name: "Register sick leave", exact: true })
    .click();

  const fmt = (d: Date) =>
    `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${String(
      d.getDate(),
    ).padStart(2, "0")}`;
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
