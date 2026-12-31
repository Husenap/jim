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

  test("formats an explicit weight of 0", () => {
    expect(
      setDetailString({ type: "normal", reps: 10, weight: 0, done: true }),
    ).toBe("0kg x 10");
  });
});
