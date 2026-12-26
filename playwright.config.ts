import { createClerkClient } from "@clerk/backend";
import { defineConfig, devices } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

// Resolve the NO_COLOR / FORCE_COLOR conflict for the workers. When
// both are set (e.g. a shell exporting FORCE_COLOR alongside
// NO_COLOR), Node lazily warns "The 'NO_COLOR' env is ignored due
// to the 'FORCE_COLOR' env being set" the first time
// util.styleText() runs. FORCE_COLOR=0 is an explicit "colours off"
// and suppresses the warning while keeping both vars set; workers
// fork with `...process.env`, so they inherit it. This cannot
// silence the warning in the config-loading processes themselves
// (imports evaluate before this line), so the `test:e2e*` scripts
// also set FORCE_COLOR=0 in the shell env. Same choice as the
// webServer env block below.
process.env.FORCE_COLOR = "0";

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
 * Local projects run against a real `next dev` server using the
 * repo's `.env.local` (shared non-production Convex + Clerk dev
 * instance). The `staging-*` projects run the same specs against the
 * deployed non-production app instead (with `E2E_STAGING=1`, no
 * local server is started); they assume staging uses that same
 * Clerk/Convex instance, so the
 * per-test resets still wipe the data the tests create. Authenticated
 * projects sign in with throwaway `+clerk_test` users created via the
 * Clerk Backend API; the teardown project wipes their Convex data but
 * keeps the accounts for the next run. A dedicated E2E Convex
 * deployment remains the longer-term isolation goal.
 */

const STAGING_BASE_URL =
  process.env.E2E_STAGING_BASE_URL ?? "https://jim-dev.husseintaher.eu";

// `E2E_STAGING=1` (as in `test:e2e:staging`) selects the staging
// variants: no local dev server is started, and the shared `setup`
// project signs in against staging too. This must be env-only —
// workers re-evaluate the config without the CLI's `--project`
// argv, so argv-based detection makes staging projects vanish in
// workers ("Project not found in the worker process"). All projects
// are therefore always defined; `--project=staging-*` alone still
// selects them (it just also starts an unused local dev server).
const isStagingRun = process.env.E2E_STAGING === "1";

// Spec lists shared by each local project and its staging mirror.
const ownerTestMatch = [
  /authenticated\.spec\.ts/,
  /authenticated-routing\.spec\.ts/,
  /owner\.spec\.ts/,
  /owner-live\.spec\.ts/,
  /supersets\.spec\.ts/,
  /live-set-features\.spec\.ts/,
  /stats-with-data\.spec\.ts/,
  /console.spec\.ts/,
  /routine-start\.spec\.ts/,
  /feed\.spec\.ts/,
  /post-detail\.spec\.ts/,
  /exercise-library\.spec\.ts/,
  /finish\.spec\.ts/,
];
const spectatorTestMatch = [
  /authenticated\.spec\.ts/,
  /spectator\.spec\.ts/,
  /profile-extras\.spec\.ts/,
  /settings-theme\.spec\.ts/,
  /signout\.spec\.ts/,
];
const commonProjects = [
  {
    name: "setup",
    testMatch: /global\.setup\.ts/,
    teardown: "teardown",
    use: {
      ...devices["Desktop Chrome"],
      ...(isStagingRun ? { baseURL: STAGING_BASE_URL } : {}),
    },
  },
  {
    name: "teardown",
    testMatch: /global\.teardown\.ts/,
  },
];

const localProjects = [
  {
    name: "unauthenticated",
    testMatch: /unauthenticated\.spec\.ts/,
    use: { ...devices["Desktop Chrome"] },
  },
  {
    name: "authenticated-owner",
    // testIgnore matters: "unauthenticated.spec.ts" contains the
    // substring "authenticated".
    testMatch: ownerTestMatch,
    testIgnore: /unauthenticated/,
    // No storageState: each test signs in fresh via `signInAs`
    // (saved sessions expire mid-run).
    use: { ...devices["Desktop Chrome"] },
    dependencies: ["setup"],
  },
  {
    name: "authenticated-spectator",
    testMatch: spectatorTestMatch,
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
];

// Staging mirrors of the local projects: same specs, deployed
// non-production app. No `webServer` is started for these (see
// `isStagingRun`); run via `pnpm test:e2e:staging` or
// `--project=staging-*`. `E2E_STAGING_BASE_URL` overrides the URL.
const stagingProjects = [
  {
    name: "staging-unauthenticated",
    testMatch: /unauthenticated\.spec\.ts/,
    use: { ...devices["Desktop Chrome"], baseURL: STAGING_BASE_URL },
  },
  {
    name: "staging-authenticated-owner",
    testMatch: ownerTestMatch,
    testIgnore: /unauthenticated/,
    use: { ...devices["Desktop Chrome"], baseURL: STAGING_BASE_URL },
    dependencies: ["setup"],
  },
  {
    name: "staging-authenticated-spectator",
    testMatch: spectatorTestMatch,
    testIgnore: /unauthenticated/,
    use: { ...devices["Desktop Chrome"], baseURL: STAGING_BASE_URL },
    dependencies: ["setup"],
  },
  {
    name: "staging-live",
    testMatch: /live\.spec\.ts/,
    use: { ...devices["Desktop Chrome"], baseURL: STAGING_BASE_URL },
    dependencies: ["setup"],
  },
];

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
  projects: [...commonProjects, ...localProjects, ...stagingProjects],
  // Staging runs target the deployed app, so no local dev server.
  webServer: isStagingRun
    ? undefined
    : {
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
