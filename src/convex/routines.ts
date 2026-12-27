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

    return user.edge("routines").map(async (routine) => ({
      ...routine,
      exercises: (
        await ctx.table("exercises").getMany(routine.exercises)
      ).filter((e) => e !== null),
    }));
  },
});

async function assertUsableExercises(
  ctx: MutationCtx,
  userId: Id<"users">,
  exercises: Id<"exercises">[],
  exercisesData: unknown[],
) {
  if (exercises.length !== exercisesData.length) {
    throw new Error(
      `exercisesData length (${exercisesData.length}) must match exercises length (${exercises.length})`,
    );
  }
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

export const create = mutation({
  args: {
    name: v.string(),
    exercises: v.array(v.id("exercises")),
    exercisesData: v.array(RoutineExerciseDataValidator),
  },
  handler: async (ctx, { name, exercises, exercisesData }) => {
    const user = await getCurrentUserOrThrow(ctx);
    await assertUsableExercises(ctx, user._id, exercises, exercisesData);
    return await ctx.table("routines").insert({
      name,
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
    const user = await getCurrentUserOrThrow(ctx);
    const routine = await ctx.table("routines").getX(routineId);
    if (routine.ownerId !== user._id) {
      throw new Error("You're not the owner of this routine!");
    }
    await assertUsableExercises(ctx, user._id, exercises, exercisesData);

    await routine.patch({
      name,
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
    if (routine.ownerId === user._id) {
      await routine.delete();
    }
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
      ...routine,
      exercises: (await ctx.table("exercises").getMany(routine.exercises))
        .filter((e) => e !== null)
        .map((e) => e.doc()),
    };
  },
});
