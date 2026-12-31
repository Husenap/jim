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

  // The nested ctx.runQuery inside create inherits the test identity
  // under convex-test 0.0.76, so the explicit guard fires (it used to
  // fall through to the ents 1:1 "user" edge uniqueness error; see #126).
  await expect(startWorkout(t, "clerk-alice")).rejects.toThrow(
    "User already has active workout!",
  );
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

test("activeWorkouts.updateSet rejects negative or fractional reps and negative weight", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });
  const attempt = (setData: { reps?: number; weight?: number }) =>
    alice.mutation(api.activeWorkouts.updateSet, {
      id: workoutId,
      exerciseIndex: 0,
      setIndex: 0,
      setData,
    });
  await expect(attempt({ reps: -1 })).rejects.toThrow(/reps/);
  await expect(attempt({ reps: 1.5 })).rejects.toThrow(/reps/);
  await expect(attempt({ weight: -0.5 })).rejects.toThrow(/weight/);
  // Zero is allowed.
  await attempt({ reps: 0, weight: 0 });
});

test("activeWorkouts.updateSet preserves stored values for non-finite input", async () => {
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

  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.sets[0]?.weight).toBe(100);
});

test("activeWorkouts.updateSet preserves stored reps for non-finite input", async () => {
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
    setData: { reps: 10, done: true },
  });
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: workoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: Number.NaN },
  });

  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.sets[0]?.reps).toBe(10);
});

test("activeWorkouts.updateSet clears a stored value when the patch carries null", async () => {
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
    setData: { reps: 10, weight: 60, done: true },
  });
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: workoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { weight: null },
  });

  let workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.sets[0]).toEqual({
    type: "normal",
    reps: 10,
    done: true,
  });

  await alice.mutation(api.activeWorkouts.updateSet, {
    id: workoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: null },
  });

  workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.sets[0]).toEqual({
    type: "normal",
    done: true,
  });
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

  await expect(
    asUser(t, "clerk-alice").mutation(api.activeWorkouts.updateSet, {
      id: workoutId,
      exerciseIndex: 99,
      setIndex: 0,
      setData: { done: true },
    }),
  ).rejects.toThrow(/exerciseIndex 99 out of range/);
});

test.each([-1, 99])(
  "activeWorkouts.updateSet rejects an out-of-range setIndex (%s)",
  async (setIndex) => {
    const t = convexTest(schema, modules);
    await seedUser(t, { externalId: "clerk-alice" });
    const bench = await seedExercise(t, { name: "Bench Press" });
    const workoutId = await startWorkout(t, "clerk-alice");
    const alice = asUser(t, "clerk-alice");
    await alice.mutation(api.activeWorkouts.addExercise, {
      workoutId,
      exerciseId: bench,
    });

    await expect(
      alice.mutation(api.activeWorkouts.updateSet, {
        id: workoutId,
        exerciseIndex: 0,
        setIndex,
        setData: { done: true },
      }),
    ).rejects.toThrow(/setIndex .* out of range/);
  },
);

test("activeWorkouts.updateSet rejects a non-integer setIndex", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  await asUser(t, "clerk-alice").mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });

  await expect(
    asUser(t, "clerk-alice").mutation(api.activeWorkouts.updateSet, {
      id: workoutId,
      exerciseIndex: 0,
      setIndex: 1.5,
      setData: { done: true },
    }),
  ).rejects.toThrow(/setIndex 1\.5 must be an integer/);
});

