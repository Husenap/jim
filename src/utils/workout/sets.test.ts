import { describe, expect, test } from "vitest";
import type { ExerciseFieldsType, SetDataType } from "@/convex/schema";
import countSets, { updateSetData } from "./sets";

function makeSet(partial: Partial<SetDataType> = {}): SetDataType {
  return { type: "normal", done: false, ...partial };
}

function makeExercise(
  partial: Partial<ExerciseFieldsType> & { sets: SetDataType[] },
): { exercise: ExerciseFieldsType; sets: SetDataType[] } {
  return {
    exercise: {
      name: "Bench Press",
      equipment: "barbell",
      muscleGroups: [{ muscleGroup: "chest", weight: 1 }],
      exerciseType: "weight & reps",
      ...partial,
    } as ExerciseFieldsType,
    sets: partial.sets,
  };
}

describe("countSets", () => {
  test("returns 0 for undefined or empty input", () => {
    expect(countSets(undefined)).toBe(0);
    expect(countSets([])).toBe(0);
  });

  test("counts every set by default", () => {
    const exercises = [
      makeExercise({ sets: [makeSet(), makeSet({ done: true })] }),
      makeExercise({ sets: [makeSet()] }),
    ];
    expect(countSets(exercises)).toBe(3);
  });

  test("onlyCompleted counts only done sets", () => {
    const exercises = [
      makeExercise({
        sets: [makeSet({ done: true }), makeSet(), makeSet({ done: true })],
      }),
    ];
    expect(countSets(exercises, true)).toBe(2);
    expect(countSets(exercises, false)).toBe(3);
  });
});

describe("updateSetData", () => {
  test("patches reps, weight and done, preserving the set type", () => {
    const sets = [makeSet({ type: "warmup" })];
    updateSetData(sets, 0, { reps: 10, weight: 60, done: true });
    expect(sets[0]).toEqual({
      type: "warmup",
      reps: 10,
      weight: 60,
      done: true,
    });
  });

  test("backfills missing reps and weight from the previous set when marking done", () => {
    const sets = [makeSet({ reps: 12, weight: 50, done: true }), makeSet()];
    updateSetData(sets, 1, { done: true });
    expect(sets[1]).toEqual({
      type: "normal",
      reps: 12,
      weight: 50,
      done: true,
    });
  });

  test("backfills only the missing fields when marking done", () => {
    const sets = [
      makeSet({ reps: 12, weight: 50, done: true }),
      makeSet({ weight: 55 }),
    ];
    updateSetData(sets, 1, { done: true });
    expect(sets[1]).toEqual({
      type: "normal",
      weight: 55,
      reps: 12,
      done: true,
    });
  });

  test("defaults backfilled values to 0 on the first set", () => {
    const sets = [makeSet()];
    updateSetData(sets, 0, { done: true });
    expect(sets[0]).toEqual({ type: "normal", reps: 0, weight: 0, done: true });
  });

  test("does not backfill when done is not true", () => {
    const sets = [makeSet({ reps: 12, weight: 50, done: true }), makeSet()];
    updateSetData(sets, 1, { reps: 8 });
    expect(sets[1]).toEqual({ type: "normal", reps: 8, done: false });
    expect(sets[1]?.weight).toBeUndefined();
  });

  test("sanitises non-finite reps and weight to undefined, overwriting stored values", () => {
    const sets = [makeSet({ reps: 10, weight: 60, done: true })];
    // TODO: pinning current behaviour — a defined-but-non-finite value is
    // sanitised to undefined and overwrites the stored value instead of
    // preserving it.
    updateSetData(sets, 0, {
      reps: Number.NaN,
      weight: Number.POSITIVE_INFINITY,
    });
    expect(sets[0]?.reps).toBeUndefined();
    expect(sets[0]?.weight).toBeUndefined();
  });
});
