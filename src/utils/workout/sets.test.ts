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

  test("preserves stored reps and weight when the patch carries non-finite values", () => {
    const sets = [makeSet({ reps: 10, weight: 60, done: true })];
    updateSetData(sets, 0, {
      reps: Number.NaN,
      weight: Number.POSITIVE_INFINITY,
    });
    expect(sets[0]?.reps).toBe(10);
    expect(sets[0]?.weight).toBe(60);
  });

  test("preserves only the non-finite field while patching the other", () => {
    const sets = [makeSet({ reps: 10, weight: 60, done: true })];
    updateSetData(sets, 0, { reps: Number.NaN, weight: 65 });
    expect(sets[0]?.reps).toBe(10);
    expect(sets[0]?.weight).toBe(65);
  });

  test("does not backfill a preserved value when marking done with non-finite input", () => {
    const sets = [
      makeSet({ reps: 12, weight: 50, done: true }),
      makeSet({ reps: 9, weight: 55 }),
    ];
    updateSetData(sets, 1, { reps: Number.NaN, done: true });
    expect(sets[1]?.reps).toBe(9);
    expect(sets[1]?.weight).toBe(55);
  });

  test("still backfills when a non-finite patch leaves no stored value", () => {
    const sets = [makeSet({ reps: 12, weight: 50, done: true }), makeSet()];
    updateSetData(sets, 1, { reps: Number.NaN, done: true });
    expect(sets[1]?.reps).toBe(12);
    expect(sets[1]?.weight).toBe(50);
  });

  test("clears stored weight and reps when the patch carries null", () => {
    const sets = [makeSet({ reps: 10, weight: 60, done: true })];
    updateSetData(sets, 0, { weight: null });
    expect(sets[0]).toEqual({
      type: "normal",
      reps: 10,
      done: true,
    });
    updateSetData(sets, 0, { reps: null });
    expect(sets[0]).toEqual({ type: "normal", done: true });
  });

  test("clearing a field that has no stored value adds no key", () => {
    const sets = [makeSet()];
    updateSetData(sets, 0, { weight: null, reps: null });
    expect(sets[0]).toEqual({ type: "normal", done: false });
  });

  test("an explicit clear wins over done backfill for the cleared field", () => {
    const sets = [
      makeSet({ reps: 12, weight: 50, done: true }),
      makeSet({ reps: 9, weight: 55 }),
    ];
    updateSetData(sets, 1, { weight: null, done: true });
    expect(sets[1]).toEqual({
      type: "normal",
      reps: 9,
      done: true,
    });
  });

  test("an explicit clear of reps wins over done backfill too", () => {
    const sets = [
      makeSet({ reps: 12, weight: 50, done: true }),
      makeSet({ reps: 9, weight: 55 }),
    ];
    updateSetData(sets, 1, { reps: null, done: true });
    expect(sets[1]).toEqual({
      type: "normal",
      weight: 55,
      done: true,
    });
  });

  test("explicitly undefined reps and weight preserve the stored values", () => {
    const sets = [makeSet({ reps: 10, weight: 60, done: true })];
    updateSetData(sets, 0, { reps: undefined, weight: undefined });
    expect(sets[0]).toEqual({
      type: "normal",
      reps: 10,
      weight: 60,
      done: true,
    });
  });

  test.each([-1, 99, 1.5])(
    "throws for an out-of-range setIndex (%s)",
    (setIndex) => {
      const sets = [makeSet()];
      expect(() => updateSetData(sets, setIndex, { done: true })).toThrow(
        /setIndex.*out of range/,
      );
      expect(sets).toEqual([makeSet()]);
    },
  );
});
