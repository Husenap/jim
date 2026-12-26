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

  // TODO: pinning current behaviour — remove silently returns for
  // non-owners instead of throwing.
  await asUser(t, "clerk-bob").mutation(api.routines.remove, { id: routineId });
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
  expect(userId).toBeTruthy();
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

  const routines = await asUser(t, "clerk-alice").query(
    api.routines.custom,
    {},
  );
  expect(routines).toHaveLength(1);
  expect(routines[0]?.exercises).toHaveLength(1);
});
