import { internalMutation } from "@/convex/_generated/server";
import { makeMigration } from "convex-helpers/server/migrations";

const migration = makeMigration(internalMutation, {
  migrationTable: "migrations",
});

// Nothing runs these on deploy: migrations are stateful and resumable,
// so run them manually from the CLI or dashboard. Dry-run first, then
// run for real (a completed migration no-ops on re-run):
//   pnpm exec convex run migrations:addEndTimeToWorkouts '{fn: "migrations:addEndTimeToWorkouts", dryRun: true}'
//   pnpm exec convex run migrations:addEndTimeToWorkouts '{fn: "migrations:addEndTimeToWorkouts"}'

export const addEndTimeToWorkouts = migration({
  table: "workouts",
  // Backfills legacy workouts written before `endTime` existed. The
  // real end time was never recorded for those, so `_creationTime`
  // is the only available approximation; the guard makes re-runs
  // (and dry runs over already-migrated rows) leave real end times
  // untouched.
  migrateOne: async (_, workout) => {
    if (typeof workout.endTime === "number") return;
    return { endTime: workout._creationTime };
  },
});
