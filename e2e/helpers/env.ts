import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Loads `.env.local` into `process.env` for Node-side test code (global
 * setup / teardown / helpers). Next.js loads it itself for the dev
 * server; Playwright workers do not. Never overwrites existing vars.
 */
export function loadEnv(): void {
  let contents: string;
  try {
    contents = readFileSync(join(process.cwd(), ".env.local"), "utf8");
  } catch {
    return; // CI provides these via the runner environment instead.
  }
  for (const line of contents.split("\n")) {
    const match = /^([A-Z_][A-Z0-9_]*)=(.*)$/.exec(line.trim());
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] === undefined) {
      process.env[key] = rawValue.replace(/^["']|["']$/g, "");
    }
  }
  // @clerk/testing expects CLERK_PUBLISHABLE_KEY; the app uses the
  // NEXT_PUBLIC_ variant.
  if (
    process.env.CLERK_PUBLISHABLE_KEY === undefined &&
    process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY
  ) {
    process.env.CLERK_PUBLISHABLE_KEY =
      process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  }
}

export interface TestUser {
  email: string;
  username: string;
  firstName: string;
  lastName: string;
}

/**
 * Throwaway users on the shared dev Clerk instance (+clerk_test: no email).
 * Usernames/emails carry the stable per-machine `E2E_HOST_ID` suffix
 * (a short UUID-derived hex string stored in `.e2e-host-id` by
 * `playwright.config.ts`), so this
 * machine always reuses the same pair; display names stay fixed. An
 * explicit `E2E_*_EMAIL` override wins, with the username derived from
 * its local part (before `+`) to match the Clerk account created in
 * `global.setup.ts`. Overrides must keep the `e2e-owner-` /
 * `e2e-spectator-` prefix: the Convex purge/reset mutations refuse
 * other usernames.
 */
function makeUser(
  role: "owner" | "spectator",
  emailOverride: string | undefined,
): TestUser {
  const suffix = process.env.E2E_HOST_ID ? `-${process.env.E2E_HOST_ID}` : "";
  const base = `e2e-${role}${suffix}`;
  const email = emailOverride ?? `${base}+clerk_test@example.com`;
  return {
    email,
    username: email.split("@")[0]?.split("+")[0] ?? base,
    firstName: "E2E",
    lastName: role === "owner" ? "Owner" : "Spectator",
  };
}

export const TEST_USERS = {
  owner: makeUser("owner", process.env.E2E_OWNER_EMAIL),
  spectator: makeUser("spectator", process.env.E2E_SPECTATOR_EMAIL),
} satisfies Record<string, TestUser>;
