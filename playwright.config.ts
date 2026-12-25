import { createClerkClient } from "@clerk/backend";
import { defineConfig, devices } from "@playwright/test";
import { existsSync } from "node:fs";

// Load .env.local before anything else so workers (spawned after this
// config is evaluated) inherit the Clerk keys. `clerkSetup()` in the setup
// project sets CLERK_FAPI / CLERK_TESTING_TOKEN only in its own worker, so
// fetch the testing token here as well for tests that call
// `setupClerkTestingToken()` directly. Best-effort: unauthenticated runs
// must not fail when the Clerk backend is unreachable.
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}
if (process.env.CLERK_SECRET_KEY && !process.env.CLERK_TESTING_TOKEN) {
  try {
    const client = createClerkClient({
      secretKey: process.env.CLERK_SECRET_KEY,
    });
    const { token } = await client.testingTokens.createTestingToken();
    process.env.CLERK_TESTING_TOKEN = token;
    // Publishable keys are base64("<frontend-api>$...").
    const publishableKey =
      process.env.CLERK_PUBLISHABLE_KEY ??
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
    if (publishableKey) {
      process.env.CLERK_FAPI = Buffer.from(
        publishableKey.replace(/^pk_(test|live)_/, ""),
        "base64",
      )
        .toString("utf8")
        .split("$")[0];
    }
  } catch (error) {
    console.warn("Playwright: could not fetch Clerk testing token:", error);
  }
}

/**
 * Playwright E2E (Phase 0 spike + authenticated layer).
 *
 * Runs against a real `next dev` server using the repo's `.env.local`
 * (shared non-production Convex + Clerk dev instance). Authenticated
 * projects sign in with throwaway `+clerk_test` users created via the
 * Clerk Backend API; the teardown project deletes them again. A dedicated
 * E2E Convex deployment remains the longer-term isolation goal.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html"]] : "list",
  use: {
    baseURL: "http://localhost:3000",
    // System Google Chrome is installed; avoids a Chromium download.
    // For CI, run `pnpm exec playwright install --with-deps chromium`
    // and drop the channel (or keep it if Chrome is provisioned there).
    channel: "chrome",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "setup",
      testMatch: /global\.setup\.ts/,
      teardown: "teardown",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "teardown",
      testMatch: /global\.teardown\.ts/,
    },
    {
      name: "unauthenticated",
      testMatch: /unauthenticated\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "authenticated-owner",
      // testIgnore matters: "unauthenticated.spec.ts" contains the
      // substring "authenticated".
      testMatch: /authenticated\.spec\.ts/,
      testIgnore: /unauthenticated/,
      use: {
        ...devices["Desktop Chrome"],
        storageState: "playwright/.clerk/owner.json",
      },
      dependencies: ["setup"],
    },
    {
      name: "authenticated-spectator",
      testMatch: /authenticated\.spec\.ts/,
      testIgnore: /unauthenticated/,
      use: {
        ...devices["Desktop Chrome"],
        storageState: "playwright/.clerk/spectator.json",
      },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