test("activeWorkouts indexed mutations reject out-of-range indices", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const squat = await seedExercise(t, { name: "Squat" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });

  await expect(
    alice.mutation(api.activeWorkouts.updateNote, {
      id: workoutId,
      exerciseIndex: 99,
      note: "x",
    }),
  ).rejects.toThrow(/exerciseIndex 99 out of range/);
  await expect(
    alice.mutation(api.activeWorkouts.updateNote, {
      id: workoutId,
      exerciseIndex: -1,
      note: "x",
    }),
  ).rejects.toThrow(/exerciseIndex -1 out of range/);
  await expect(
    alice.mutation(api.activeWorkouts.updateSuperset, {
      id: workoutId,
      exerciseIndex: 0,
      withIndex: 99,
    }),
  ).rejects.toThrow(/withIndex 99 out of range/);
  await expect(
    alice.mutation(api.activeWorkouts.addSet, {
      id: workoutId,
      exerciseIndex: 1.5,
    }),
  ).rejects.toThrow(/exerciseIndex 1\.5 must be an integer/);
  await expect(
    alice.mutation(api.activeWorkouts.removeSet, {
      id: workoutId,
      exerciseIndex: 0,
      setIndex: 99,
    }),
  ).rejects.toThrow(/setIndex 99 out of range/);
  await expect(
    alice.mutation(api.activeWorkouts.removeExercise, {
      workoutId,
      exerciseIndex: -1,
    }),
  ).rejects.toThrow(/exerciseIndex -1 out of range/);
  await expect(
    alice.mutation(api.activeWorkouts.replaceExercise, {
      workoutId,
      exerciseIndex: 99,
      exerciseId: squat,
    }),
  ).rejects.toThrow(/exerciseIndex 99 out of range/);
  // Nothing was mutated by the rejected calls.
  expect(
    (await getDoc(t, "activeWorkouts", workoutId))?.exercises,
  ).toHaveLength(1);
  expect(
    (await getDoc(t, "activeWorkouts", workoutId))?.exercises[0]?.sets,
  ).toHaveLength(1);
});

test("activeWorkouts.setBodyweight rejects a non-finite bodyweight", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const workoutId = await startWorkout(t, "clerk-alice");

  await expect(
    asUser(t, "clerk-alice").mutation(api.activeWorkouts.setBodyweight, {
      workoutId,
      bodyweight: Number.NaN,
    }),
  ).rejects.toThrow(/bodyweight/);
});

test("activeWorkouts.setBodyweight rejects zero and negative bodyweights", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await expect(
    alice.mutation(api.activeWorkouts.setBodyweight, {
      workoutId,
      bodyweight: 0,
    }),
  ).rejects.toThrow(/bodyweight/);
  await expect(
    alice.mutation(api.activeWorkouts.setBodyweight, {
      workoutId,
      bodyweight: -80,
    }),
  ).rejects.toThrow(/bodyweight/);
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

test("activeWorkouts.removeExercise clears the superset of a sole survivor", async () => {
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
  await alice.mutation(api.activeWorkouts.removeExercise, {
    workoutId,
    exerciseIndex: 0,
  });

  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises).toHaveLength(1);
  expect(workout?.exercises[0]?.superset).toBeUndefined();
});

test("joining another superset group when already supersetted is a no-op", async () => {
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

  // The UI never offers moving a supersetted exercise into another
  // group (only "Remove from Superset"), so the handler no-ops.
  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.superset).toBe(0);
  expect(workout?.exercises[1]?.superset).toBe(0);
  expect(workout?.exercises[2]?.superset).toBe(1);
  expect(workout?.exercises[3]?.superset).toBe(1);
});

test("supersetting an exercise with itself is a no-op", async () => {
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

  // The drawer never offers the current exercise, so the handler no-ops.
  const workout = await getDoc(t, "activeWorkouts", workoutId);
  expect(workout?.exercises[0]?.superset).toBeUndefined();
});

test("activeWorkouts.setBodyweight rejects Infinity and undefined clears both stored values", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, {
    externalId: "clerk-alice",
    bodyweight: 75,
  });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");

  await expect(
    alice.mutation(api.activeWorkouts.setBodyweight, {
      workoutId,
      bodyweight: Number.POSITIVE_INFINITY,
    }),
  ).rejects.toThrow(/bodyweight/);

  await alice.mutation(api.activeWorkouts.setBodyweight, {
    workoutId,
    bodyweight: 82,
  });
  await alice.mutation(api.activeWorkouts.setBodyweight, {
    workoutId,
    bodyweight: undefined,
  });
  expect(
    (await getDoc(t, "activeWorkouts", workoutId))?.bodyweight,
  ).toBeUndefined();
  expect((await getDoc(t, "users", userId))?.bodyweight).toBeUndefined();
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

