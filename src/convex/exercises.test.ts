import { expect, test } from "vitest";
import { api } from "./_generated/api";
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

test("exercises.create stores the exercise owned by the caller", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });

  const exerciseId = await asUser(t, "clerk-alice").mutation(
    api.exercises.create,
    {
      name: "Bench Press",
      equipment: "barbell",
      muscleGroups: [{ muscleGroup: "chest", weight: 1 }],
      exerciseType: "weight & reps",
    },
  );

  expect(await getDoc(t, "exercises", exerciseId)).toMatchObject({
    name: "Bench Press",
    equipment: "barbell",
    ownerId: userId,
    exerciseType: "weight & reps",
  });
});

test("exercises.create trims the name and rejects empty / whitespace-only names", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  const exerciseId = await alice.mutation(api.exercises.create, {
    name: "  Bench Press  ",
    equipment: "barbell",
    muscleGroups: [],
    exerciseType: "weight & reps",
  });
  expect(await getDoc(t, "exercises", exerciseId)).toMatchObject({
    name: "Bench Press",
  });

  for (const name of ["", "   ", "\t\n"]) {
    await expect(
      alice.mutation(api.exercises.create, {
        name,
        equipment: "barbell",
        muscleGroups: [],
        exerciseType: "weight & reps",
      }),
    ).rejects.toThrow("Exercise name must not be empty");
  }
});

test("exercises.create throws when unauthenticated", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.mutation(api.exercises.create, {
      name: "Bench Press",
      equipment: "barbell",
      muscleGroups: [],
      exerciseType: "weight & reps",
    }),
  ).rejects.toThrow("Can't get current user");
});

test("exercises.builtin returns only unowned exercises", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  await seedExercise(t, { name: "Builtin Pushup", ownerId: undefined });
  await seedExercise(t, {
    name: "Alice's Press",
    ownerId: userId,
  });

  const builtin = await t.query(api.exercises.builtin, {});

  expect(builtin).toHaveLength(1);
  expect(builtin[0]).toMatchObject({ name: "Builtin Pushup" });
});

test("exercises.custom returns only the caller's exercises and an empty array for guests", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  await seedExercise(t, { name: "Alice's Press", ownerId: userId });
  await seedExercise(t, {
    name: "Bob's Press",
    ownerId: (await collect(t, "users"))[1]!._id,
  });
  await seedExercise(t, { name: "Builtin Pushup" });

  const custom = await asUser(t, "clerk-alice").query(api.exercises.custom, {});
  expect(custom).toHaveLength(1);
  expect(custom[0]).toMatchObject({ name: "Alice's Press" });

  expect(await t.query(api.exercises.custom, {})).toEqual([]);
});
