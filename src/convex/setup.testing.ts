/// <reference types="vite/client" />

import { convexTest as baseConvexTest } from "convex-test";
import { entsTableFactory } from "convex-ents";
import { EntDefinition } from "convex-ents";
import { MutationCtx } from "./_generated/server";
import { SchemaDefinition, StorageActionWriter } from "convex/server";
import { Id, TableNames } from "./_generated/dataModel";
import { entDefinitions } from "./schema";
import type { Equipment, ExerciseType, WeightedMuscleGroup } from "./schema";

// Work around a TypeScript subtyping issue with Ents schemas, and pass the
// function modules explicitly because functions live in src/convex, not
// a top-level convex/ folder.
type GenericEntSchema = Record<string, EntDefinition>;

export function convexTest<Schema extends GenericEntSchema>(
  schema: SchemaDefinition<Schema, boolean>,
  modules?: Record<string, () => Promise<unknown>>,
) {
  return baseConvexTest(schema, modules);
}

// Negated patterns in an array: the old single-pattern extglob
// `!(*.*.*)` matched nothing under Vite 8. `.d.ts` files must stay
// out (they cannot be dynamically imported), and `*.test.ts` files
// are test code, not function modules.
export const modules = import.meta.glob([
  "./**/*.ts",
  "./**/*.js",
  "!./**/*.d.ts",
  "!./**/*.test.ts",
]);

// Use inside t.run() to get the ents `ctx.table` API.
export async function runCtx(
  ctx: MutationCtx & { storage: StorageActionWriter },
) {
  return {
    ...ctx,
    table: entsTableFactory(ctx, entDefinitions),
    db: undefined,
  };
}

type Test = ReturnType<typeof convexTest>;

export function asUser(t: Test, externalId: string) {
  return t.withIdentity({ subject: externalId });
}

export async function seedUser(
  t: Test,
  {
    externalId = "user-1",
    username = "alice",
    name = "Alice",
    bodyweight,
  }: {
    externalId?: string;
    username?: string;
    name?: string;
    bodyweight?: number;
  } = {},
) {
  return await t.run(async (baseCtx) => {
    const ctx = await runCtx(baseCtx);
    return await ctx.table("users").insert({
      username,
      name,
      externalId,
      bodyweight,
      pushSubscriptions: [],
    });
  });
}

export async function seedExercise(
  t: Test,
  {
    name = "Bench Press",
    equipment = "barbell" as Equipment,
    muscleGroups = [{ muscleGroup: "chest" as const, weight: 1 }],
    exerciseType = "weight & reps" as ExerciseType,
    bodyweightFactor,
    ownerId,
  }: {
    name?: string;
    equipment?: Equipment;
    muscleGroups?: WeightedMuscleGroup[];
    exerciseType?: ExerciseType;
    bodyweightFactor?: number;
    ownerId?: Id<"users">;
  } = {},
) {
  return await t.run(async (baseCtx) => {
    const ctx = await runCtx(baseCtx);
    return await ctx.table("exercises").insert({
      name,
      equipment,
      muscleGroups: [...muscleGroups],
      exerciseType,
      bodyweightFactor,
      ownerId,
    });
  });
}

export async function seedRoutine(
  t: Test,
  {
    ownerId,
    name = "Push Day",
    exercises,
    exercisesData,
  }: {
    ownerId: Id<"users">;
    name?: string;
    exercises: Id<"exercises">[];
    exercisesData?: { superset?: number }[];
  },
) {
  return await t.run(async (baseCtx) => {
    const ctx = await runCtx(baseCtx);
    return await ctx.table("routines").insert({
      name,
      exercises,
      exercisesData,
      ownerId,
    });
  });
}

export async function collect<TableName extends TableNames>(
  t: Test,
  table: TableName,
) {
  return await t.run(async (ctx) => await ctx.db.query(table).collect());
}

export async function getDoc<TableName extends TableNames>(
  t: Test,
  table: TableName,
  id: Id<TableName>,
) {
  return await t.run(async (ctx) => await ctx.db.get(table, id));
}

export async function getRefCount(t: Test, id: Id<"immutableExercises">) {
  return await t.run(async (baseCtx) => {
    const ctx = await runCtx(baseCtx);
    const immutableExercise = await ctx.table("immutableExercises").getX(id);
    return immutableExercise.refCount;
  });
}
