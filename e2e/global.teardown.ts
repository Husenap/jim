import { test as teardown } from "@playwright/test";
import { TEST_USERS } from "./helpers/env";
import { deleteTestUser } from "./helpers/test-users";

// Deletes the throwaway Clerk users created by global.setup.ts. Runs after
// every project that depends on `setup`. `deleteTestUser` refuses to delete
// any account not marked `privateMetadata.e2eTestUser`, and deleting a user
// fires the Clerk `user.deleted` webhook, which removes the Convex record
// (when the user exists — `deleteFromClerk` is not idempotent, so this is
// best-effort cleanup, not a guarantee).
teardown("delete E2E test users", async () => {
  await deleteTestUser(TEST_USERS.owner);
  await deleteTestUser(TEST_USERS.spectator);
});
