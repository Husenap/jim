import { describe, expect, test } from "vitest";
import type {
  ExerciseFieldsType,
  ExerciseType,
  SetDataType,
} from "@/convex/schema";
import calculateVolume from "./volume";

function makeExercise(
  exerciseType: ExerciseType,
  sets: SetDataType[],
  partial: Partial<ExerciseFieldsType> = {},
) {
  return {
    exercise: {
      name: "Exercise",
      equipment: "barbell",
      muscleGroups: [{ muscleGroup: "chest", weight: 1 }],
      exerciseType,
      ...partial,
    } as ExerciseFieldsType,
    sets,
  };
}

function makeSet(partial: Partial<SetDataType> = {}): SetDataType {
  return { type: "normal", done: true, ...partial };
}

describe("calculateVolume", () => {
  test("returns 0 for undefined or empty input", () => {
    expect(calculateVolume(undefined)).toBe(0);
    expect(calculateVolume([])).toBe(0);
  });

  test("sums reps * weight for done weight & reps sets only", () => {
    const exercises = [
      makeExercise("weight & reps", [
        makeSet({ reps: 10, weight: 60 }),
        makeSet({ reps: 8, weight: 60, done: false }),
      ]),
    ];
    expect(calculateVolume(exercises)).toBe(600);
  });

  test("defaults missing reps and weight to 0", () => {
    const exercises = [
      makeExercise("weight & reps", [makeSet({}), makeSet({ reps: 5 })]),
    ];
    expect(calculateVolume(exercises)).toBe(0);
  });

  test("bodyweight reps uses bodyweight times the exercise factor", () => {
    const exercises = [
      makeExercise("bodyweight reps", [makeSet({ reps: 10 })], {
        bodyweightFactor: 0.5,
      }),
    ];
    expect(calculateVolume(exercises, 80)).toBe(400);
  });

  test("weighted bodyweight adds the set weight to the effective bodyweight", () => {
    const exercises = [
      makeExercise("weighted bodyweight", [makeSet({ reps: 10, weight: 20 })]),
    ];
    expect(calculateVolume(exercises, 80)).toBe(1000);
  });

  test("assisted bodyweight subtracts the set weight and clamps at zero", () => {
    const exercises = [
      makeExercise("assisted bodyweight", [
        makeSet({ reps: 10, weight: 20 }),
        makeSet({ reps: 10, weight: 100 }),
      ]),
    ];
    expect(calculateVolume(exercises, 80)).toBe(600);
  });

  test("unknown bodyweight: bodyweight reps and assisted sets contribute 0", () => {
    const exercises = [
      makeExercise("bodyweight reps", [makeSet({ reps: 10 })]),
      makeExercise("assisted bodyweight", [makeSet({ reps: 10, weight: 20 })]),
    ];
    expect(calculateVolume(exercises)).toBe(0);
  });

  test("unknown bodyweight: weighted bodyweight still counts the added weight", () => {
    const exercises = [
      makeExercise("weighted bodyweight", [makeSet({ reps: 10, weight: 20 })]),
    ];
    expect(calculateVolume(exercises)).toBe(200);
  });

  test("unknown bodyweight: weight & reps sets still count", () => {
    const exercises = [
      makeExercise("weight & reps", [makeSet({ reps: 8, weight: 60 })]),
    ];
    expect(calculateVolume(exercises)).toBe(480);
  });

  test("rounds the total to two decimals", () => {
    const exercises = [
      makeExercise("weight & reps", [makeSet({ reps: 3, weight: 0.1 })]),
    ];
    expect(calculateVolume(exercises)).toBe(0.3);
  });
});
