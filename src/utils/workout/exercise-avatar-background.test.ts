import { describe, expect, test } from "vitest";
import {
  EXERCISE_AVATAR_BACKGROUNDS,
  exerciseAvatarBackground,
  exerciseAvatarBackgroundIndex,
} from "./exercise-avatar-background";

describe("exerciseAvatarBackgroundIndex", () => {
  test("is stable for the same initials", () => {
    for (const initials of ["BP", "PU", "LP", "DE", "SQ", "DL"]) {
      expect(exerciseAvatarBackgroundIndex(initials)).toBe(
        exerciseAvatarBackgroundIndex(initials),
      );
    }
  });

  test("is case-insensitive and ignores surrounding whitespace", () => {
    expect(exerciseAvatarBackgroundIndex("bp")).toBe(
      exerciseAvatarBackgroundIndex("BP"),
    );
    expect(exerciseAvatarBackgroundIndex("  Pu ")).toBe(
      exerciseAvatarBackgroundIndex("PU"),
    );
  });

  test("always lands inside the background list", () => {
    for (let a = 65; a <= 90; a++) {
      for (let b = 65; b <= 90; b++) {
        const index = exerciseAvatarBackgroundIndex(String.fromCharCode(a, b));
        expect(index).toBeGreaterThanOrEqual(0);
        expect(index).toBeLessThan(EXERCISE_AVATAR_BACKGROUNDS.length);
      }
    }
  });

  test("spreads two-letter combinations across the backgrounds", () => {
    const used = new Set<number>();
    for (let a = 65; a <= 90; a++) {
      for (let b = 65; b <= 90; b++) {
        used.add(exerciseAvatarBackgroundIndex(String.fromCharCode(a, b)));
      }
    }
    expect(used.size).toBeGreaterThan(10);
  });
});

describe("exerciseAvatarBackground", () => {
  test("returns the entry at the hashed index", () => {
    expect(exerciseAvatarBackground("BP")).toBe(
      EXERCISE_AVATAR_BACKGROUNDS[exerciseAvatarBackgroundIndex("BP")],
    );
    expect(exerciseAvatarBackground("PU")).toBe(
      EXERCISE_AVATAR_BACKGROUNDS[exerciseAvatarBackgroundIndex("PU")],
    );
  });

  test("returns null for empty initials", () => {
    expect(exerciseAvatarBackground("")).toBeNull();
    expect(exerciseAvatarBackground("   ")).toBeNull();
  });

  test("every entry points at a local /avatars/<name>.jpg file", () => {
    const names = new Set<string>();
    for (const background of EXERCISE_AVATAR_BACKGROUNDS) {
      expect(background.src).toBe(`/avatars/${background.name}.jpg`);
      expect(names.has(background.name)).toBe(false);
      names.add(background.name);
    }
    expect(EXERCISE_AVATAR_BACKGROUNDS).toHaveLength(14);
  });

  test("only black and purple use light text (measured contrast)", () => {
    const lightTextNames = EXERCISE_AVATAR_BACKGROUNDS.filter(
      (background) => !background.darkText,
    ).map((background) => background.name);
    expect(lightTextNames.sort()).toEqual(["black", "purple"]);
    // Purple passes neither color at center luminance, so it needs
    // the scrim; black passes with white alone.
    expect(
      EXERCISE_AVATAR_BACKGROUNDS.find(
        (background) => background.name === "purple",
      )?.scrim,
    ).toBe(true);
    expect(
      EXERCISE_AVATAR_BACKGROUNDS.find(
        (background) => background.name === "black",
      )?.scrim,
    ).toBe(false);
  });
});