async function startWithBench(
  t: ReturnType<typeof convexTest>,
  externalId: string,
) {
  const workoutId = await startWorkout(t, externalId);
  await asUser(t, externalId).mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: await seedExercise(t, { name: "Bench Press" }),
  });
  return workoutId;
}

test("activeWorkouts.create rejects another user's routine", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const routineId = await seedRoutine(t, {
    ownerId: aliceId,
    exercises: [bench],
    exercisesData: [{}],
  });

  await expect(
    asUser(t, "clerk-bob").mutation(api.activeWorkouts.create, {
      id: routineId,
    }),
  ).rejects.toThrow(/not.*owner/i);
  expect(await collect(t, "activeWorkouts")).toHaveLength(0);
});

test("activeWorkouts.addExercise rejects another user's private exercise", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const privateExercise = await seedExercise(t, {
    name: "Secret Curl",
    ownerId: aliceId,
  });
  const workoutId = await startWorkout(t, "clerk-bob");

  await expect(
    asUser(t, "clerk-bob").mutation(api.activeWorkouts.addExercise, {
      workoutId,
      exerciseId: privateExercise,
    }),
  ).rejects.toThrow(/not.*owner|private|builtin/i);
  expect(await collect(t, "immutableExercises")).toHaveLength(0);
});

test("activeWorkouts.addExercise accepts the owner's own exercise and builtin exercises", async () => {
  const t = convexTest(schema, modules);
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });
  const own = await seedExercise(t, { name: "Bob's Curl", ownerId: bobId });
  const builtin = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-bob");
  const bob = asUser(t, "clerk-bob");

  await bob.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: own,
  });
  await bob.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: builtin,
  });
  expect(
    (await getDoc(t, "activeWorkouts", workoutId))?.exercises,
  ).toHaveLength(2);
});

test("activeWorkouts.replaceExercise rejects another user's private exercise", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const privateExercise = await seedExercise(t, {
    name: "Secret Curl",
    ownerId: aliceId,
  });
  const workoutId = await startWithBench(t, "clerk-bob");
  const before = (await collect(t, "immutableExercises"))[0]!;

  await expect(
    asUser(t, "clerk-bob").mutation(api.activeWorkouts.replaceExercise, {
      workoutId,
      exerciseIndex: 0,
      exerciseId: privateExercise,
    }),
  ).rejects.toThrow(/not.*owner|private|builtin/i);
  // Refcount untouched by the rejected replacement.
  expect(await getRefCount(t, before._id)).toBe(1);
});

test("activeWorkouts.replaceExercise with the same exercise leaves the refCount unchanged", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });

  await alice.mutation(api.activeWorkouts.replaceExercise, {
    workoutId,
    exerciseIndex: 0,
    exerciseId: bench,
  });

  const immutables = await collect(t, "immutableExercises");
  expect(immutables).toHaveLength(1);
  expect(immutables[0]?.refCount).toBe(1);
});

test("activeWorkouts.replaceExercise with identical content from a second exercise doc leaves the refCount unchanged", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const benchCopy = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await startWorkout(t, "clerk-alice");
  const alice = asUser(t, "clerk-alice");
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId,
    exerciseId: bench,
  });

  await alice.mutation(api.activeWorkouts.replaceExercise, {
    workoutId,
    exerciseIndex: 0,
    exerciseId: benchCopy,
  });

  const immutables = await collect(t, "immutableExercises");
  expect(immutables).toHaveLength(1);
  expect(immutables[0]?.refCount).toBe(1);
});

