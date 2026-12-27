import { expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import {
  asUser,
  collect,
  convexTest,
  getDoc,
  modules,
  seedExercise,
  seedUser,
} from "./setup.testing";

async function startWithExercise(
  t: ReturnType<typeof convexTest>,
  externalId: string,
  exerciseId: Id<"exercises">,
) {
  const alice = asUser(t, externalId);
  const activeWorkoutId = await alice.mutation(api.activeWorkouts.create, {});
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId: activeWorkoutId,
    exerciseId,
  });
  return activeWorkoutId;
}

async function finishWorkout(
  t: ReturnType<typeof convexTest>,
  externalId: string,
  {
    exerciseId,
    title = "Workout",
    startTime = 1_000,
    endTime = 2_000,
    done = true,
  }: {
    exerciseId: Id<"exercises">;
    title?: string;
    startTime?: number;
    endTime?: number;
    done?: boolean;
  },
) {
  const activeWorkoutId = await startWithExercise(t, externalId, exerciseId);
  if (done) {
    await asUser(t, externalId).mutation(api.activeWorkouts.updateSet, {
      id: activeWorkoutId,
      exerciseIndex: 0,
      setIndex: 0,
      setData: { reps: 10, weight: 60, done: true },
    });
  }
  await asUser(t, externalId).mutation(api.workouts.create, {
    activeWorkoutId,
    title,
    startTime,
    endTime,
  });
  const workouts = await collect(t, "workouts");
  return workouts[workouts.length - 1]!;
}

test("workouts.create snapshots only done sets and deletes the active workout", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const activeWorkoutId = await startWithExercise(t, "clerk-alice", bench);
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addSet, {
    id: activeWorkoutId,
    exerciseIndex: 0,
  });
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: activeWorkoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: 10, weight: 60, done: true },
  });
  // The second set stays undone and must be dropped from the snapshot.
  await alice.mutation(api.workouts.create, {
    activeWorkoutId,
    title: "Bench day",
    startTime: 1_000,
    endTime: 2_000,
  });

  expect(await getDoc(t, "activeWorkouts", activeWorkoutId)).toBeNull();
  const workouts = await collect(t, "workouts");
  expect(workouts).toHaveLength(1);
  expect(workouts[0]?.exercises[0]?.sets).toEqual([
    { type: "normal", reps: 10, weight: 60, done: true },
  ]);
});

test("workouts.create drops exercises with no done sets entirely", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });

  await finishWorkout(t, "clerk-alice", { exerciseId: bench, done: false });

  const workouts = await collect(t, "workouts");
  expect(workouts).toHaveLength(1);
  expect(workouts[0]?.exercises).toEqual([]);
  // The dropped exercise's reference is released when the active
  // workout is deleted; no orphaned immutableExercises row remains.
  expect(await collect(t, "immutableExercises")).toHaveLength(0);
});

test("workouts.create decrements a duplicated exercise dropped for no done sets", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const alice = asUser(t, "clerk-alice");
  const activeWorkoutId = await startWithExercise(t, "clerk-alice", bench);
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId: activeWorkoutId,
    exerciseId: bench,
  });
  // Only the first occurrence gets a done set; the second is dropped.
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: activeWorkoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: 10, weight: 60, done: true },
  });
  await alice.mutation(api.workouts.create, {
    activeWorkoutId,
    title: "Workout",
    startTime: 1_000,
    endTime: 2_000,
  });

  const workouts = await collect(t, "workouts");
  expect(workouts).toHaveLength(1);
  expect(workouts[0]?.exercises).toHaveLength(1);
  const immutables = await collect(t, "immutableExercises");
  expect(immutables).toHaveLength(1);
  expect(immutables[0]?.refCount).toBe(1);
});

test("workouts.create records previous sets, patching instead of duplicating on repeat", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });

  await finishWorkout(t, "clerk-alice", { exerciseId: bench });
  await finishWorkout(t, "clerk-alice", {
    exerciseId: bench,
    startTime: 3_000,
    endTime: 4_000,
  });

  expect(await collect(t, "pastExerciseSets")).toHaveLength(1);
});

test("workouts.create transfers the immutableExercises refCount to the finished workout", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });

  const finished = await finishWorkout(t, "clerk-alice", { exerciseId: bench });

  // TODO: pinning current behaviour — finishing deliberately does not
  // decrement the refCount (the snapshot takes ownership of the reference).
  const immutables = await collect(t, "immutableExercises");
  expect(immutables).toHaveLength(1);
  expect(immutables[0]?.refCount).toBe(1);
  expect(finished.exercises[0]?.exercise).toBe(immutables[0]?._id);

  await asUser(t, "clerk-alice").mutation(api.workouts.remove, {
    workoutId: finished._id,
  });
  expect(await collect(t, "workouts")).toHaveLength(0);
  expect(await collect(t, "immutableExercises")).toHaveLength(0);
});

