import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/** Parse `CONVEX_DEPLOYMENT` (value may have a trailing comment). */
function deploymentName(): string | undefined {
  if (process.env.CONVEX_DEPLOYMENT) {
    return process.env.CONVEX_DEPLOYMENT.split("#")[0]?.trim();
  }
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
 * Run an internal mutation by name via the Convex CLI. Internal
 * functions are not callable over HTTP, but `convex run` can invoke
 * them. Falls back to `--push` (deploys the function first) if the
 * deployed code predates the mutation. Best-effort: logs and returns
 * false instead of throwing.
 */
function runInternalMutation(name: string, username: string): boolean {
  const deployment = deploymentName();
  const env = {
    ...process.env,
    ...(deployment ? { CONVEX_DEPLOYMENT: deployment } : {}),
  };
  const cli = join(process.cwd(), "node_modules", ".bin", "convex");
  for (const extra of [[], ["--push"]]) {
    const args = ["run", ...extra, name, JSON.stringify({ username })];
    try {
      const stdout = execFileSync(cli, args, {
        env,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
        timeout: 120_000,
      });
      // Exit code 0 is not enough: the handler returns false for
      // non-E2E or unknown usernames, and that must read as failure.
      try {
        if (JSON.parse(stdout.trim()) === false) return false;
      } catch {
        // Non-JSON stdout: trust the exit code.
      }
      return true;
    } catch (error) {
      // Only retry with --push when the function genuinely is not
      // deployed yet; pushing on auth/transient errors would deploy
      // uncommitted local code to the shared deployment.
      const stderr = String(
        (error as { stderr?: Buffer | string })?.stderr ?? "",
      );
      if (extra.length === 0 && /not found|does not exist/i.test(stderr)) {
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

/** Purge a test user's data and delete the user record (best-effort). */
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
