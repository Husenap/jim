import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { mutation, query } from "@/convex/functions";
import { createOrTake, removeOrReturn } from "@/convex/immutableExercises";
import { sendNotification } from "@/convex/notifications";
import { SetTypeValidator } from "@/convex/schema";
import { Ent, MutationCtx, QueryCtx } from "@/convex/types";
import { assertValidBodyweight } from "@/convex/validation";
import { getCurrentUser, getCurrentUserOrThrow } from "@/convex/users";
import { NOT_AUTHORIZED_MESSAGE } from "@/utils/live-load-error";
import { updateSetData } from "@/utils/workout/sets";
import { v } from "convex/values";

function requireIndex(index: number, length: number, label: string) {
  if (!Number.isInteger(index) || index < 0 || index >= length) {
    throw new Error(`${label} ${index} out of range`);
  }
}

/** Pure parameter check (integer-ness) that can run before any DB read;
 * the range half of `requireIndex` still needs the fetched document. */
function requireInteger(index: number, label: string) {
  if (!Number.isInteger(index)) {
    throw new Error(`${label} ${index} must be an integer`);
  }
}

/** An exercise may be used only if it is builtin or owned by the caller. */
async function assertExerciseUsable(
  ctx: MutationCtx,
  userId: Id<"users">,
  exerciseId: Id<"exercises">,
) {
  const exercise = await ctx.table("exercises").get(exerciseId);
  if (!exercise) {
    throw new Error(`Exercise ${exerciseId} does not exist`);
  }
  if (exercise.ownerId !== undefined && exercise.ownerId !== userId) {
    throw new Error("You're not the owner of this exercise!");
  }
}

export const create = mutation({
  args: { id: v.optional(v.id("routines")) },
  handler: async (ctx, { id }) => {
    const user = await getCurrentUserOrThrow(ctx);

    const activeWorkout = await ctx.runQuery(api.activeWorkouts.current, {});
    if (activeWorkout) {
      throw new Error("User already has active workout!");
    }

    let exercises: {
      exercise: Id<"immutableExercises">;
      superset?: number;
    }[] = [];

    let title = "Workout";

    if (id) {
      const routine = await ctx.table("routines").getX(id);
      if (routine.ownerId !== user._id) {
        throw new Error("You're not the owner of this routine!");
      }
      // Routines seeded before the routines.create/update checks (or via
      // any other path) may embed foreign/deleted exercises: re-assert
      // usability before snapshotting. `exercisesData` only carries the
      // superset per exercise, so a missing/shorter array (legacy rows)
      // just means "no superset" for the missing entries — pad it instead
      // of refusing to start; a longer array's extra entries have no
      // exercise to attach to and are truncated. The stored routine is
      // left untouched.
      for (const exerciseId of routine.exercises) {
        await assertExerciseUsable(ctx, user._id, exerciseId);
      }
      title = routine.name;
      const exercisesData = routine.exercises.map(
        (_, i) => routine.exercisesData?.[i] ?? {},
      );
      // Sequential: a routine may list the same exercise twice, and
      // concurrent createOrTake calls would both read the same refCount.
      exercises = [];
      for (const [i, re] of routine.exercises.entries()) {
        exercises.push({
          exercise: await createOrTake(ctx, re),
          superset: exercisesData[i].superset,
        });
      }
    }

    const newActiveWorkout = await ctx.table("activeWorkouts").insert({
      title,
      userId: user._id,
      bodyweight: user.bodyweight,
      exercises: exercises.map(({ exercise, superset }) => ({
        exercise,
        superset,
        sets: [
          {
            type: "normal",
            done: false,
          },
        ],
      })),
    });

    const subscriptions = (await user.edgeX("followers")).flatMap((follower) =>
      follower.pushSubscriptions.map((s) => ({ ...s, userId: follower._id })),
    );
    await sendNotification(ctx, subscriptions, {
      title: "Jim",
      body: `${user.name} just started a workout!`,
      icon: user.imageURL,
      path: `/workout/live/${newActiveWorkout}`,
    });

    return newActiveWorkout;
  },
});

export const remove = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await user.edgeX("activeWorkout");
    // Sequential: removeOrReturn reads then patches refCount, so
    // concurrent calls for a duplicated exercise would both patch
    // the same N-1 and leak one count.
    for (const e of activeWorkout.exercises) {
      await removeOrReturn(ctx, e.exercise);
    }
    await ctx.table("activeWorkouts").getX(activeWorkout._id).delete();
  },
});

