import { expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import {
  asUser,
  collect,
  convexTest,
  getDoc,
  getRefCount,
  modules,
  runCtx,
  seedExercise,
  seedRoutine,
  seedUser,
} from "./setup.testing";

async function startWorkout(
  t: ReturnType<typeof convexTest>,
  externalId: string,
  routineId?: Id<"routines">,
) {
  return await asUser(t, externalId).mutation(api.activeWorkouts.create, {
    id: routineId,
  });
}

test("activeWorkouts.create from a routine snapshots exercises with one empty set each", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const squat = await seedExercise(t, {
    name: "Squat",
    equipment: "barbell",
    muscleGroups: [{ muscleGroup: "quadriceps", weight: 1 }],
  });
  const routineId = await seedRoutine(t, {
    ownerId: userId,
    name: "Push/Pull",
    exercises: [bench, squat],
    exercisesData: [{ superset: 0 }, { superset: 0 }],
  });

  const workoutId = await startWorkout(t, "clerk-alice", routineId);
  const workout = await getDoc(t, "activeWorkouts", workoutId);

  expect(workout?.title).toBe("Push/Pull");
  expect(workout?.userId).toBe(userId);
  expect(workout?.exercises).toHaveLength(2);
  expect(workout?.exercises[0]?.superset).toBe(0);
  expect(workout?.exercises[0]?.sets).toEqual([
    { type: "normal", done: false },
  ]);
  expect(workout?.exercises[1]?.sets).toEqual([
    { type: "normal", done: false },
  ]);
  expect(
    await asUser(t, "clerk-alice").query(api.activeWorkouts.current, {}),
  ).toMatchObject({ _id: workoutId });
});

test("activeWorkouts.create without a routine starts an empty workout", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });

  const workoutId = await startWorkout(t, "clerk-alice");
  const workout = await getDoc(t, "activeWorkouts", workoutId);

  expect(workout?.title).toBe("Workout");
  expect(workout?.exercises).toEqual([]);
});

test("activeWorkouts.create throws when the user already has an active workout", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await startWorkout(t, "clerk-alice");

  // TODO: pinning convex-test behaviour — the nested ctx.runQuery inside
  // create does not inherit the test identity, so the explicit guard is
  // bypassed and the ents 1:1 "user" edge uniqueness throws instead.
  // Duplicates are still prevented; the guard message is only reachable
  // against a real backend.
  await expect(startWorkout(t, "clerk-alice")).rejects.toThrow();
});

test("activeWorkouts.updateSet records reps, weight and done", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");

  await asUser(t, "clerk-alice").mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await asUser(t, "clerk-alice").mutation(api.activeWorkouts.updateSet, {
    id: workoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: 10, weight: 60, done: true },
  });

  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.sets[0]).toEqual({
    type: "normal",
    reps: 10,
    weight: 60,
    done: true,
  });
});

test("activeWorkouts.updateSet backfills missing reps and weight from the previous set when marking done", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.addSet, {
    id: workoutId,
    exerciseIndex: 0,
  });
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: workoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: 12, weight: 50, done: true },
  });
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: workoutId,
    exerciseIndex: 0,
    setIndex: 1,
    setData: { done: true },
  });

  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.sets[1]).toEqual({
    type: "normal",
    reps: 12,
    weight: 50,
    done: true,
  });
});

test("activeWorkouts.updateSet overwrites stored values with undefined for non-finite input", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: workoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { weight: 100, done: true },
  });
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: workoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { weight: Number.NaN },
  });

  // TODO: pinning current behaviour — a defined-but-non-finite weight is
  // sanitised to undefined and overwrites the stored value.
  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.sets[0]?.weight).toBeUndefined();
});

test("activeWorkouts.updateSet throws for a non-owner", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  await asUser(t, "clerk-alice").mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });

  await expect(
    asUser(t, "clerk-bob").mutation(api.activeWorkouts.updateSet, {
      id: workoutId,
      exerciseIndex: 0,
      setIndex: 0,
      setData: { done: true },
    }),
  ).rejects.toThrow("You're not the owner!");
});

test("activeWorkouts.updateSet rejects an out-of-range exercise index", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const workoutId = await startWorkout(t, "clerk-alice");

  // TODO: pinning current behaviour — no bounds check, so this throws an
  // unhandled TypeError instead of a descriptive error.
  await expect(
    asUser(t, "clerk-alice").mutation(api.activeWorkouts.updateSet, {
      id: workoutId,
      exerciseIndex: 99,
      setIndex: 0,
      setData: { done: true },
    }),
  ).rejects.toThrow();
});

