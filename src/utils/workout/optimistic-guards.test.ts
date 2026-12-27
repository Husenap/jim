import { expect, test } from "vitest";
import { isExerciseIndexInRange, isSetIndexInRange } from "./optimistic-guards";

const exercises = [{ sets: [{}, {}] }, { sets: [{}] }, { sets: [] }];

test("isExerciseIndexInRange accepts in-range integer indices", () => {
  expect(isExerciseIndexInRange(exercises, 0)).toBe(true);
  expect(isExerciseIndexInRange(exercises, 2)).toBe(true);
});

test("isExerciseIndexInRange rejects out-of-range and non-integer indices", () => {
  expect(isExerciseIndexInRange(exercises, -1)).toBe(false);
  expect(isExerciseIndexInRange(exercises, 3)).toBe(false);
  expect(isExerciseIndexInRange(exercises, 0.5)).toBe(false);
  expect(isExerciseIndexInRange(exercises, Number.NaN)).toBe(false);
});

test("isSetIndexInRange checks the set against the given exercise", () => {
  expect(isSetIndexInRange(exercises, 0, 1)).toBe(true);
  expect(isSetIndexInRange(exercises, 1, 0)).toBe(true);
  expect(isSetIndexInRange(exercises, 0, 2)).toBe(false);
  expect(isSetIndexInRange(exercises, 2, 0)).toBe(false);
  expect(isSetIndexInRange(exercises, 5, 0)).toBe(false);
});

test("isSetIndexInRange rejects non-integer set indices", () => {
  expect(isSetIndexInRange(exercises, 0, -1)).toBe(false);
  expect(isSetIndexInRange(exercises, 0, 1.5)).toBe(false);
  expect(isSetIndexInRange(exercises, 0, Number.NaN)).toBe(false);
});

test("index guards reject empty caches", () => {
  expect(isExerciseIndexInRange([], 0)).toBe(false);
  expect(isSetIndexInRange([], 0, 0)).toBe(false);
});
