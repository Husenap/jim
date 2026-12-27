import { clerk } from "@clerk/testing/playwright";
import type { Page } from "@playwright/test";
import { installAssetCache } from "./asset-cache";
import { installConsoleNoiseFilter } from "./browser-noise";
import { resetTestUserData } from "./convex-purge";
import { suppressClerkTeardownNoise } from "./clerk-noise";
import type { TestUser } from "./env";

// Drop the teardown-race warnings from Clerk's FAPI interceptor;
// see clerk-noise.ts. Every spec that signs in imports this module.
suppressClerkTeardownNoise();

/**
 * Sign in fresh for this test, after wiping this user's Convex data
 * (workouts, routines, custom exercises, sick leaves, comments, and
 * follow edges). This is the isolation guarantee: a test never
 * depends on what a previous test — passed or failed — left behind.
 * The `storageState` saved by the setup project expires mid-run
 * (Clerk session tokens are short-lived and do not refresh from a
 * restored state), so every authenticated test signs in itself
 * instead of relying on saved state.
 */
export async function signInAs(page: Page, user: TestUser): Promise<void> {
  resetTestUserData(user.username);
  // Before the first navigation, so the sign-in page's JS/CSS/fonts
  // can be served from the cross-test asset cache (see asset-cache.ts)
  // and known-benign console noise is filtered (see browser-noise.ts).
  await installAssetCache(page);
  await installConsoleNoiseFilter(page);
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: user.email });
}
