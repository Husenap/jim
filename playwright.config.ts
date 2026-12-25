import { createClerkClient } from "@clerk/backend";
import { defineConfig, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Load .env.local before anything else so workers (spawned after this
// config is evaluated) inherit the Clerk keys. `clerkSetup()` in the setup
// project sets CLERK_FAPI / CLERK_TESTING_TOKEN only in its own worker, so
// fetch the testing token here as well for tests that call
// `setupClerkTestingToken()` directly. Best-effort: unauthenticated runs
// must not fail when the Clerk backend is unreachable.
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}
// Per-machine identity: the throwaway Clerk/Convex user pair is
// `e2e-owner-<id>` / `e2e-spectator-<id>`, where <id> is a short
// UUID-derived hex string stored once in the gitignored
// `.e2e-host-id` file and reused by every
// later run on this machine. Setup therefore creates the accounts only
// when missing instead of deleting/recreating them each run; per-test
// data isolation comes from `signInAs` wiping the user's Convex data.
// Workers inherit this because the config is evaluated in the main
// process before they spawn. `E2E_HOST_ID` overrides the file.
// Short (12 hex chars) so `e2e-owner-<id>` stays within Clerk's
// 32-character username limit.
const newHostId = () =>
  randomUUID()
    .replace(/[^a-f0-9]/g, "")
    .slice(0, 12);
if (!process.env.E2E_HOST_ID) {
  try {
    const stored = readFileSync(".e2e-host-id", "utf8").trim();
    // Normalise legacy full-UUID files down to the short form.
    process.env.E2E_HOST_ID = stored
      ? stored.replace(/[^a-f0-9]/gi, "").slice(0, 12) || newHostId()
      : newHostId();
  } catch {
    process.env.E2E_HOST_ID = newHostId();
  }
  try {
    writeFileSync(".e2e-host-id", `${process.env.E2E_HOST_ID}\n`);
  } catch {
    // Read-only checkout: fall back to the in-memory id for this run.
  }
}
process.env.E2E_HOST_ID = process.env.E2E_HOST_ID.replace(/[^a-zA-Z0-9-]/g, "");
if (!process.env.E2E_HOST_ID) {
  process.env.E2E_HOST_ID = newHostId();
  try {
    writeFileSync(".e2e-host-id", `${process.env.E2E_HOST_ID}\n`);
  } catch {
    // See above.
  }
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
 * Playwright E2E suite.
 *
 * Runs against a real `next dev` server using the repo's `.env.local`
 * (shared non-production Convex + Clerk dev instance). Authenticated
 * projects sign in with throwaway `+clerk_test` users created via the
 * Clerk Backend API; the teardown project wipes their Convex data but
 * keeps the accounts for the next run. A dedicated E2E Convex
 * deployment remains the longer-term isolation goal.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  // All projects share one non-production Clerk/Convex instance, so
  // run serially: owner creates data, spectator/finish observe it.
  workers: 1,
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
      testMatch: [
        /authenticated\.spec\.ts/,
        /authenticated-routing\.spec\.ts/,
        /owner\.spec\.ts/,
        /owner-live\.spec\.ts/,
        /routine-start\.spec\.ts/,
        /feed\.spec\.ts/,
        /post-detail\.spec\.ts/,
        /exercise-library\.spec\.ts/,
        /finish\.spec\.ts/,
      ],
      testIgnore: /unauthenticated/,
      // No storageState: each test signs in fresh via `signInAs`
      // (saved sessions expire mid-run).
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
    {
      name: "authenticated-spectator",
      testMatch: [
        /authenticated\.spec\.ts/,
        /spectator\.spec\.ts/,
        /profile-extras\.spec\.ts/,
        /settings-theme\.spec\.ts/,
        /signout\.spec\.ts/,
      ],
      testIgnore: /unauthenticated/,
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
    {
      name: "live",
      // Two-context realtime tests sign in their own contexts, so this
      // project uses no default state.
      testMatch: /live\.spec\.ts/,
      use: { ...devices["Desktop Chrome"] },
      dependencies: ["setup"],
    },
  ],
  webServer: {
    command: "pnpm dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    // The shell sets FORCE_COLOR while Playwright sets NO_COLOR for the
    // webServer; Node warns about the conflict in every Turbopack child.
    // Force one consistent choice: colours off.
    env: (() => {
      const env: Record<string, string> = {};
      for (const [key, value] of Object.entries(process.env)) {
        if (key !== "NO_COLOR" && value !== undefined) env[key] = value;
      }
      env.FORCE_COLOR = "0";
      return env;
    })(),
  },
});
