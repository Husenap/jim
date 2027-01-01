import { api } from "@/convex/_generated/api";
import { Doc, Id } from "@/convex/_generated/dataModel";
import { mutation, query } from "@/convex/functions";
import { removeOrReturn } from "@/convex/immutableExercises";
import { sendNotification } from "@/convex/notifications";
import { Ent, QueryCtx } from "@/convex/types";
import { getCurrentUser, getCurrentUserOrThrow } from "@/convex/users";
import {
  FunctionReturnType,
  paginationOptsValidator,
  PaginationResult,
} from "convex/server";
import { v } from "convex/values";

// Non-throwing lookups throughout: a finished workout whose
// `immutableExercises` doc, comment author, or liker is gone (refcount
// drift, a purge) still renders — the orphaned exercise/comment/liker
// is skipped instead of failing the whole `details` query or feed
// page. This is read-only output, so skipping cannot shift indices
// used by writes (unlike `activeWorkouts.exercises`, which stays
// throwing).
async function extractWorkoutData(ctx: QueryCtx, workout: Ent<"workouts">) {
  return {
    ...workout.doc(),
    exercises: (
      await Promise.all(
        workout.exercises.map(async (e) => {
          const immutable = await ctx
            .table("immutableExercises")
            .get(e.exercise);
          if (!immutable) return null;
          return { ...e, exercise: immutable.exercise };
        }),
      )
    ).filter((e) => e !== null),
    // Resolve likers by id with a non-throwing `get`: `edgeX().docs()`
    // throws on a dangling liker edge, unlike the legs above.
    likers: (
      await Promise.all(
        (await workout.edge("likers").ids()).map(async (id) => {
          const liker = await ctx.table("users").get(id);
          return liker?.doc() ?? null;
        }),
      )
    ).filter((l) => l !== null),
    comments: (
      await workout.edgeX("comments").map(async (comment) => {
        const author = await ctx.table("users").get(comment.authorId);
        if (!author) return null;
        return { ...comment, author: author.doc() };
      })
    ).filter((c) => c !== null),
  };
}

export const get = query({
  args: { userId: v.optional(v.id("users")) },
  handler: async (ctx, { userId }) => {
    if (!userId) return [];
    const user = await ctx.table("users").get(userId);
    // `null` for an explicit-but-missing user, so consumers can tell
    // "unknown user" apart from "user with no workouts" (`[]`).
    if (!user) return null;
    const workouts = await user.edge("workouts").order("desc").docs();
    return workouts;
  },
});

export const details = query({
  args: { workoutId: v.optional(v.id("workouts")) },
  handler: async (ctx, { workoutId }) => {
    if (!workoutId) return null;

    const workout = await ctx.table("workouts").get(workoutId);
    if (!workout) return null;

    const user = await ctx.table("users").get(workout.userId);
    if (!user) return null;

    return {
      workout: await extractWorkoutData(ctx, workout),
      user: user.doc(),
    };
  },
});
export type WorkoutDetailsType = NonNullable<
  FunctionReturnType<typeof api.workouts.details>
>;

export const create = mutation({
  args: {
    activeWorkoutId: v.id("activeWorkouts"),
    title: v.string(),
    description: v.optional(v.string()),
    startTime: v.number(),
    endTime: v.number(),
  },
  handler: async (
    ctx,
    { activeWorkoutId, title, description, startTime, endTime },
  ) => {
    // Pure parameter validation before any DB read. Then resolve the
    // caller explicitly: a missing identity/user row throws here
    // instead of falling through to the ownership check.
    if (title.trim() === "") {
      throw new Error("Workout title must not be empty");
    }
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime)) {
      throw new Error("startTime and endTime must be finite numbers");
    }
    if (endTime <= startTime) {
      throw new Error("endTime must be after startTime");
    }
    // Mirror the finish-workout DatePicker bounds (minValue 2020-01-01,
    // maxValue now), enforced server-side so a direct Convex caller
    // cannot store an out-of-range startTime. A 5-minute grace window
    // tolerates client clock skew, so a client clock slightly ahead of
    // the server does not reject an otherwise valid finish.
    const graceWindowMs = 5 * 60_000;
    if (startTime < Date.UTC(2020, 0, 1)) {
      throw new Error("startTime must not be before 2020-01-01");
    }
    if (startTime > Date.now() + graceWindowMs) {
      throw new Error("startTime must not be in the future");
    }
    if (endTime > Date.now() + graceWindowMs) {
      throw new Error("endTime must not be in the future");
    }
    const user = await getCurrentUserOrThrow(ctx);
    const activeWorkout = await ctx
      .table("activeWorkouts")
      .getX(activeWorkoutId);
    if (user._id !== activeWorkout.userId)
      throw new Error("You're not the owner of the active workout!");

    const cleanExercises = activeWorkout.exercises
      .map((e) => ({
        ...e,
        sets: e.sets.filter((s) => s.done),
      }))
      .filter((e) => e.sets.length > 0);

    // Exercises dropped above (no done sets) lose their reference when
    // the active workout is deleted below; decrement sequentially so a
    // duplicated exercise cannot read the same refCount twice.
    const kept = new Map<Id<"immutableExercises">, number>();
    for (const exercise of cleanExercises) {
      kept.set(exercise.exercise, (kept.get(exercise.exercise) ?? 0) + 1);
    }
    for (const exercise of activeWorkout.exercises) {
      if ((kept.get(exercise.exercise) ?? 0) > 0) {
        kept.set(exercise.exercise, kept.get(exercise.exercise)! - 1);
      } else {
        await removeOrReturn(ctx, exercise.exercise);
      }
    }

    const newWorkout = await ctx.table("workouts").insert({
      title: title.trim(),
      description: description === undefined ? undefined : description.trim(),
      exercises: cleanExercises,
      userId: activeWorkout.userId,
      bodyweight: activeWorkout.bodyweight,
      startTime,
      endTime,
    });

    for (const exercise of cleanExercises) {
      const pastExerciseSet = await ctx
        .table("pastExerciseSets", "by_user_exercise", (q) =>
          q
            .eq("userId", activeWorkout.userId)
            .eq("exercise", exercise.exercise),
        )
        .first();
      if (pastExerciseSet) {
        await pastExerciseSet.patch({
          ...exercise,
          note: exercise.note,
        });
      } else {
        await ctx.table("pastExerciseSets").insert({
          userId: user._id,
          ...exercise,
        });
      }
    }

    await activeWorkout.delete();

    const subscriptions = (await user.edgeX("followers")).flatMap((follower) =>
      follower.pushSubscriptions.map((s) => ({ ...s, userId: follower._id })),
    );
    await sendNotification(ctx, subscriptions, {
      title: "Jim",
      body: `${user.name} just finished a workout!`,
      icon: user.imageURL,
      path: `/post/${newWorkout}`,
    });
  },
});