test("activeWorkouts.addSet and removeSet change the set count", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.addSet, {
    id: workoutId,
    exerciseIndex: 0,
  });
  expect(
    (await getDoc(t, "activeWorkouts", workoutId))?.exercises[0]?.sets,
  ).toHaveLength(2);

  await alice.mutation(api.activeWorkouts.removeSet, {
    id: workoutId,
    exerciseIndex: 0,
    setIndex: 0,
  });
  expect(
    (await getDoc(t, "activeWorkouts", workoutId))?.exercises[0]?.sets,
  ).toHaveLength(1);
});

test("activeWorkouts.updateNote sets and clears an exercise note", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.updateNote, {
    id: workoutId,
    exerciseIndex: 0,
    note: "Paused at the top",
  });
  expect(
    (await getDoc(t, "activeWorkouts", workoutId))?.exercises[0]?.note,
  ).toBe("Paused at the top");

  await alice.mutation(api.activeWorkouts.updateNote, {
    id: workoutId,
    exerciseIndex: 0,
  });
  expect(
    (await getDoc(t, "activeWorkouts", workoutId))?.exercises[0]?.note,
  ).toBeUndefined();
});

test("adding the same exercise twice shares one immutableExercises document with a refCount of 2", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });

  const immutables = await collect(t, "immutableExercises");
  expect(immutables).toHaveLength(1);
  expect(immutables[0]?.refCount).toBe(2);
});

test("activeWorkouts.removeExercise decrements the refCount and deletes the immutable document at zero", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  const immutableId = (await getDoc(t, "activeWorkouts", workoutId))
    ?.exercises[0]?.exercise as Id<"immutableExercises">;

  await alice.mutation(api.activeWorkouts.removeExercise, {
    workoutId,
    exerciseIndex: 0,
  });
  expect(await getRefCount(t, immutableId)).toBe(1);

  await alice.mutation(api.activeWorkouts.removeExercise, {
    workoutId,
    exerciseIndex: 0,
  });
  expect(await collect(t, "immutableExercises")).toHaveLength(0);
});

test("activeWorkouts.replaceExercise decrements the old immutable document and increments the new one", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const squat = await seedExercise(t, {
    name: "Squat",
    muscleGroups: [{ muscleGroup: "quadriceps", weight: 1 }],
  });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  const oldImmutableId = (await getDoc(t, "activeWorkouts", workoutId))
    ?.exercises[0]?.exercise as Id<"immutableExercises">;

  await alice.mutation(api.activeWorkouts.replaceExercise, {
    workoutId,
    exerciseIndex: 0,
    exerciseId: squat,
  });

  expect(await collect(t, "immutableExercises")).toHaveLength(1);
  const replacement = (await collect(t, "immutableExercises"))[0];
  expect(replacement?.exercise.name).toBe("Squat");
  expect(replacement?.refCount).toBe(1);
  expect(await getDoc(t, "immutableExercises", oldImmutableId)).toBeNull();
});

test("activeWorkouts.remove deletes the workout and decrements every exercise refCount", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.remove, {});

  expect(await getDoc(t, "activeWorkouts", workoutId)).toBeNull();
  expect(await collect(t, "immutableExercises")).toHaveLength(0);
  expect(await alice.query(api.activeWorkouts.current, {})).toBeNull();
});

test("activeWorkouts.remove decrements a duplicated exercise twice", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.remove, {});

  expect(await collect(t, "immutableExercises")).toHaveLength(0);
});

test("activeWorkouts.updateSuperset groups two unsupersetted exercises", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const squat = await seedExercise(t, {
    name: "Squat",
    muscleGroups: [{ muscleGroup: "quadriceps", weight: 1 }],
  });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: squat,
  });
  await alice.mutation(api.activeWorkouts.updateSuperset, {
    id: workoutId,
    exerciseIndex: 0,
    withIndex: 1,
  });

  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.superset).toBe(0);
  expect(workout?.exercises[1]?.superset).toBe(0);
});