/** Live reads are visible to the owner and their followers only. */
async function assertCanViewActiveWorkout(
  ctx: QueryCtx,
  activeWorkout: { userId: Id<"users"> },
) {
  const user = await getCurrentUser(ctx);
  if (!user) {
    throw new Error(NOT_AUTHORIZED_MESSAGE);
  }
  if (user._id === activeWorkout.userId) {
    return user;
  }
  const owner = await ctx.table("users").getX(activeWorkout.userId);
  if (await owner.edge("followers").has(user._id)) {
    return user;
  }
  throw new Error(NOT_AUTHORIZED_MESSAGE);
}

export const get = query({
  args: { id: v.id("activeWorkouts") },
  handler: async (ctx, { id }) => {
    const activeWorkout = await ctx.table("activeWorkouts").get(id);
    if (!activeWorkout) return null;
    await assertCanViewActiveWorkout(ctx, activeWorkout);
    return activeWorkout.doc();
  },
});

export const exercises = query({
  args: { id: v.id("activeWorkouts") },
  handler: async (ctx, { id }) => {
    const activeWorkout = await ctx.table("activeWorkouts").get(id);
    if (!activeWorkout) return [];

    const viewer = await assertCanViewActiveWorkout(ctx, activeWorkout);
    const isOwner = viewer?._id === activeWorkout.userId;

    return await Promise.all(
      activeWorkout.exercises.map(async (e) => ({
        sets: e.sets,
        note: e.note,
        superset: e.superset,
        exercise: (await ctx.table("immutableExercises").getX(e.exercise))
          .exercise,
        // Previous sets are the owner's history: only the owner sees them.
        previous: isOwner
          ? ((o) => ({ sets: o?.sets, note: o?.note }))(
              await ctx
                .table("pastExerciseSets", "by_user_exercise", (q) =>
                  q
                    .eq("userId", activeWorkout.userId)
                    .eq("exercise", e.exercise),
                )
                .first(),
            )
          : { sets: undefined, note: undefined },
      })),
    );
  },
});

export const current = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return null;
    return await user.edge("activeWorkout").doc();
  },
});

export const followees = query({
  args: {},
  handler: async (ctx) => {
    const user = await getCurrentUser(ctx);
    if (!user) return [];
    const followees = user.edgeX("followees");
    return await followees
      .map(async (u) => ({
        user: u.doc(),
        activeWorkout: await u.edge("activeWorkout").doc(),
      }))
      .filter(
        (
          aw,
        ): aw is {
          user: typeof aw.user;
          activeWorkout: NonNullable<typeof aw.activeWorkout>;
        } => aw.activeWorkout !== null,
      );
  },
});

