import { mutation, query } from "@/convex/functions";
import { RoutineExerciseDataValidator } from "@/convex/schema";
import { Id } from "@/convex/_generated/dataModel";
import { MutationCtx } from "@/convex/types";
import { getCurrentUser, getCurrentUserOrThrow } from "@/convex/users";
import { v } from "convex/values";

export const custom = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];

    const routines = await user.edge("routines");
    return Promise.all(
      routines.map(async (routine) => ({
        ...routine.doc(),
        exercises: (await ctx.table("exercises").getMany(routine.exercises))
          .filter((e) => e !== null)
          .map((e) => e.doc()),
      })),
    );
  },
});

async function assertUsableExercises(
  ctx: MutationCtx,
  userId: Id<"users">,
  exercises: Id<"exercises">[],
  exercisesData: unknown[],
) {
  // The exercises/exercisesData length check lives in the handlers, before
  // any DB read; this helper only does the DB-dependent half.
  for (const exerciseId of exercises) {
    const exercise = await ctx.table("exercises").get(exerciseId);
    if (!exercise) {
      throw new Error(`Exercise ${exerciseId} does not exist`);
    }
    if (exercise.ownerId !== undefined && exercise.ownerId !== userId) {
      throw new Error("You're not the owner of this exercise!");
    }
  }
}

// Pure parameter check: superset groups are integer indices; the
// ring palette wraps integers modulo 5 (so negatives alias to other
// groups) and a fractional index misses the lookup entirely.
function assertValidSupersets(exercisesData: { superset?: number }[]) {
  for (const { superset } of exercisesData) {
    if (
      superset !== undefined &&
      (!Number.isInteger(superset) || superset < 0)
    ) {
      throw new Error("superset must be a non-negative integer");
    }
  }
}

export const create = mutation({
  args: {
    name: v.string(),
    exercises: v.array(v.id("exercises")),
    exercisesData: v.array(RoutineExerciseDataValidator),
  },
  handler: async (ctx, { name, exercises, exercisesData }) => {
    // Pure parameter checks before any DB read (including auth); the
    // exercise-existence/ownership half still needs the DB.
    const trimmedName = name.trim();
    if (trimmedName === "") {
      throw new Error("Routine name must not be empty");
    }
    if (exercises.length !== exercisesData.length) {
      throw new Error(
        `exercisesData length (${exercisesData.length}) must match exercises length (${exercises.length})`,
      );
    }
    assertValidSupersets(exercisesData);
    const user = await getCurrentUserOrThrow(ctx);
    await assertUsableExercises(ctx, user._id, exercises, exercisesData);
    return await ctx.table("routines").insert({
      name: trimmedName,
      exercises,
      exercisesData,
      ownerId: user._id,
    });
  },
});

export const update = mutation({
  args: {
    routineId: v.id("routines"),
    name: v.string(),
    exercises: v.array(v.id("exercises")),
    exercisesData: v.array(RoutineExerciseDataValidator),
  },
  handler: async (ctx, { routineId, name, exercises, exercisesData }) => {
    // Pure parameter checks before any DB read (including auth).
    const trimmedName = name.trim();
    if (trimmedName === "") {
      throw new Error("Routine name must not be empty");
    }
    if (exercises.length !== exercisesData.length) {
      throw new Error(
        `exercisesData length (${exercisesData.length}) must match exercises length (${exercises.length})`,
      );
    }
    assertValidSupersets(exercisesData);
    const user = await getCurrentUserOrThrow(ctx);
    const routine = await ctx.table("routines").getX(routineId);
    if (routine.ownerId !== user._id) {
      throw new Error("You're not the owner of this routine!");
    }
    await assertUsableExercises(ctx, user._id, exercises, exercisesData);

    await routine.patch({
      name: trimmedName,
      exercises,
      exercisesData,
    });
  },
});

export const remove = mutation({
  args: {
    id: v.id("routines"),
  },
  handler: async (ctx, { id }) => {
    const user = await getCurrentUserOrThrow(ctx);
    const routine = await ctx.table("routines").getX(id);
    if (routine.ownerId !== user._id) {
      throw new Error("You're not the owner of this routine!");
    }
    await routine.delete();
  },
});

export const get = query({
  args: {
    routineId: v.id("routines"),
  },
  handler: async (ctx, { routineId }) => {
    const user = await getCurrentUserOrThrow(ctx);
    const routine = await ctx.table("routines").getX(routineId);
    if (routine.ownerId !== user._id) {
      throw new Error("You're not the owner of this routine!");
    }
    return {
      ...routine.doc(),
      exercises: (await ctx.table("exercises").getMany(routine.exercises))
        .filter((e) => e !== null)
        .map((e) => e.doc()),
    };
  },
});
