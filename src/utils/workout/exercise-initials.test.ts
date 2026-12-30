import { describe, expect, test } from "vitest";
import { exerciseInitials } from "./exercise-initials";

describe("exerciseInitials", () => {
  test("takes the first letter of the first two words", () => {
    expect(exerciseInitials("Bench Press")).toBe("BP");
    expect(exerciseInitials("Lat pull down")).toBe("LP");
    expect(exerciseInitials("Romanian Deadlift")).toBe("RD");
    expect(exerciseInitials("Weighted Dip")).toBe("WD");
    expect(exerciseInitials("Barbell Bench Press")).toBe("BB");
    expect(exerciseInitials("Dumbbell Lateral Raise")).toBe("DL");
  });

  test("ignores words past the second", () => {
    expect(exerciseInitials("Seated Cable Chest Press")).toBe("SC");
    expect(exerciseInitials("Standing Barbell Calf Raise")).toBe("SB");
  });

  test("uppercases regardless of input case", () => {
    expect(exerciseInitials("bench press")).toBe("BP");
    expect(exerciseInitials("bENCH pRESS")).toBe("BP");
    expect(exerciseInitials("lat pull down")).toBe("LP");
  });

  test("splits hyphenated names", () => {
    expect(exerciseInitials("Pull-Up")).toBe("PU");
    expect(exerciseInitials("Pull Up")).toBe("PU");
    expect(exerciseInitials("1-Leg Romanian Deadlift")).toBe("LR");
  });

  test("ignores parenthetical qualifiers", () => {
    expect(exerciseInitials("Bench Press (Barbell)")).toBe("BP");
    expect(exerciseInitials("Cable Fly (Low to High)")).toBe("CF");
    expect(exerciseInitials("Deadlift (Conventional)")).toBe("DC");
  });

  test("uses the first two letters for single-word names", () => {
    expect(exerciseInitials("Deadlift")).toBe("DE");
    expect(exerciseInitials("Squat")).toBe("SQ");
    expect(exerciseInitials("Plank")).toBe("PL");
    expect(exerciseInitials("Curl")).toBe("CU");
    expect(exerciseInitials("Lat Pulldown")).toBe("LP");
  });

  test("collapses extra and leading/trailing whitespace", () => {
    expect(exerciseInitials("  Bench   Press  ")).toBe("BP");
    expect(exerciseInitials("\tPull\nUp")).toBe("PU");
  });

  test("skips leading numbers", () => {
    expect(exerciseInitials("45° Incline Bench Press")).toBe("IB");
    expect(exerciseInitials("45 Degree Incline Press")).toBe("DI");
  });

  test("skips stop words when meaningful words remain", () => {
    expect(exerciseInitials("The Bench Press")).toBe("BP");
    expect(exerciseInitials("Press with Bands")).toBe("PB");
    expect(exerciseInitials("Bench Press and Fly")).toBe("BP");
  });

  test("falls back to the first two letters when only a stop word precedes", () => {
    expect(exerciseInitials("The Press")).toBe("PR");
  });

  test("handles a single-letter name", () => {
    expect(exerciseInitials("A")).toBe("A");
  });

  test("preserves non-ASCII letters", () => {
    expect(exerciseInitials("Überziehen")).toBe("ÜB");
  });

  test("returns ? for names without letters", () => {
    expect(exerciseInitials("")).toBe("?");
    expect(exerciseInitials("   ")).toBe("?");
    expect(exerciseInitials("---")).toBe("?");
    expect(exerciseInitials("42")).toBe("?");
    expect(exerciseInitials("42 99")).toBe("?");
  });

  test("returns exactly two letters for ordinary names", () => {
    for (const name of [
      "Bench Press",
      "Pull-Up",
      "Lat pull down",
      "Deadlift",
      "Squat",
      "Dumbbell Lateral Raise",
    ]) {
      expect(exerciseInitials(name)).toHaveLength(2);
    }
  });
});