test("workouts.remove decrements a duplicated exercise twice", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const alice = asUser(t, "clerk-alice");
  const activeWorkoutId = await startWithExercise(t, "clerk-alice", bench);
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId: activeWorkoutId,
    exerciseId: bench,
  });
  for (const exerciseIndex of [0, 1]) {
    await alice.mutation(api.activeWorkouts.updateSet, {
      id: activeWorkoutId,
      exerciseIndex,
      setIndex: 0,
      setData: { reps: 10, weight: 60, done: true },
    });
  }
  await alice.mutation(api.workouts.create, {
    activeWorkoutId,
    title: "Workout",
    startTime: 1_000,
    endTime: 2_000,
  });
  const finished = (await collect(t, "workouts"))[0]!;
  expect(finished.exercises).toHaveLength(2);

  await alice.mutation(api.workouts.remove, { workoutId: finished._id });

  expect(await collect(t, "workouts")).toHaveLength(0);
  expect(await collect(t, "immutableExercises")).toHaveLength(0);
});

test("workouts.create throws when finishing another user's active workout", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const activeWorkoutId = await startWithExercise(t, "clerk-alice", bench);

  await expect(
    asUser(t, "clerk-bob").mutation(api.workouts.create, {
      activeWorkoutId,
      title: "Stolen",
      startTime: 1,
      endTime: 2,
    }),
  ).rejects.toThrow("You're not the owner of the active workout!");
});

test("workouts.remove is a silent no-op for a non-owner", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const finished = await finishWorkout(t, "clerk-alice", { exerciseId: bench });

  await asUser(t, "clerk-bob").mutation(api.workouts.remove, {
    workoutId: finished._id,
  });

  // TODO: pinning current behaviour — remove silently returns for
  // non-owners instead of throwing.
  expect(await collect(t, "workouts")).toHaveLength(1);
});

test("workouts.get returns only the requested user's workouts", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });

  await finishWorkout(t, "clerk-alice", { exerciseId: bench });
  await finishWorkout(t, "clerk-bob", { exerciseId: bench });

  const aliceWorkouts = await t.query(api.workouts.get, { userId: aliceId });
  expect(aliceWorkouts).toHaveLength(1);
  expect(await t.query(api.workouts.get, {})).toEqual([]);
});

test("workouts.details returns the workout with resolved exercises and the owner", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, {
    externalId: "clerk-alice",
    name: "Alice",
  });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const finished = await finishWorkout(t, "clerk-alice", {
    exerciseId: bench,
    title: "Bench day",
  });

  const details = await t.query(api.workouts.details, {
    workoutId: finished._id,
  });

  expect(details?.user._id).toBe(aliceId);
  expect(details?.workout.title).toBe("Bench day");
  expect(details?.workout.exercises[0]?.exercise).toMatchObject({
    name: "Bench Press",
  });
  expect(await t.query(api.workouts.details, {})).toBeNull();
});

test("workouts.toggleLike adds and then removes a liker", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const finished = await finishWorkout(t, "clerk-alice", { exerciseId: bench });
  const bob = asUser(t, "clerk-bob");

  await bob.mutation(api.workouts.toggleLike, { workoutId: finished._id });
  const liked = await t.query(api.workouts.details, {
    workoutId: finished._id,
  });
  expect(liked?.workout.likers).toHaveLength(1);

  await bob.mutation(api.workouts.toggleLike, { workoutId: finished._id });
  const unliked = await t.query(api.workouts.details, {
    workoutId: finished._id,
  });
  expect(unliked?.workout.likers).toEqual([]);
});

test("paginatedWorkouts defaults to followees plus the caller", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });
  await seedUser(t, {
    externalId: "clerk-carol",
    username: "carol",
    name: "Carol",
  });
  const bench = await seedExercise(t, { name: "Bench Press" });

  await asUser(t, "clerk-alice").mutation(api.users.toggleFollow, {
    userId: bobId,
  });
  await finishWorkout(t, "clerk-alice", { exerciseId: bench, title: "Mine" });
  await finishWorkout(t, "clerk-bob", {
    exerciseId: bench,
    title: "Bob's",
    startTime: 2_000,
  });
  await finishWorkout(t, "clerk-carol", {
    exerciseId: bench,
    title: "Carol's",
    startTime: 3_000,
  });

  const page = await asUser(t, "clerk-alice").query(
    api.workouts.paginatedWorkouts,
    { paginationOpts: { numItems: 5, cursor: null } },
  );

  expect(page.page.map((p) => p.workout.title)).toEqual(["Bob's", "Mine"]);
});

