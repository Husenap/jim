import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ConvexHttpClient } from "convex/browser";
import { api } from "../../src/convex/_generated/api";
import { loadEnv } from "./env";

/** Parse `CONVEX_DEPLOYMENT` from `.env.local` (value has a trailing comment). */
function deploymentName(): string | undefined {
  try {
    const line = readFileSync(join(process.cwd(), ".env.local"), "utf8")
      .split("\n")
      .find((l) => l.startsWith("CONVEX_DEPLOYMENT="));
    return line?.split("#")[0].split("=")[1]?.trim();
  } catch {
    return undefined;
  }
}

/**
 * Run `internal.users.purgeTestUserData` via the Convex CLI. Internal
 * functions are not callable over HTTP, but `convex run` can invoke
 * them. Falls back to `--push` (deploys the function first) if the
 * deployed code predates the purge mutation. Best-effort: logs and
 * returns false instead of throwing so setup/teardown can still
 * delete the Clerk user.
 */
/** Run an internal mutation by name via the Convex CLI (`--push` fallback if not yet deployed). */
function runInternalMutation(name: string, username: string): boolean {
  const deployment = deploymentName();
  const env = {
    ...process.env,
    ...(deployment ? { CONVEX_DEPLOYMENT: deployment } : {}),
  };
  const cli = join(process.cwd(), "node_modules", ".bin", "convex");
  const args = ["run", name, JSON.stringify({ username })];
  for (const extra of [[], ["--push"]]) {
    try {
      execFileSync(cli, [...extra, ...args], {
        env,
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 120_000,
      });
      return true;
    } catch (error) {
      if (extra.length === 0) {
        // Function may not be deployed yet; retry with --push.
        continue;
      }
      console.warn(
        `${name}(${username}) failed:`,
        error instanceof Error ? error.message : error,
      );
      return false;
    }
  }
  return false;
}

export function purgeTestUserData(username: string): boolean {
  return runInternalMutation("internal.users.purgeTestUserData", username);
}

/**
 * Wipe a test user's data (but keep the user record) so the next
 * `signInAs` starts clean regardless of what a previous test left
 * behind. Throws on failure: silently continuing would reintroduce
 * exactly the cross-test coupling this exists to remove.
 */
export function resetTestUserData(username: string): void {
  if (!runInternalMutation("internal.users.resetTestUserData", username)) {
    throw new Error(
      `resetTestUserData(${username}) failed; refusing to run against stale state`,
    );
  }
}

/** Wait until `users.byUsername` returns null (webhook/user deletion landed). */
export async function waitForConvexUserGone(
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
      if (!(await client.query(api.users.byUsername, { username }))) return;
    } catch {
      // Keep polling while Convex is briefly unreachable.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Convex user ${username} still present after ${timeoutMs}ms`);
}
