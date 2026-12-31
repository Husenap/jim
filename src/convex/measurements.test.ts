import { expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import {
  asUser,
  collect,
  convexTest,
  modules,
  runCtx,
  seedExercise,
  seedUser,
} from "./setup.testing";
import { MAX_MEASUREMENT_WORKOUTS } from "./measurements";

// Workouts.create rejects startTimes before 2020-01-01 or in the
// future, so fixtures use a fixed past timestamp.
const BASE_TIME = Date.UTC(2024, 0, 1, 12);

async function finishWorkout(
  t: ReturnType<typeof convexTest>,
  externalId: string,
  {
    exerciseId,
    startTime,
    bodyweight,
  }: {
    exerciseId: Id<"exercises">;
    startTime: number;
    bodyweight?: number;
  },
) {
  const alice = asUser(t, externalId);
  const activeWorkoutId = await alice.mutation(api.activeWorkouts.create, {});
  if (bodyweight !== undefined) {
    await alice.mutation(api.activeWorkouts.setBodyweight, {
      workoutId: activeWorkoutId,
      bodyweight,
    });
  }
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId: activeWorkoutId,
    exerciseId,
  });
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: activeWorkoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: 10, weight: 60, done: true },
  });
  await alice.mutation(api.workouts.create, {
    activeWorkoutId,
    title: "Workout",
    startTime,
    endTime: startTime + 1_000,
  });
}

test("measurements.dates returns the caller's workout start times", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });

  await finishWorkout(t, "clerk-alice", {
    exerciseId: bench,
    startTime: BASE_TIME,
  });
  await finishWorkout(t, "clerk-bob", {
    exerciseId: bench,
    startTime: BASE_TIME + 1_000,
  });

  expect(
    await asUser(t, "clerk-alice").query(api.measurements.dates, {}),
  ).toEqual([BASE_TIME]);
});

test("measurements.bodyweight returns date and bodyweight pairs", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });

  await finishWorkout(t, "clerk-alice", {
    exerciseId: bench,
    startTime: BASE_TIME,
    bodyweight: 80,
  });

  expect(
    await asUser(t, "clerk-alice").query(api.measurements.bodyweight, {}),
  ).toEqual([{ date: BASE_TIME, bodyweight: 80 }]);
});

// The title below is the query's behaviour; workouts.create filters
// undone sets out of the snapshot, so through the public API only
// done sets are observable (see the TODO in the body).
test("measurements.setsPerMuscle counts sets with no done filter in the query", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const alice = asUser(t, "clerk-alice");

  const activeWorkoutId = await alice.mutation(api.activeWorkouts.create, {});
  await alice.mutation(api.activeWorkouts.addExercise, {
    workoutId: activeWorkoutId,
    exerciseId: bench,
  });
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
  // The second set stays undone.
  await alice.mutation(api.workouts.create, {
    activeWorkoutId,
    title: "Workout",
    startTime: BASE_TIME,
    endTime: BASE_TIME + 1_000,
  });

  const data = await alice.query(api.measurements.setsPerMuscle, {});

  // TODO: pinning current behaviour — workouts.create filters undone sets
  // out of the snapshot, so this query can only see done sets today; the
  // query itself has no done filter (see AGENTS.md), so a workout stored
  // with an undone set would be counted here.
  expect(data).toHaveLength(1);
  expect(data[0]?.exercises[0]?.numSets).toBe(1);
  expect(data[0]?.exercises[0]?.muscleGroups).toEqual([
    { muscleGroup: "chest", weight: 1 },
  ]);
});

test("measurements.dates returns the most recent workouts first", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });

  // Insert the later workout first, so insertion order disagrees with
  // startTime order.
  await finishWorkout(t, "clerk-alice", {
    exerciseId: bench,
    startTime: BASE_TIME + 10_000,
  });
  await finishWorkout(t, "clerk-alice", {
    exerciseId: bench,
    startTime: BASE_TIME,
  });

  expect(
    await asUser(t, "clerk-alice").query(api.measurements.dates, {}),
  ).toEqual([BASE_TIME + 10_000, BASE_TIME]);
});

test("measurements.setsPerMuscle skips exercises whose immutableExercises document is missing", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });

  await finishWorkout(t, "clerk-alice", {
    exerciseId: bench,
    startTime: BASE_TIME,
  });

  const finished = (await collect(t, "workouts"))[0]!;
  const immutableId = finished.exercises[0]!.exercise;
  await t.run(async (ctx) => {
    await ctx.db.delete("immutableExercises", immutableId);
  });

  const data = await asUser(t, "clerk-alice").query(
    api.measurements.setsPerMuscle,
    {},
  );
  expect(data).toHaveLength(1);
  expect(data[0]?.exercises).toEqual([]);
});

// Direct workout inserts (bypassing workouts.create) so a >cap history
// stays fast; exercises are empty, which dates/bodyweight/setsPerMuscle
// all tolerate. Insertion order is newest-startTime first, so creation
// order disagrees with startTime order: a read ordered by _creationTime
// (e.g. edge .order("desc")) would return the oldest workouts first.
async function seedWorkouts(
  t: ReturnType<typeof convexTest>,
  userId: Id<"users">,
  startTimes: number[],
) {
  await t.run(async (baseCtx) => {
    const ctx = await runCtx(baseCtx);
    for (const startTime of startTimes) {
      await ctx.table("workouts").insert({
        title: "Workout",
        exercises: [],
        userId,
        startTime,
        endTime: startTime + 1_000,
      });
    }
  });
}

test("measurements caps at MAX_MEASUREMENT_WORKOUTS most recent by startTime", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bobId = await seedUser(t, {
    externalId: "clerk-bob",
    username: "bob",
    name: "Bob",
  });

  const count = MAX_MEASUREMENT_WORKOUTS + 5;
  // Newest first on purpose (see seedWorkouts).
  const startTimes = Array.from(
    { length: count },
    (_, i) => BASE_TIME + (count - i) * 1_000,
  );
  await seedWorkouts(t, aliceId, startTimes);
  // Another user's newer workouts must not leak into Alice's results.
  await seedWorkouts(t, bobId, [
    BASE_TIME + 10_000_000,
    BASE_TIME + 10_001_000,
  ]);

  const dates = await asUser(t, "clerk-alice").query(
    api.measurements.dates,
    {},
  );
  expect(dates).toHaveLength(MAX_MEASUREMENT_WORKOUTS);
  expect(dates[0]).toBe(BASE_TIME + count * 1_000);
  expect(dates.at(-1)).toBe(BASE_TIME + 6 * 1_000);

  const perMuscle = await asUser(t, "clerk-alice").query(
    api.measurements.setsPerMuscle,
    {},
  );
  expect(perMuscle).toHaveLength(MAX_MEASUREMENT_WORKOUTS);
  expect(perMuscle[0]?.date).toBe(BASE_TIME + count * 1_000);
});

test("measurements queries throw when unauthenticated", async () => {
  const t = convexTest(schema, modules);

  await expect(t.query(api.measurements.dates, {})).rejects.toThrow(
    "Can't get current user",
  );
  await expect(t.query(api.measurements.bodyweight, {})).rejects.toThrow(
    "Can't get current user",
  );
  await expect(t.query(api.measurements.setsPerMuscle, {})).rejects.toThrow(
    "Can't get current user",
  );
});