test("paginatedWorkouts discovery returns every user's workouts", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, {
    externalId: "clerk-carol",
    username: "carol",
    name: "Carol",
  });
  const bench = await seedExercise(t, { name: "Bench Press" });

  await finishWorkout(t, "clerk-alice", { exerciseId: bench, title: "Mine" });
  await finishWorkout(t, "clerk-carol", {
    exerciseId: bench,
    title: "Carol's",
    startTime: 2_000,
  });

  const page = await asUser(t, "clerk-alice").query(
    api.workouts.paginatedWorkouts,
    { discovery: true, paginationOpts: { numItems: 5, cursor: null } },
  );

  expect(page.page.map((p) => p.workout.title)).toEqual(["Carol's", "Mine"]);
});

test("paginatedWorkouts with an explicit userId wins over discovery", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const carolId = await seedUser(t, {
    externalId: "clerk-carol",
    username: "carol",
    name: "Carol",
  });
  const bench = await seedExercise(t, { name: "Bench Press" });

  await finishWorkout(t, "clerk-alice", { exerciseId: bench, title: "Mine" });
  await finishWorkout(t, "clerk-carol", {
    exerciseId: bench,
    title: "Carol's",
    startTime: 2_000,
  });

  const page = await asUser(t, "clerk-alice").query(
    api.workouts.paginatedWorkouts,
    {
      userId: carolId,
      discovery: true,
      paginationOpts: { numItems: 5, cursor: null },
    },
  );

  expect(page.page.map((p) => p.workout.title)).toEqual(["Carol's"]);
});

test("paginatedWorkouts returns a terminal empty page when unauthenticated (cold start)", async () => {
  const t = convexTest(schema, modules);

  // The feed fires before the Clerk token loads; throwing surfaces as a
  // console error. An isDone page ends pagination until the query
  // re-runs authenticated instead of retrying forever on an empty page.
  const page = await t.query(api.workouts.paginatedWorkouts, {
    paginationOpts: { numItems: 5, cursor: null },
  });

  expect(page).toEqual({ page: [], isDone: true, continueCursor: "" });
});

test("paginatedWorkouts returns a terminal empty page when the user row is missing", async () => {
  const t = convexTest(schema, modules);

  const page = await asUser(t, "clerk-ghost").query(
    api.workouts.paginatedWorkouts,
    { paginationOpts: { numItems: 5, cursor: null } },
  );

  expect(page).toEqual({ page: [], isDone: true, continueCursor: "" });
});

test("paginatedWorkouts propagates a missing immutableExercises document instead of returning an empty page", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  await finishWorkout(t, "clerk-alice", { exerciseId: bench });

  const immutable = (await collect(t, "immutableExercises"))[0]!;
  await t.run(async (ctx) => {
    await ctx.db.delete("immutableExercises", immutable._id);
  });

  await expect(
    asUser(t, "clerk-alice").query(api.workouts.paginatedWorkouts, {
      paginationOpts: { numItems: 5, cursor: null },
    }),
  ).rejects.toThrow();
});

test("workouts.remove keeps the pastExerciseSets history row when the refCount reaches zero", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const finished = await finishWorkout(t, "clerk-alice", {
    exerciseId: bench,
  });
  expect(await collect(t, "pastExerciseSets")).toHaveLength(1);

  await asUser(t, "clerk-alice").mutation(api.workouts.remove, {
    workoutId: finished._id,
  });

  // The immutable doc is refcounted away, but the per-user history cache
  // is not: deleting one workout must not erase previous sets.
  expect(await collect(t, "immutableExercises")).toHaveLength(0);
  expect(await collect(t, "pastExerciseSets")).toHaveLength(1);
});

test("workouts.remove keeps the pastExerciseSets row when another workout still references the exercise", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const first = await finishWorkout(t, "clerk-alice", {
    exerciseId: bench,
    title: "First",
  });
  const second = await finishWorkout(t, "clerk-alice", {
    exerciseId: bench,
    title: "Second",
    startTime: 3_000,
    endTime: 4_000,
  });

  await asUser(t, "clerk-alice").mutation(api.workouts.remove, {
    workoutId: first._id,
  });

  expect(await collect(t, "immutableExercises")).toHaveLength(1);
  expect((await collect(t, "immutableExercises"))[0]?.refCount).toBe(1);
  expect(await collect(t, "pastExerciseSets")).toHaveLength(1);
  expect(second._id).not.toBe(first._id);
});
