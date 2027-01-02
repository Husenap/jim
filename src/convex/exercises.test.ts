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

test("exercises.create enforces bodyweightFactor and muscleGroup weight ranges", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");
  const base = {
    name: "Bench Press",
    equipment: "barbell" as const,
    muscleGroups: [{ muscleGroup: "chest" as const, weight: 1 }],
    exerciseType: "weight & reps" as const,
  };

  for (const bodyweightFactor of [0, 0.01, 1.01, Number.NaN]) {
    await expect(
      alice.mutation(api.exercises.create, { ...base, bodyweightFactor }),
    ).rejects.toThrow(/bodyweightFactor/);
  }
  await expect(
    alice.mutation(api.exercises.create, {
      ...base,
      muscleGroups: [{ muscleGroup: "chest", weight: 1.5 }],
    }),
  ).rejects.toThrow(/muscleGroups weight/);
  await expect(
    alice.mutation(api.exercises.create, {
      ...base,
      muscleGroups: [{ muscleGroup: "chest", weight: -0.1 }],
    }),
  ).rejects.toThrow(/muscleGroups weight/);
  await expect(
    alice.mutation(api.exercises.create, { ...base, muscleGroups: [] }),
  ).rejects.toThrow(/at least one muscle group/);

  // Boundary values are accepted.
  await alice.mutation(api.exercises.create, {
    ...base,
    bodyweightFactor: 0.05,
  });
  await alice.mutation(api.exercises.create, { ...base, bodyweightFactor: 1 });
});

test("exercises.create trims the name and rejects empty / whitespace-only names", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");

  const exerciseId = await alice.mutation(api.exercises.create, {
    name: "  Bench Press  ",
    equipment: "barbell",
    muscleGroups: [{ muscleGroup: "chest" as const, weight: 1 }],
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
        muscleGroups: [{ muscleGroup: "chest" as const, weight: 1 }],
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
      muscleGroups: [{ muscleGroup: "chest" as const, weight: 1 }],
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
  // Plain docs, not raw Ents: no ent helper methods leak to clients.
  expect(builtin[0]).not.toHaveProperty("doc");
  expect(builtin[0]).not.toHaveProperty("edge");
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
  expect(custom[0]).not.toHaveProperty("doc");
  expect(custom[0]).not.toHaveProperty("edge");

  expect(await t.query(api.exercises.custom, {})).toEqual([]);
});
