import { clerk, clerkSetup } from "@clerk/testing/playwright";
import { expect, test as setup } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { loadEnv, TEST_USERS } from "./helpers/env";
import { ensureTestUser, waitForConvexUser } from "./helpers/test-users";

// Project-based setup (not a function-based globalSetup): `clerkSetup()`
// sets CLERK_FAPI / CLERK_TESTING_TOKEN in this worker's process.env, and
// the `authenticate` tests below sign in in the same worker.
setup.describe.configure({ mode: "serial" });

const clerkDir = join(process.cwd(), "playwright", ".clerk");

setup("global setup", async () => {
  loadEnv();
  await clerkSetup({
    publishableKey: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
    secretKey: process.env.CLERK_SECRET_KEY,
  });
  mkdirSync(clerkDir, { recursive: true });
  await ensureTestUser(TEST_USERS.owner);
  await ensureTestUser(TEST_USERS.spectator);
});

setup("authenticate as owner", async ({ page }) => {
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: TEST_USERS.owner.email });
  // The Convex user only exists once Clerk's webhook fires.
  await waitForConvexUser(TEST_USERS.owner.username);
  await page.goto("/profile");
  await expect(page.getByText("E2E Owner")).toBeVisible({ timeout: 20_000 });
  await page.context().storageState({
    path: join(clerkDir, "owner.json"),
  });
});

setup("authenticate as spectator", async ({ page }) => {
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: TEST_USERS.spectator.email });
  await waitForConvexUser(TEST_USERS.spectator.username);
  await page.goto("/profile");
  await expect(page.getByText("E2E Spectator")).toBeVisible({
    timeout: 20_000,
  });
  await page.context().storageState({
    path: join(clerkDir, "spectator.json"),
  });
});