export const updateNote = mutation({
  args: {
    id: v.id("activeWorkouts"),
    exerciseIndex: v.number(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, { id, exerciseIndex, note }) => {
    requireInteger(exerciseIndex, "exerciseIndex");
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await ctx.table("activeWorkouts").getX(id);
    if (activeWorkout.userId !== user._id)
      throw new Error("You're not the owner!");
    requireIndex(
      exerciseIndex,
      activeWorkout.exercises.length,
      "exerciseIndex",
    );

    activeWorkout.exercises[exerciseIndex].note = note;

    await activeWorkout.patch(activeWorkout);
  },
});

function removeSupersetIfSingle(
  activeWorkout: Ent<"activeWorkouts">,
  superset?: number,
) {
  const count = activeWorkout.exercises.reduce(
    (acc, e) => acc + (e.superset === superset ? 1 : 0),
    0,
  );
  if (count === 1) {
    for (let i = 0; i < activeWorkout.exercises.length; i++) {
      if (activeWorkout.exercises[i].superset === superset) {
        activeWorkout.exercises[i].superset = undefined;
      }
    }
  }
}

export const updateSuperset = mutation({
  args: {
    id: v.id("activeWorkouts"),
    exerciseIndex: v.number(),
    withIndex: v.optional(v.number()),
  },
  handler: async (ctx, { id, exerciseIndex, withIndex }) => {
    requireInteger(exerciseIndex, "exerciseIndex");
    if (withIndex !== undefined) requireInteger(withIndex, "withIndex");
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await ctx.table("activeWorkouts").getX(id);
    if (activeWorkout.userId !== user._id)
      throw new Error("You're not the owner!");
    requireIndex(
      exerciseIndex,
      activeWorkout.exercises.length,
      "exerciseIndex",
    );
    if (withIndex !== undefined) {
      requireIndex(withIndex, activeWorkout.exercises.length, "withIndex");
    }

    if (withIndex !== undefined) {
      // The UI never offers these: the drawer excludes self, and a
      // supersetted exercise only offers "Remove from Superset".
      if (exerciseIndex === withIndex) return;
      if (activeWorkout.exercises[exerciseIndex].superset !== undefined) return;
      if (activeWorkout.exercises[withIndex].superset === undefined) {
        const newSupersetIndex =
          Math.max(...activeWorkout.exercises.map((e) => e.superset ?? -1)) + 1;
        activeWorkout.exercises[exerciseIndex].superset = newSupersetIndex;
        activeWorkout.exercises[withIndex].superset = newSupersetIndex;
      } else {
        activeWorkout.exercises[exerciseIndex].superset =
          activeWorkout.exercises[withIndex].superset;
      }
    } else {
      const superset = activeWorkout.exercises[exerciseIndex].superset;
      activeWorkout.exercises[exerciseIndex].superset = undefined;
      removeSupersetIfSingle(activeWorkout, superset);
    }

    await activeWorkout.patch(activeWorkout);
  },
});

export const updateSet = mutation({
  args: {
    id: v.id("activeWorkouts"),
    exerciseIndex: v.number(),
    setIndex: v.number(),
    setData: v.object({
      type: v.optional(SetTypeValidator),
      // `null` explicitly clears a stored value; `undefined` (omitted)
      // leaves it unchanged.
      reps: v.optional(v.union(v.number(), v.null())),
      weight: v.optional(v.union(v.number(), v.null())),
      done: v.optional(v.boolean()),
    }),
  },
  handler: async (ctx, { id, exerciseIndex, setIndex, setData }) => {
    requireInteger(exerciseIndex, "exerciseIndex");
    requireInteger(setIndex, "setIndex");
    // Pure parameter validation before any DB read: the live inputs
    // cannot type a negative (numberOnly strips `-`) and parseInt
    // yields integers, so these guards only bind direct callers.
    // Non-finite values are skipped here: updateSetData drops them
    // from the patch, preserving the stored value (same for both).
    if (
      typeof setData.reps === "number" &&
      Number.isFinite(setData.reps) &&
      (!Number.isInteger(setData.reps) || setData.reps < 0)
    ) {
      throw new Error("reps must be a non-negative integer");
    }
    if (
      typeof setData.weight === "number" &&
      Number.isFinite(setData.weight) &&
      setData.weight < 0
    ) {
      throw new Error("weight must be a non-negative number");
    }
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await ctx.table("activeWorkouts").getX(id);
    if (activeWorkout.userId !== user._id)
      throw new Error("You're not the owner!");
    requireIndex(
      exerciseIndex,
      activeWorkout.exercises.length,
      "exerciseIndex",
    );
    requireIndex(
      setIndex,
      activeWorkout.exercises[exerciseIndex].sets.length,
      "setIndex",
    );

    const sets = activeWorkout.exercises[exerciseIndex].sets;
    updateSetData(sets, setIndex, setData);

    await activeWorkout.patch(activeWorkout);
  },
});

export const addSet = mutation({
  args: {
    id: v.id("activeWorkouts"),
    exerciseIndex: v.number(),
  },
  handler: async (ctx, { id, exerciseIndex }) => {
    requireInteger(exerciseIndex, "exerciseIndex");
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await ctx.table("activeWorkouts").getX(id);
    if (activeWorkout.userId !== user._id)
      throw new Error("You're not the owner!");
    requireIndex(
      exerciseIndex,
      activeWorkout.exercises.length,
      "exerciseIndex",
    );

    activeWorkout.exercises[exerciseIndex].sets.push({
      type: "normal",
      done: false,
    });
    await activeWorkout.patch(activeWorkout);
  },
});

export const removeSet = mutation({
  args: {
    id: v.id("activeWorkouts"),
    exerciseIndex: v.number(),
    setIndex: v.number(),
  },
  handler: async (ctx, { id, exerciseIndex, setIndex }) => {
    requireInteger(exerciseIndex, "exerciseIndex");
    requireInteger(setIndex, "setIndex");
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await ctx.table("activeWorkouts").getX(id);
    if (activeWorkout.userId !== user._id)
      throw new Error("You're not the owner!");
    requireIndex(
      exerciseIndex,
      activeWorkout.exercises.length,
      "exerciseIndex",
    );
    requireIndex(
      setIndex,
      activeWorkout.exercises[exerciseIndex].sets.length,
      "setIndex",
    );

    activeWorkout.exercises[exerciseIndex].sets.splice(setIndex, 1);

    await activeWorkout.patch(activeWorkout);
  },
});

export const addExercise = mutation({
  args: {
    workoutId: v.id("activeWorkouts"),
    exerciseId: v.id("exercises"),
  },
  handler: async (ctx, { workoutId, exerciseId }) => {
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await ctx.table("activeWorkouts").getX(workoutId);
    if (activeWorkout.userId !== user._id)
      throw new Error("You're not the owner!");
    await assertExerciseUsable(ctx, user._id, exerciseId);

    const immutableExerciseId = await createOrTake(ctx, exerciseId);
    activeWorkout.exercises.push({
      exercise: immutableExerciseId,
      sets: [
        {
          type: "normal",
          done: false,
        },
      ],
    });
    await activeWorkout.patch(activeWorkout);
  },
});

export const removeExercise = mutation({
  args: {
    workoutId: v.id("activeWorkouts"),
    exerciseIndex: v.number(),
  },
  handler: async (ctx, { workoutId, exerciseIndex }) => {
    requireInteger(exerciseIndex, "exerciseIndex");
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await ctx.table("activeWorkouts").getX(workoutId);
    if (activeWorkout.userId !== user._id)
      throw new Error("You're not the owner!");
    requireIndex(
      exerciseIndex,
      activeWorkout.exercises.length,
      "exerciseIndex",
    );

    const [removedExercise] = activeWorkout.exercises.splice(exerciseIndex, 1);
    await removeOrReturn(ctx, removedExercise.exercise);

    if (removedExercise.superset !== undefined) {
      removeSupersetIfSingle(activeWorkout, removedExercise.superset);
    }

    await activeWorkout.patch(activeWorkout);
  },
});

export const replaceExercise = mutation({
  args: {
    workoutId: v.id("activeWorkouts"),
    exerciseIndex: v.number(),
    exerciseId: v.id("exercises"),
  },
  handler: async (ctx, { workoutId, exerciseIndex, exerciseId }) => {
    requireInteger(exerciseIndex, "exerciseIndex");
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await ctx.table("activeWorkouts").getX(workoutId);
    if (activeWorkout.userId !== user._id)
      throw new Error("You're not the owner!");
    requireIndex(
      exerciseIndex,
      activeWorkout.exercises.length,
      "exerciseIndex",
    );
    await assertExerciseUsable(ctx, user._id, exerciseId);

    // Take the new reference before releasing the old one: for identical
    // content this keeps the same immutable id (and its pastExerciseSets
    // history) alive while the refcount goes 1 -> 2 -> 1.
    const oldExerciseId = activeWorkout.exercises[exerciseIndex].exercise;
    const newExerciseId = await createOrTake(ctx, exerciseId);
    await removeOrReturn(ctx, oldExerciseId);
    activeWorkout.exercises[exerciseIndex].exercise = newExerciseId;

    await activeWorkout.patch(activeWorkout);
  },
});

export const setBodyweight = mutation({
  args: {
    workoutId: v.id("activeWorkouts"),
    bodyweight: v.optional(v.number()),
  },
  handler: async (ctx, { workoutId, bodyweight }) => {
    // Pure parameter validation before any DB read (including auth and
    // the ownership check below). undefined clears the stored value.
    assertValidBodyweight(bodyweight);
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await ctx.table("activeWorkouts").getX(workoutId);
    if (activeWorkout.userId !== user._id)
      throw new Error("You're not the owner!");
    await activeWorkout.patch({ bodyweight });
    await ctx.table("users").getX(user._id).patch({ bodyweight });
  },
});
