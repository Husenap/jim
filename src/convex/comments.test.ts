import { expect, test } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import {
  asUser,
  collect,
  convexTest,
  modules,
  seedExercise,
  seedUser,
} from "./setup.testing";

// Workouts.create rejects startTimes before 2020-01-01 or in the
// future, so fixtures use a fixed past timestamp.
const BASE_TIME = Date.UTC(2024, 0, 1, 12);

async function finishWorkout(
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
  await alice.mutation(api.activeWorkouts.updateSet, {
    id: activeWorkoutId,
    exerciseIndex: 0,
    setIndex: 0,
    setData: { reps: 10, weight: 60, done: true },
  });
  await alice.mutation(api.workouts.create, {
    activeWorkoutId,
    title: "Workout",
    startTime: BASE_TIME,
    endTime: BASE_TIME + 1_000,
  });
  return (await collect(t, "workouts"))[0]!._id;
}

test("comments.addComment stores a trimmed comment by the caller", async () => {
  const t = convexTest(schema, modules);
  const aliceId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);

  await asUser(t, "clerk-alice").mutation(api.comments.addComment, {
    text: "  Great session!  ",
    workoutId,
  });

  expect(await collect(t, "comments")).toEqual([
    expect.objectContaining({
      text: "Great session!",
      workoutId,
      authorId: aliceId,
    }),
  ]);
});

test("comments.addComment rejects empty and whitespace-only text", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);

  for (const text of ["", "   "]) {
    await expect(
      asUser(t, "clerk-alice").mutation(api.comments.addComment, {
        text,
        workoutId,
      }),
    ).rejects.toThrow(/must not be empty/);
  }
  expect(await collect(t, "comments")).toHaveLength(0);
});

test("comments.addComment throws when unauthenticated", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);

  await expect(
    t.mutation(api.comments.addComment, { text: "Hi", workoutId }),
  ).rejects.toThrow("Can't get current user");
});

test("comments.addComment throws for an unknown workout", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const workoutId = await finishWorkout(t, "clerk-alice", bench);
  await asUser(t, "clerk-alice").mutation(api.workouts.remove, {
    workoutId,
  });

  await expect(
    asUser(t, "clerk-alice").mutation(api.comments.addComment, {
      text: "Hi",
      workoutId,
    }),
  ).rejects.toThrow();
});
