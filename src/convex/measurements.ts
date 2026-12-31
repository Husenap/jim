import { query } from "@/convex/functions";
import { getCurrentUserOrThrow } from "@/convex/users";

/** Cap on the number of finished workouts any measurements query
 * considers. Histories longer than this (roughly daily training for
 * ~3 years) keep only the most recent workouts; consumers are charts
 * and aggregates, so truncation loses old history, not correctness. */
export const MAX_MEASUREMENT_WORKOUTS = 1000;

export const dates = query({
  args: {},
  handler: async (ctx, {}) => {
    const user = await getCurrentUserOrThrow(ctx);
    const workouts = await user.edgeX("workouts").docs();
    return workouts
      .sort((a, b) => b.startTime - a.startTime)
      .slice(0, MAX_MEASUREMENT_WORKOUTS)
      .map((w) => w.startTime);
  },
});

export const bodyweight = query({
  args: {},
  handler: async (ctx, {}) => {
    const user = await getCurrentUserOrThrow(ctx);
    const workouts = await user.edgeX("workouts").docs();
    return workouts
      .sort((a, b) => b.startTime - a.startTime)
      .slice(0, MAX_MEASUREMENT_WORKOUTS)
      .map((w) => ({
        date: w.startTime,
        bodyweight: w.bodyweight,
      }));
  },
});

export const setsPerMuscle = query({
  args: {},
  handler: async (ctx, {}) => {
    const user = await getCurrentUserOrThrow(ctx);
    const workouts = (await user.edgeX("workouts").docs())
      .sort((a, b) => b.startTime - a.startTime)
      .slice(0, MAX_MEASUREMENT_WORKOUTS);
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
