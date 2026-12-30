import { expect, test } from "@playwright/test";
import { signInAs } from "./helpers/auth";
import {
  installConsoleNoiseFilter,
  removeConsoleNoisePatterns,
} from "./helpers/browser-noise";
import { TEST_USERS } from "./helpers/env";

/**
 * Authenticated layer, consolidated into one flow: a fresh
 * `clerk.signIn` establishes a real Clerk + Convex session, home /
 * profile navigation works, `/` and invalid ids behave as pinned,
 * and the main surfaces load without page or console errors.
 * Runs under both the `authenticated-owner` and
 * `authenticated-spectator` projects (the signed-in user is chosen
 * from the project name), so a single sign-in covers both roles.
 */
test("signed-in flow: home, profile, routing and clean console", async ({
  page,
}) => {
  test.setTimeout(420_000);
  // Staging mirrors are named `staging-authenticated-owner` etc.
  const isOwner =
    test.info().project.name.includes("authenticated-owner") &&
    !test.info().project.name.includes("spectator");
  const user = isOwner ? TEST_USERS.owner : TEST_USERS.spectator;
  const expectedName = isOwner ? "E2E Owner" : "E2E Spectator";
  const other = isOwner ? TEST_USERS.spectator : TEST_USERS.owner;

  await signInAs(page, user);

  await test.step("home shows the feed selector and bottom tabs", async () => {
    await page.goto("/home");

    await expect(page).toHaveURL(/\/home$/);
    // HeroUI Select renders as a button whose accessible name merges the
    // selected value with the aria-label ("Home Feed selection").
    await expect(
      page.getByRole("button", { name: /Feed selection/ }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Home", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Workout", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Profile", exact: true }),
    ).toBeVisible();
    // Only the fixed navbars are visible; the `invisible` placeholders
    // reserve space but must not be interactive duplicates (smoke §2).
    await expect(page.locator("nav.fixed")).toHaveCount(2, {
      timeout: 10_000,
    });
    await expect(page.locator("nav.invisible")).toHaveCount(2);
    // Tapping each bottom tab navigates (`.last()` = fixed navbar).
    await page
      .getByRole("link", { name: "Workout", exact: true })
      .last()
      .click();
    await expect(page).toHaveURL(/\/workout$/);
    await page
      .getByRole("link", { name: "Profile", exact: true })
      .last()
      .click();
    await expect(page).toHaveURL(/\/profile$/);
    await page.getByRole("link", { name: "Home", exact: true }).last().click();
    await expect(page).toHaveURL(/\/home$/);
    // Refresh stays on the feed without flashing the welcome page.
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/home$/);
    await expect(
      page.getByRole("button", { name: /Feed selection/ }),
    ).toBeVisible({ timeout: 20_000 });
    await expect(
      page.getByRole("heading", {
        name: "Log every set. Share every session.",
      }),
    ).toHaveCount(0);
  });

  await test.step("profile shows the current user's name", async () => {
    await page.goto("/profile");

    await expect(page).toHaveURL(/\/profile$/);
    // Heading, not getByText: the profile also renders the user's
    // own workout cards (with their name), which made getByText
    // ambiguous whenever a fresh post existed.
    await expect(
      page.getByRole("heading", { name: expectedName, exact: true }),
    ).toBeVisible({ timeout: 20_000 });
  });

  await test.step("user can view the other test user's profile", async () => {
    await page.goto(`/user/${other.username}`);

    await expect(page).toHaveURL(new RegExp(`/user/${other.username}$`));
    // Heading, not getByText: the profile also renders the other
    // user's workout cards (with their name), which made getByText
    // ambiguous whenever they had a fresh post (staging failure).
    await expect(
      page.getByRole("heading", {
        name: `${other.firstName} ${other.lastName}`,
        exact: true,
      }),
    ).toBeVisible({ timeout: 20_000 });
  });

  await test.step("visit to / redirects to /profile", async () => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/profile$/, { timeout: 20_000 });
    await expect(
      page.getByRole("heading", { name: expectedName, exact: true }),
    ).toBeVisible({ timeout: 20_000 });
  });

  // TODO (#157): malformed ids crash instead of reaching the graceful
  // "Failed to get workout details!" state in post-details.tsx — the
  // `details` query takes `v.id("workouts")`, so argument validation
  // throws before the handler can return null. Fix by validating the
  // id client-side (or widening the arg) and pinning the fallback here.
  await test.step("invalid post id crashes to the Next.js error page (pinned bug)", async () => {
    // The crash is the pinned behaviour (#157); silence the expected
    // argument-validation error so it does not flood the output.
    await installConsoleNoiseFilter(page, [
      "workouts:details",
      "ArgumentValidationError",
    ]);
    await page.goto("/post/abc123", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/post\/abc123$/);
    await expect(
      page.getByRole("heading", {
        name: /Application error: a client-side exception/,
      }),
    ).toBeVisible({ timeout: 20_000 });
  });

  // Un-filter the pinned crash's signatures so the clean-console
  // assertion below would catch them if they recurred.
  await removeConsoleNoisePatterns(page, [
    "workouts:details",
    "ArgumentValidationError",
  ]);

  // TODO: pinning current behaviour (#129) — an unknown username
  // renders a blank profile body (the shell/navbars still mount)
  // instead of a not-found state or redirect. Assert the shell
  // rendered and no crash heading may appear (the navbars mount
  // unconditionally, so this pins no-crash/no-redirect behaviour
  // rather than query settlement).
  await test.step("invalid user shows a blank profile, not a crash or sign-in redirect", async () => {
    await page.goto("/user/e2e-nonexistent-xyz", {
      waitUntil: "domcontentloaded",
    });
    await expect(page).toHaveURL(/\/user\/e2e-nonexistent-xyz$/, {
      timeout: 20_000,
    });
    await expect(page.locator("nav").last()).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.getByRole("heading", {
        name: /Application error: a client-side exception/,
      }),
    ).toHaveCount(0);
    await expect(page).toHaveURL(/\/user\/e2e-nonexistent-xyz$/);
  });

  // Regression guard for the removal above: the `/user/...` navigation
  // just re-ran both init scripts in some (undefined) order; the
  // tombstone must have kept the pinned-crash signatures out of the
  // live pattern list, or the clean-console step below is blind to
  // them.
  const noisePatterns = await page.evaluate(
    () =>
      (window as unknown as { __jimNoisePatterns?: string[] })
        .__jimNoisePatterns ?? [],
  );
  expect(noisePatterns).not.toContain("workouts:details");
  expect(noisePatterns).not.toContain("ArgumentValidationError");

  /**
   * Regression watch list (smoke §14): no uncaught page errors and no
   * console errors on the main signed-in surfaces. Known-benign noise
   * (Clerk testing token chatter) is filtered;
   * anything else fails — this is the cheapest way to catch hook-order
   * and hydration regressions that only surface as console output.
   */
  // Listeners attach only here, in the final step: the earlier
  // routing step intentionally visits a crashing route
  // (`/post/abc123`), which would pollute a global listener.
  await test.step("main surfaces load without page or console errors", async () => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const text = msg.text();
      if (
        // Only the Clerk teardown signatures exempted here (the
        // Node-side `helpers/clerk-noise.ts` filter covers the
        // same races before they reach the terminal); FAPI status
        // errors and sign-in throws must still fail this spec.
        (text.startsWith("[Clerk Testing] FAPI request failed after") &&
          (text.includes("route.fetch: Test ended") ||
            text.includes(
              "route.fetch: Target page, context or browser has been closed",
            ))) ||
        text.includes("favicon") ||
        // Resource-load failures are attributed by URL in the
        // requestfailed listener below; the console text carries no
        // URL, so cert errors are ignored here and re-checked there.
        text.includes("ERR_CERT_") ||
        text.includes("ERR_NAME_") ||
        text.includes("ERR_CONNECTION_")
      ) {
        return;
      }
      consoleErrors.push(text);
    });
    // Cert/DNS/connection failures are real regressions when they hit
    // app dependencies (Clerk, Convex, avatar CDNs), so only the
    // Vercel platform-injected live-feedback script
    // (vercel.live/_next-live/feedback/feedback.js, which fails TLS
    // name checks from some networks) is exempted.
    page.on("requestfailed", (request) => {
      const errorText = request.failure()?.errorText ?? "";
      if (
        !errorText.includes("ERR_CERT_") &&
        !errorText.includes("ERR_NAME_") &&
        !errorText.includes("ERR_CONNECTION_")
      ) {
        return;
      }
      if (new URL(request.url()).hostname === "vercel.live") return;
      failedRequests.push(`${errorText} ${request.url()}`);
    });

    for (const route of [
      "/home",
      "/profile",
      "/workout",
      "/profile/statistics",
      "/profile/calendar",
      "/profile/measures",
    ]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(new RegExp(`${route}$`), {
        timeout: 20_000,
      });
      // Give client queries a moment to settle.
      await page.waitForTimeout(1_500);
    }

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });
});
