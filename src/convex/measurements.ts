import { query } from "@/convex/functions";
import type { Id } from "@/convex/_generated/dataModel";
import { getCurrentUserOrThrow } from "@/convex/users";
import type { QueryCtx } from "@/convex/types";

/** Cap on the number of finished workouts any measurements query
 * considers. Histories longer than this (roughly daily training for
 * ~3 years) keep only the most recent workouts; consumers are charts
 * and aggregates, so truncation loses old history, not correctness. */
export const MAX_MEASUREMENT_WORKOUTS = 1000;

// Bounded read: the `by_user_start_time` index (userId, then startTime,
// traversed descending via `.order("desc")`) lets the server stop after
// the cap instead of loading every workout doc and slicing in the
// handler. The edge read cannot
// do this: edge `.order()` orders by edge `_creationTime`, and
// `.order("desc", "by_start_time")` replaces the userId index range
// with a global scan.
async function recentWorkouts(ctx: QueryCtx, userId: Id<"users">) {
  return await ctx
    .table("workouts", "by_user_start_time", (q) => q.eq("userId", userId))
    .order("desc")
    .take(MAX_MEASUREMENT_WORKOUTS)
    .docs();
}

export const dates = query({
  args: {},
  handler: async (ctx, {}) => {
    const user = await getCurrentUserOrThrow(ctx);
    const workouts = await recentWorkouts(ctx, user._id);
    return workouts.map((w) => w.startTime);
  },
});

export const bodyweight = query({
  args: {},
  handler: async (ctx, {}) => {
    const user = await getCurrentUserOrThrow(ctx);
    const workouts = await recentWorkouts(ctx, user._id);
    return workouts.map((w) => ({
      date: w.startTime,
      bodyweight: w.bodyweight,
    }));
  },
});

export const setsPerMuscle = query({
  args: {},
  handler: async (ctx, {}) => {
    const user = await getCurrentUserOrThrow(ctx);
    const workouts = await recentWorkouts(ctx, user._id);
    return Promise.all(
      workouts.map(async (w) => ({
        date: w.startTime,
        exercises: (
          await Promise.all(
            w.exercises.map(async (e) => {
              // Non-throwing get: a missing immutableExercises doc
              // (e.g. after a purge) skips that exercise instead of
              // failing the whole query.
              const immutable = await ctx
                .table("immutableExercises")
                .get(e.exercise);
              if (!immutable) return null;
              return {
                muscleGroups: immutable.exercise.muscleGroups,
                numSets: e.sets.length,
              };
            }),
          )
        ).filter((e) => e !== null),
      })),
    );
  },
});
