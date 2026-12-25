import { createClerkClient } from "@clerk/backend";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../src/convex/_generated/api";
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
  return client.users.createUser({
    emailAddress: [user.email],
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    skipPasswordRequirement: true,
    privateMetadata: { e2eTestUser: true },
  });
}

/** Delete a test user if (and only if) it is marked as an E2E test user. */
export async function deleteTestUser(user: TestUser): Promise<boolean> {
  const client = clerkClient();
  const { data } = await client.users.getUserList({
    emailAddress: [user.email],
  });
  const existing = data[0];
  if (!existing) return false;
  if (existing.privateMetadata?.e2eTestUser !== true) {
    throw new Error(
      `Refusing to delete ${user.email}: not marked as an E2E test user`,
    );
  }
  await client.users.deleteUser(existing.id);
  return true;
}

/**
 * Wait until the Clerk webhook has created the Convex user record.
 * `users.byUsername` has no auth check, so an anonymous HTTP client works.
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
