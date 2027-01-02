import { expect, test } from "vitest";
import schema from "./schema";
import { collect, convexTest, modules, runCtx } from "./setup.testing";

const SNAPSHOT = {
  name: "Bench Press",
  equipment: "barbell" as const,
  muscleGroups: [{ muscleGroup: "chest" as const, weight: 1 }],
  exerciseType: "weight & reps" as const,
};

test("immutableExercises.exercise is unique: a duplicate snapshot insert is rejected", async () => {
  const t = convexTest(schema, modules);

  await t.run(async (baseCtx) => {
    const ctx = await runCtx(baseCtx);
    await ctx.table("immutableExercises").insert({
      exercise: SNAPSHOT,
      refCount: 1,
    });
  });

  await expect(
    t.run(async (baseCtx) => {
      const ctx = await runCtx(baseCtx);
      return await ctx.table("immutableExercises").insert({
        exercise: SNAPSHOT,
        refCount: 1,
      });
    }),
  ).rejects.toThrow(/duplicate document with field "exercise"/);
  expect(await collect(t, "immutableExercises")).toHaveLength(1);
});