test("activeWorkouts.replaceExercise with identical content keeps the previous sets visible", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const benchCopy = await seedExercise(t, { name: "Bench Press" });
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
      userId: aliceId,
      exercise: immutableId,
      note: "Last time",
      sets: [{ type: "normal", reps: 8, weight: 70, done: true }],
    });
  });

  await alice.mutation(api.activeWorkouts.replaceExercise, {
    workoutId,
    exerciseIndex: 0,
    exerciseId: benchCopy,
  });

  const view = await alice.query(api.activeWorkouts.exercises, {
    id: workoutId,
  });
  expect(view[0]?.previous).toMatchObject({
    note: "Last time",
    sets: [{ type: "normal", reps: 8, weight: 70, done: true }],
  });
});

test("activeWorkouts.create rejects a legacy routine embedding another user's exercise", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });
  const privateExercise = await seedExercise(t, {
    name: "Secret Curl",
    ownerId: aliceId,
  });
  // Seeded directly, bypassing routines.create's usability checks.
  const routineId = await seedRoutine(t, {
    ownerId: bobId,
    exercises: [privateExercise],
    exercisesData: [{}],
  });

  await expect(
    asUser(t, "clerk-bob").mutation(api.activeWorkouts.create, {
      id: routineId,
    }),
  ).rejects.toThrow(/not.*owner/i);
  expect(await collect(t, "activeWorkouts")).toHaveLength(0);
});

test("activeWorkouts.create starts a legacy routine with shorter exercisesData, padding missing entries", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const squat = await seedExercise(t, { name: "Squat" });
  // Seeded directly, bypassing routines.create: exercisesData is shorter
  // than exercises, as in routines saved before the parallel array was
  // enforced. The missing entry means no superset, not a start failure.
  const routineId = await seedRoutine(t, {
    ownerId: aliceId,
    exercises: [bench, squat],
    exercisesData: [{ superset: 0 }],
  });

  const workoutId = await asUser(t, "clerk-alice").mutation(
    api.activeWorkouts.create,
    { id: routineId },
  );
  const workout = await getDoc(t, "activeWorkouts", workoutId);

  expect(workout?.exercises).toHaveLength(2);
  expect(workout?.exercises[0]?.superset).toBe(0);
  expect(workout?.exercises[1]?.superset).toBeUndefined();
  // Starting must not rewrite the stored routine.
  expect((await getDoc(t, "routines", routineId))?.exercisesData).toEqual([
    { superset: 0 },
  ]);
});

test("activeWorkouts.create starts a legacy routine with no exercisesData", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const routineId = await seedRoutine(t, {
    ownerId: aliceId,
    exercises: [bench],
  });

  const workoutId = await asUser(t, "clerk-alice").mutation(
    api.activeWorkouts.create,
    { id: routineId },
  );
  const workout = await getDoc(t, "activeWorkouts", workoutId);

  expect(workout?.exercises).toHaveLength(1);
  expect(workout?.exercises[0]?.superset).toBeUndefined();
  // Starting must not rewrite the stored routine.
  expect(
    (await getDoc(t, "routines", routineId))?.exercisesData,
  ).toBeUndefined();
});

test("activeWorkouts.create starts a legacy routine with empty exercisesData", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const routineId = await seedRoutine(t, {
    ownerId: aliceId,
    exercises: [bench],
    exercisesData: [],
  });

  const workoutId = await asUser(t, "clerk-alice").mutation(
    api.activeWorkouts.create,
    { id: routineId },
  );
  const workout = await getDoc(t, "activeWorkouts", workoutId);

  expect(workout?.exercises).toHaveLength(1);
  expect(workout?.exercises[0]?.superset).toBeUndefined();
  expect((await getDoc(t, "routines", routineId))?.exercisesData).toEqual([]);
});

test("activeWorkouts.create truncates a longer exercisesData instead of failing", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  // A longer array should not occur (routines.create/update require an
  // exact match), but if one slips in, entries past the last exercise
  // have nothing to attach to and are dropped.
  const routineId = await seedRoutine(t, {
    ownerId: aliceId,
    exercises: [bench],
    exercisesData: [{ superset: 1 }, { superset: 2 }],
  });

  const workoutId = await asUser(t, "clerk-alice").mutation(
    api.activeWorkouts.create,
    { id: routineId },
  );
  const workout = await getDoc(t, "activeWorkouts", workoutId);

  expect(workout?.exercises).toHaveLength(1);
  expect(workout?.exercises[0]?.superset).toBe(1);
  expect((await getDoc(t, "routines", routineId))?.exercisesData).toEqual([
    { superset: 1 },
    { superset: 2 },
  ]);
});