export const remove = mutation({
  args: { workoutId: v.id("workouts") },
  handler: async (ctx, { workoutId }) => {
    const user = await getCurrentUserOrThrow(ctx);
    const workout = await ctx.table("workouts").getX(workoutId);
    if (user._id !== workout.userId) {
      throw new Error("You're not the owner of this workout!");
    }
    // Sequential, for the same refCount reason as activeWorkouts.remove.
    for (const e of workout.exercises) {
      await removeOrReturn(ctx, e.exercise);
    }
    await workout.delete();
  },
});

export const paginatedWorkouts = query({
  args: {
    userId: v.optional(v.id("users")),
    discovery: v.optional(v.boolean()),
    paginationOpts: paginationOptsValidator,
  },
  // A missing current user (cold start before the Clerk token loads, or a
  // user row not yet synced) returns a terminal empty page: throwing
  // surfaces as a console error on every feed mount, and an
  // `isDone: false` empty page made `usePaginatedQuery` retry forever.
  // Paginate/extract errors propagate; a workout whose owner row is
  // gone is skipped below instead of failing the page.
  handler: async (ctx, { userId, paginationOpts, discovery }) => {
    const user = await getCurrentUser(ctx);
    if (!user) {
      return {
        page: [],
        isDone: true,
        continueCursor: "",
      } satisfies PaginationResult<{
        workout: Doc<"workouts">;
        user: Doc<"users">;
      }>;
    }

    let results;

    if (userId) {
      results = await ctx
        .table("workouts")
        .order("desc", "by_start_time")
        .filter((q) => q.eq(q.field("userId"), userId))
        .paginate(paginationOpts);
    } else if (discovery) {
      results = await ctx
        .table("workouts")
        .order("desc", "by_start_time")
        .paginate(paginationOpts);
    } else {
      const followees = await user.edgeX("followees").map((f) => f._id);
      followees.push(user._id);

      results = await ctx
        .table("workouts")
        .order("desc", "by_start_time")
        .filter((q) =>
          q.or(...followees.map((id) => q.eq(q.field("userId"), id))),
        )
        .paginate(paginationOpts);
    }

    return {
      ...results,
      page: (
        await Promise.all(
          results.page.map(async (workout) => {
            const owner = await ctx.table("users").get(workout.userId);
            if (!owner) return null;
            return {
              workout: await extractWorkoutData(ctx, workout),
              user: owner.doc(),
            };
          }),
        )
      ).filter((entry) => entry !== null),
    };
  },
});
export type PaginatedWorkoutsReturnType = NonNullable<
  FunctionReturnType<
    typeof api.workouts.paginatedWorkouts
  >["page"][0]["workout"]
>;

export const toggleLike = mutation({
  args: { workoutId: v.id("workouts") },
  handler: async (ctx, { workoutId }) => {
    const user = await getCurrentUserOrThrow(ctx);
    const workout = await ctx.table("workouts").getX(workoutId);
    if (await workout.edge("likers").has(user._id)) {
      await workout.patch({
        likers: { remove: [user._id] },
      });
    } else {
      await workout.patch({
        likers: { add: [user._id] },
      });

      if (workout.userId !== user._id) {
        const owner = await workout.edgeX("user");
        await sendNotification(
          ctx,
          owner.pushSubscriptions.map((s) => ({ ...s, userId: owner._id })),
          {
            title: "Jim",
            body: `${user.name} liked your workout!`,
            icon: user.imageURL,
            path: `/post/${workout._id}`,
          },
        );
      }
    }
  },
});
