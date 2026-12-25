import { createClerkClient } from "@clerk/backend";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../src/convex/_generated/api";
import { purgeTestUserData } from "./convex-purge";
import { loadEnv, type TestUser } from "./env";

function clerkClient() {
  loadEnv();
  const secretKey = process.env.CLERK_SECRET_KEY;
  if (!secretKey) throw new Error("CLERK_SECRET_KEY is not set");
  return createClerkClient({ secretKey });
}

/**
 * Idempotently ensure a throwaway test user exists in the shared dev
 * Clerk instance. A username and names are mandatory: `upsertFromClerk`
 * stores `data.username` verbatim and falls back to it for the display
 * name, so a user without one breaks profiles/search.
 */
export async function ensureTestUser(user: TestUser) {
  const client = clerkClient();
  const { data } = await client.users.getUserList({
    emailAddress: [user.email],
  });
  if (data.length > 0) {
    const existing = data[0];
    if (existing.privateMetadata?.e2eTestUser !== true) {
      throw new Error(
        `${user.email} exists but is not marked as an E2E test user`,
      );
    }
    return existing;
  }
  // Collision guard: the stable per-machine username must not belong
  // to a different account. Regenerating `.e2e-host-id` picks a new
  // pair on the next run.
  const { data: byName } = await client.users.getUserList({
    username: [user.username],
  });
  if (byName.some((u) => u.username === user.username)) {
    throw new Error(
      `Username ${user.username} is taken by another account; delete .e2e-host-id and re-run`,
    );
  }
  return client.users.createUser({
    emailAddress: [user.email],
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    skipPasswordRequirement: true,
    privateMetadata: { e2eTestUser: true },
  });
}

/**
 * Delete E2E-marked users left behind by older ID schemes or idle
 * other-machine pairs. Only users older than `maxAgeMs` are removed,
 * and the current machine's pair is excluded by username, so a live
 * pair is never touched. Best-effort: a failure here must not block
 * setup.
 */
export async function sweepStaleE2EUsers(
  currentUsernames: string[],
  maxAgeMs = 60 * 60 * 1000,
): Promise<void> {
  try {
    const client = clerkClient();
    const { data } = await client.users.getUserList({
      username: ["e2e-owner-", "e2e-spectator-"],
      limit: 100,
    });
    const cutoff = Date.now() - maxAgeMs;
    for (const user of data) {
      if (!user.username || currentUsernames.includes(user.username)) continue;
      if (user.privateMetadata?.e2eTestUser !== true) continue;
      if (user.createdAt > cutoff) continue;
      purgeTestUserData(user.username);
      await client.users.deleteUser(user.id).catch(() => {});
    }
  } catch (error) {
    console.warn("sweepStaleE2EUsers failed (continuing):", error);
  }
}

/**
 * Wait until the Clerk webhook has created the Convex user record
 * (returns immediately if the stable per-machine user already has
 * one from a previous run). `users.byUsername` has no auth check, so
 * an anonymous HTTP client works.
 */
export async function waitForConvexUser(
  username: string,
  timeoutMs = 30_000,
): Promise<void> {
  loadEnv();
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) throw new Error("NEXT_PUBLIC_CONVEX_URL is not set");
  const client = new ConvexHttpClient(url);
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const user = await client.query(api.users.byUsername, { username });
      if (user) return;
    } catch {
      // Convex may briefly be unreachable during push; keep polling.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(
    `Convex user ${username} did not appear within ${timeoutMs}ms`,
  );
}
