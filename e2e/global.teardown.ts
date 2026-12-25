import { test as teardown } from "@playwright/test";
import { resetTestUserData } from "./helpers/convex-purge";
import { TEST_USERS } from "./helpers/env";

// Leaves the stable per-machine Clerk accounts in place for the next
// run (setup reuses them via `ensureTestUser`) and only wipes their
// Convex data, so a finished run leaves no workouts/routines/follows
// behind. `resetTestUserData` keeps the user record itself.
teardown("reset E2E test user data", async () => {
  for (const user of [TEST_USERS.owner, TEST_USERS.spectator]) {
    resetTestUserData(user.username);
  }
});
