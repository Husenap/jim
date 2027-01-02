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
  seedRoutine,
  seedUser,
} from "./setup.testing";

test("routines.create stores the routine owned by the caller", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });

  const routineId = await asUser(t, "clerk-alice").mutation(
    api.routines.create,
    {
      name: "Push Day",
      exercises: [bench],
      exercisesData: [{ superset: 0 }],
    },
  );

  expect(await getDoc(t, "routines", routineId)).toMatchObject({
    name: "Push Day",
    exercises: [bench],
    ownerId: userId,
  });
});

test("routines.create/update trim and reject empty / whitespace-only names", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");
  const bench = await seedExercise(t, { name: "Bench Press" });

  const routineId = await alice.mutation(api.routines.create, {
    name: "  Push Day  ",
    exercises: [bench],
    exercisesData: [{ superset: 0 }],
  });
  expect(await getDoc(t, "routines", routineId)).toMatchObject({
    name: "Push Day",
  });

  for (const name of ["", "   "]) {
    await expect(
      alice.mutation(api.routines.create, {
        name,
        exercises: [bench],
        exercisesData: [{ superset: 0 }],
      }),
    ).rejects.toThrow("Routine name must not be empty");
    await expect(
      alice.mutation(api.routines.update, {
        routineId,
        name,
        exercises: [bench],
        exercisesData: [{ superset: 0 }],
      }),
    ).rejects.toThrow("Routine name must not be empty");
  }
});

test("routines.create/update reject non-integer or negative superset values", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const alice = asUser(t, "clerk-alice");
  const bench = await seedExercise(t, { name: "Bench Press" });

  const routineId = await alice.mutation(api.routines.create, {
    name: "Push Day",
    exercises: [bench],
    exercisesData: [{ superset: 0 }],
  });
  for (const superset of [-1, 1.5]) {
    await expect(
      alice.mutation(api.routines.create, {
        name: "Bad",
        exercises: [bench],
        exercisesData: [{ superset }],
      }),
    ).rejects.toThrow(/superset/);
    await expect(
      alice.mutation(api.routines.update, {
        routineId,
        name: "Bad",
        exercises: [bench],
        exercisesData: [{ superset }],
      }),
    ).rejects.toThrow(/superset/);
  }
});

test("routines.update renames the routine for its owner and throws for others", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const routineId = await asUser(t, "clerk-alice").mutation(
    api.routines.create,
    { name: "Push Day", exercises: [bench], exercisesData: [{}] },
  );

  await expect(
    asUser(t, "clerk-bob").mutation(api.routines.update, {
      routineId,
      name: "Hijacked",
      exercises: [bench],
      exercisesData: [{}],
    }),
  ).rejects.toThrow("You're not the owner of this routine!");

  await asUser(t, "clerk-alice").mutation(api.routines.update, {
    routineId,
    name: "Upper",
    exercises: [bench],
    exercisesData: [{}],
  });
  expect((await getDoc(t, "routines", routineId))?.name).toBe("Upper");
  expect(userId).toBeTruthy();
});

test("routines.remove deletes only the owner's routine", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const routineId = await asUser(t, "clerk-alice").mutation(
    api.routines.create,
    { name: "Push Day", exercises: [bench], exercisesData: [{}] },
  );

  await expect(
    asUser(t, "clerk-bob").mutation(api.routines.remove, { id: routineId }),
  ).rejects.toThrow("You're not the owner of this routine!");
  expect(await collect(t, "routines")).toHaveLength(1);

  await asUser(t, "clerk-alice").mutation(api.routines.remove, {
    id: routineId,
  });
  expect(await collect(t, "routines")).toHaveLength(0);
  expect(userId).toBeTruthy();
});

test("routines.get resolves exercise documents and throws for non-owners", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const routineId = await asUser(t, "clerk-alice").mutation(
    api.routines.create,
    { name: "Push Day", exercises: [bench], exercisesData: [{}] },
  );

  const routine = await asUser(t, "clerk-alice").query(api.routines.get, {
    routineId,
  });
  expect(routine.exercises).toHaveLength(1);
  expect(routine.exercises[0]).toMatchObject({ name: "Bench Press" });
  expect(routine).not.toHaveProperty("doc");
  expect(routine.exercises[0]).not.toHaveProperty("doc");

  await expect(
    asUser(t, "clerk-bob").query(api.routines.get, { routineId }),
  ).rejects.toThrow("You're not the owner of this routine!");
});

