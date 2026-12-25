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

/** Throwaway users on the shared dev Clerk instance (+clerk_test: no email). */
export const TEST_USERS = {
  owner: {
    email: process.env.E2E_OWNER_EMAIL ?? "e2e-owner+clerk_test@example.com",
    username: "e2e-owner",
    firstName: "E2E",
    lastName: "Owner",
  },
  spectator: {
    email:
      process.env.E2E_SPECTATOR_EMAIL ?? "e2e-spectator+clerk_test@example.com",
    username: "e2e-spectator",
    firstName: "E2E",
    lastName: "Spectator",
  },
} satisfies Record<string, TestUser>;
