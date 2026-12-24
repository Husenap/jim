import { describe, expect, test } from "vitest";
import { isBodyweightExercise, setDetailString } from "./exercise";

describe("isBodyweightExercise", () => {
  test("is true for the bodyweight exercise types", () => {
    expect(isBodyweightExercise("bodyweight reps")).toBe(true);
    expect(isBodyweightExercise("weighted bodyweight")).toBe(true);
    expect(isBodyweightExercise("assisted bodyweight")).toBe(true);
  });

  test("is false for weight & reps", () => {
    expect(isBodyweightExercise("weight & reps")).toBe(false);
  });
});

describe("setDetailString", () => {
  test("formats weight and reps when a weight is present", () => {
    expect(
      setDetailString({ type: "normal", reps: 10, weight: 60, done: true }),
    ).toBe("60kg x 10");
  });

  test("formats reps only when there is no weight", () => {
    expect(setDetailString({ type: "normal", reps: 15, done: true })).toBe(
      "15",
    );
  });

  test("treats a weight of 0 as no weight", () => {
    // TODO: pinning current behaviour — the weight check is truthiness,
    // so 0 falls through to the reps-only format.
    expect(
      setDetailString({ type: "normal", reps: 10, weight: 0, done: true }),
    ).toBe("10");
  });
});
