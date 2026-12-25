import { clerk } from "@clerk/testing/playwright";
import type { Page } from "@playwright/test";
import { resetTestUserData } from "./convex-purge";
import type { TestUser } from "./env";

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
  await page.goto("/");
  await clerk.signIn({ page, emailAddress: user.email });
}