test("routines.custom returns the caller's routines with resolved exercises", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  await seedUser(t, { externalId: "clerk-bob", username: "bob", name: "Bob" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  await asUser(t, "clerk-alice").mutation(api.routines.create, {
    name: "Push Day",
    exercises: [bench],
    exercisesData: [{}],
  });

  const routines = await asUser(t, "clerk-alice").query(
    api.routines.custom,
    {},
  );

  expect(routines).toHaveLength(1);
  expect(routines[0]).toMatchObject({
    name: "Push Day",
    exercises: [expect.objectContaining({ name: "Bench Press" })],
  });
  expect(routines[0]).not.toHaveProperty("doc");
  expect(routines[0].exercises[0]).not.toHaveProperty("doc");
  expect(userId).toBeTruthy();
});

test("routines.create rejects another user's private exercise and accepts own and builtin exercises", async () => {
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
  const own = await seedExercise(t, { name: "Bob's Curl", ownerId: bobId });
  const builtin = await seedExercise(t, { name: "Bench Press" });
  const bob = asUser(t, "clerk-bob");

  await expect(
    bob.mutation(api.routines.create, {
      name: "Hijacked",
      exercises: [privateExercise],
      exercisesData: [{}],
    }),
  ).rejects.toThrow(/not.*owner|private|builtin/i);
  expect(await collect(t, "routines")).toHaveLength(0);

  await bob.mutation(api.routines.create, {
    name: "Legit",
    exercises: [own, builtin],
    exercisesData: [{}, {}],
  });
  expect(await collect(t, "routines")).toHaveLength(1);
});

test("routines.update rejects another user's private exercise", async () => {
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
  const own = await seedExercise(t, { name: "Bob's Curl", ownerId: bobId });
  const bob = asUser(t, "clerk-bob");
  const routineId = await bob.mutation(api.routines.create, {
    name: "Mine",
    exercises: [own],
    exercisesData: [{}],
  });

  await expect(
    bob.mutation(api.routines.update, {
      routineId,
      name: "Hijacked",
      exercises: [privateExercise],
      exercisesData: [{}],
    }),
  ).rejects.toThrow(/not.*owner|private|builtin/i);

  // The failed update leaves the routine untouched.
  const routines = await collect(t, "routines");
  expect(routines).toHaveLength(1);
  expect(routines[0]?.name).toBe("Mine");
  expect(routines[0]?.exercises).toEqual([own]);
});

test("routines.create and update reject a nonexistent exercise id", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const alice = asUser(t, "clerk-alice");
  const routineId = await alice.mutation(api.routines.create, {
    name: "Push Day",
    exercises: [bench],
    exercisesData: [{}],
  });
  // Delete the exercise directly, then reference the dangling id.
  await t.run(async (ctx) => {
    await ctx.db.delete("exercises", bench);
  });

  await expect(
    alice.mutation(api.routines.create, {
      name: "Dangling",
      exercises: [bench],
      exercisesData: [{}],
    }),
  ).rejects.toThrow(/does not exist/i);
  await expect(
    alice.mutation(api.routines.update, {
      routineId,
      name: "Dangling",
      exercises: [bench],
      exercisesData: [{}],
    }),
  ).rejects.toThrow(/does not exist/i);
});

test("routines.create and update reject mismatched exercises/exercisesData lengths", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const squat = await seedExercise(t, { name: "Squat" });
  const alice = asUser(t, "clerk-alice");

  await expect(
    alice.mutation(api.routines.create, {
      name: "Short",
      exercises: [bench, squat],
      exercisesData: [{}],
    }),
  ).rejects.toThrow(/exercisesData/);
  await expect(
    alice.mutation(api.routines.create, {
      name: "Long",
      exercises: [bench],
      exercisesData: [{}, {}],
    }),
  ).rejects.toThrow(/exercisesData/);

  const routineId = await alice.mutation(api.routines.create, {
    name: "Push Day",
    exercises: [bench],
    exercisesData: [{}],
  });
  await expect(
    alice.mutation(api.routines.update, {
      routineId,
      name: "Short",
      exercises: [bench, squat],
      exercisesData: [{}],
    }),
  ).rejects.toThrow(/exercisesData/);
});

test("routines.get/custom drop exercise ids whose document no longer exists", async () => {
  const t = convexTest(schema, modules);
  await seedUser(t, { externalId: "clerk-alice" });
  const bench = await seedExercise(t, { name: "Bench Press" });
  const squat = await seedExercise(t, { name: "Squat" });
  const routineId = await asUser(t, "clerk-alice").mutation(
    api.routines.create,
    {
      name: "Push Day",
      exercises: [bench, squat],
      exercisesData: [{}, {}],
    },
  );

  // Dangling id: routines.exercises is a plain id array with no
  // existence check, so a deleted exercise leaves a stale reference.
  await t.run(async (ctx) => {
    await ctx.db.delete("exercises", squat);
  });

  const routine = await asUser(t, "clerk-alice").query(api.routines.get, {
    routineId,
  });
  expect(routine.exercises).toHaveLength(1);
  expect(routine.exercises[0]).toMatchObject({ name: "Bench Press" });
  expect(routine).not.toHaveProperty("doc");
  expect(routine.exercises[0]).not.toHaveProperty("doc");

  const routines = await asUser(t, "clerk-alice").query(
    api.routines.custom,
    {},
  );
  expect(routines).toHaveLength(1);
  expect(routines[0]?.exercises).toHaveLength(1);
});

test("routines.create rejects mismatched exercisesData length before auth", async () => {
  const t = convexTest(schema, modules);

  await expect(
    t.mutation(api.routines.create, {
      name: "Push Day",
      exercises: [],
      exercisesData: [{}],
    }),
  ).rejects.toThrow(
    /exercisesData length \(1\) must match exercises length \(0\)/,
  );
});

test("routines.update rejects mismatched exercisesData length before auth", async () => {
  const t = convexTest(schema, modules);
  const userId = await seedUser(t, { externalId: "clerk-alice" });
  const routineId = await seedRoutine(t, { ownerId: userId, exercises: [] });

  await expect(
    t.mutation(api.routines.update, {
      routineId,
      name: "Push Day",
      exercises: [],
      exercisesData: [{}],
    }),
  ).rejects.toThrow(
    /exercisesData length \(1\) must match exercises length \(0\)/,
  );
});