test("activeWorkouts.updateSuperset clears a superset when it drops to a single member", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const squat = await seedExercise(t, {
    name: "Squat",
    muscleGroups: [{ muscleGroup: "quadriceps", weight: 1 }],
  });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: squat,
  });
  await alice.mutation(api.activeWorkouts.updateSuperset, {
    id: workoutId,
    exerciseIndex: 0,
    withIndex: 1,
  });
  await alice.mutation(api.activeWorkouts.updateSuperset, {
    id: workoutId,
    exerciseIndex: 0,
  });

  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.superset).toBeUndefined();
  expect(workout?.exercises[1]?.superset).toBeUndefined();
});

test("joining another superset group leaves the mover's old group as a single-member group", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const [a, b, c, d] = await Promise.all([
    seedExercise(t, { name: "A" }),
    seedExercise(t, { name: "B" }),
    seedExercise(t, { name: "C" }),
    seedExercise(t, { name: "D" }),
  ]);
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  for (const exerciseId of [a, b, c, d]) {
    await alice.mutation(api.activeWorkouts.addExercise, {
      workoutId,
      exerciseId,
    });
  }
  await alice.mutation(api.activeWorkouts.updateSuperset, {
    id: workoutId,
    exerciseIndex: 0,
    withIndex: 1,
  });
  await alice.mutation(api.activeWorkouts.updateSuperset, {
    id: workoutId,
    exerciseIndex: 2,
    withIndex: 3,
  });
  await alice.mutation(api.activeWorkouts.updateSuperset, {
    id: workoutId,
    exerciseIndex: 0,
    withIndex: 3,
  });

  // TODO: pinning current behaviour — moving exercise 0 into group 1
  // should clear exercise 1's now-single group, but removeSupersetIfSingle
  // is only called when un-supersetting, not when joining another group.
  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.superset).toBe(1);
  expect(workout?.exercises[1]?.superset).toBe(0);
  expect(workout?.exercises[2]?.superset).toBe(1);
  expect(workout?.exercises[3]?.superset).toBe(1);
});

test("supersetting an exercise with itself creates a self-group", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  await alice.mutation(api.activeWorkouts.updateSuperset, {
    id: workoutId,
    exerciseIndex: 0,
    withIndex: 0,
  });

  // TODO: pinning current behaviour — withIndex === exerciseIndex on an
  // unsupersetted exercise creates a group containing only itself.
  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.superset).toBe(0);
});

test("activeWorkouts.setBodyweight updates both the workout and the user", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, {
    externalId: "clerk-alice",
    bodyweight: 75,
  });
  const workoutId = await startWorkout(t, "clerk-alice");

  await asUser(t, "clerk-alice").mutation(api.activeWorkouts.setBodyweight, {
    workoutId,
    bodyweight: 82,
  });

  expect((await getDoc(t, "activeWorkouts", workoutId))?.bodyweight).toBe(82);
  expect((await getDoc(t, "users", userId))?.bodyweight).toBe(82);
});

test("activeWorkouts.exercises resolves exercise fields and previous sets from pastExerciseSets", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  const immutableId = (await getDoc(t, "activeWorkouts", workoutId))
    ?.exercises[0]?.exercise as Id<"immutableExercises">;

  await t.run(async (baseCtx) => {
    const ctx = await runCtx(baseCtx);
    await ctx.table("pastExerciseSets").insert({
      userId,
      exercise: immutableId,
      note: "Last time",
      sets: [{ type: "normal", reps: 8, weight: 70, done: true }],
    });
  });

  const exercises = await alice.query(api.activeWorkouts.exercises, {
    id: workoutId,
  });

  expect(exercises).toHaveLength(1);
  expect(exercises[0]?.exercise).toMatchObject({ name: "Bench Press" });
  expect(exercises[0]?.previous).toMatchObject({
    note: "Last time",
    sets: [{ type: "normal", reps: 8, weight: 70, done: true }],
  });
});

test("activeWorkouts.exercises returns an empty array for an unknown workout", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const workoutId = await startWorkout(t, "clerk-alice");
  await asUser(t, "clerk-alice").mutation(api.activeWorkouts.remove, {});

  expect(
    await asUser(t, "clerk-alice").query(api.activeWorkouts.exercises, {
      id: workoutId,
    }),
  ).toEqual([]);
});

test("activeWorkouts.current and followees return empty results when unauthenticated", async () => {
  const t = convexTest(schema, modules);

  expect(await t.query(api.activeWorkouts.current, {})).toBeNull();
  expect(await t.query(api.activeWorkouts.followees, {})).toEqual([]);
});