test("activeWorkouts.create counts the refCount once per slot when a routine lists an exercise twice", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const routineId = await seedRoutine(t, {
    ownerId: aliceId,
    exercises: [bench, bench],
    exercisesData: [{}, {}],
  });

  await asUser(t, "clerk-alice").mutation(api.activeWorkouts.create, {
    id: routineId,
  });

  const immutables = await collect(t, "immutableExercises");
  expect(immutables).toHaveLength(1);
  expect(immutables[0]?.refCount).toBe(2);
});

test("activeWorkouts.get rejects anonymous and non-follower callers", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const workoutId = await startWithBench(t, "clerk-alice");

  await expect(
    t.query(api.activeWorkouts.get, { id: workoutId }),
  ).rejects.toThrow(/not authorized/i);
  await expect(
    asUser(t, "clerk-bob").query(api.activeWorkouts.get, { id: workoutId }),
  ).rejects.toThrow(/not authorized/i);
});

test("activeWorkouts.exercises rejects anonymous and non-follower callers", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const workoutId = await startWithBench(t, "clerk-alice");

  await expect(
    t.query(api.activeWorkouts.exercises, { id: workoutId }),
  ).rejects.toThrow(/not authorized/i);
  await expect(
    asUser(t, "clerk-bob").query(api.activeWorkouts.exercises, {
      id: workoutId,
    }),
  ).rejects.toThrow(/not authorized/i);
});

test("activeWorkouts.get returns the workout to the owner and to a follower", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });
  const workoutId = await startWithBench(t, "clerk-alice");

  expect(
    (
      await asUser(t, "clerk-alice").query(api.activeWorkouts.get, {
        id: workoutId,
      })
    )?._id,
  ).toBe(workoutId);

  await asUser(t, "clerk-bob").mutation(api.users.toggleFollow, {
    userId: aliceId,
  });
  expect(
    (
      await asUser(t, "clerk-bob").query(api.activeWorkouts.get, {
        id: workoutId,
      })
    )?._id,
  ).toBe(workoutId);
  expect(bobId).toBeTruthy();
});

test("activeWorkouts.exercises hides previous sets from followers but shows them to the owner", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const workoutId = await startWithBench(t, "clerk-alice");
  const immutableId = (await getDoc(t, "activeWorkouts", workoutId))
    ?.exercises[0]?.exercise as Id<"immutableExercises">;

  await t.run(async (baseCtx) => {
    const ctx = await runCtx(baseCtx);
    await ctx.table("pastExerciseSets").insert({
      userId: aliceId,
      exercise: immutableId,
      note: "Last time",
      sets: [{ type: "normal", reps: 8, weight: 70, done: true }],
    });
  });

  const ownerView = await asUser(t, "clerk-alice").query(
    api.activeWorkouts.exercises,
    { id: workoutId },
  );
  expect(ownerView[0]?.previous).toMatchObject({
    note: "Last time",
    sets: [{ type: "normal", reps: 8, weight: 70, done: true }],
  });

  await asUser(t, "clerk-bob").mutation(api.users.toggleFollow, {
    userId: aliceId,
  });
  const followerView = await asUser(t, "clerk-bob").query(
    api.activeWorkouts.exercises,
    { id: workoutId },
  );
  expect(followerView).toHaveLength(1);
  expect(followerView[0]?.previous.sets).toBeUndefined();
  expect(followerView[0]?.previous.note).toBeUndefined();
});

test("activeWorkouts.get returns null for a missing workout even when unauthenticated", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const workoutId = await startWorkout(t, "clerk-alice");
  await asUser(t, "clerk-alice").mutation(api.activeWorkouts.remove, {});

  expect(await t.query(api.activeWorkouts.get, { id: workoutId })).toBeNull();
});
