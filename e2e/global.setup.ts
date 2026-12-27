import { clerk, clerkSetup } from "@clerk/testing/playwright";
import { expect, test as setup } from "@playwright/test";
import { installConsoleNoiseFilter } from "./helpers/browser-noise";
import { suppressClerkTeardownNoise } from "./helpers/clerk-noise";
import { loadEnv, TEST_USERS } from "./helpers/env";
import {
  ensureTestUser,
  sweepStaleE2EUsers,
  waitForConvexUser,
} from "./helpers/test-users";

// Same Clerk FAPI teardown-noise suppression as helpers/auth.ts.
suppressClerkTeardownNoise();

// Project-based setup (not a function-based globalSetup): `clerkSetup()`
// sets CLERK_FAPI / CLERK_TESTING_TOKEN in this worker's process.env, and
// the `authenticate` tests below sign in in the same worker.
setup.describe.configure({ mode: "serial" });

setup("global setup", async () => {
  loadEnv();
  await clerkSetup({
    publishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    secretKey: process.env.CLERK_SECRET_KEY,
  });
  // Clear leftovers from older ID schemes / other machines' idle
  // pairs; never touches this machine's pair.
  await sweepStaleE2EUsers([
    TEST_USERS.owner.username,
    TEST_USERS.spectator.username,
  ]);
  // Stable per-machine accounts: create only when missing (first
  // run on this machine), then wait for the webhook-created Convex
  // user. Data freshness per test comes from `signInAs`, not from
  // recreating accounts.
  await ensureTestUser(TEST_USERS.owner);
  await waitForConvexUser(TEST_USERS.owner.username);
  await ensureTestUser(TEST_USERS.spectator);
  await waitForConvexUser(TEST_USERS.spectator.username);
});

setup("authenticate as owner", async ({ page }) => {
  await installConsoleNoiseFilter(page);
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: TEST_USERS.owner.email });
  await page.goto("/profile");
  // Heading, not getByText: a leftover post card can repeat the name.
  await expect(
    page.getByRole("heading", { name: "E2E Owner", exact: true }),
  ).toBeVisible({
    timeout: 20_000,
  });
});

setup("authenticate as spectator", async ({ page }) => {
  await installConsoleNoiseFilter(page);
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: TEST_USERS.spectator.email });
  await page.goto("/profile");
  await expect(
    page.getByRole("heading", { name: "E2E Spectator", exact: true }),
  ).toBeVisible({
    timeout: 20_000,
  });
});
