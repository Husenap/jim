import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import { TEST_USERS } from "./helpers/env";

test.beforeEach(async ({ page }) => {
  await signInAs(page, TEST_USERS.owner);
});

test("signed-in visit to / redirects to /profile", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/profile$/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "E2E Owner" })).toBeVisible({
    timeout: 20_000,
  });
});

// TODO (#157): malformed ids crash instead of reaching the graceful
// "Failed to get workout details!" state in post-details.tsx — the
// `details` query takes `v.id("workouts")`, so argument validation
// throws before the handler can return null. Fix by validating the
// id client-side (or widening the arg) and pinning the fallback here.
test("invalid post id crashes to the Next.js error page (pinned bug)", async ({
  page,
}) => {
  await page.goto("/post/abc123", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/post\/abc123$/);
  await expect(
    page.getByRole("heading", {
      name: /Application error: a client-side exception/,
    }),
  ).toBeVisible({ timeout: 20_000 });
});

// TODO: pinning current behaviour (#129) — an unknown username
// renders a blank profile body (the shell/navbars still mount)
// instead of a not-found state or redirect. Assert the shell
// rendered and no crash heading may appear (the navbars mount
// unconditionally, so this pins no-crash/no-redirect behaviour
// rather than query settlement).
test("invalid user shows a blank profile, not a crash or sign-in redirect", async ({
  page,
}) => {
  await page.goto("/user/e2e-nonexistent-xyz", {
    waitUntil: "domcontentloaded",
  });
  await expect(page).toHaveURL(/\/user\/e2e-nonexistent-xyz$/, {
    timeout: 20_000,
  });
  await expect(page.locator("nav").last()).toBeVisible({ timeout: 20_000 });
  await expect(
    page.getByRole("heading", {
      name: /Application error: a client-side exception/,
    }),
  ).toHaveCount(0);
  await expect(page).toHaveURL(/\/user\/e2e-nonexistent-xyz$/);
});
