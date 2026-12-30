import { expect, test } from "vitest";
import { colorThemes, defaultColorTheme, isColorTheme } from "./color-themes";

test("isColorTheme accepts every registry id and the default", () => {
  for (const theme of colorThemes) {
    expect(isColorTheme(theme.id)).toBe(true);
  }
  expect(isColorTheme(defaultColorTheme)).toBe(true);
});

test("isColorTheme rejects unknown, empty and case-mismatched ids", () => {
  expect(isColorTheme("")).toBe(false);
  expect(isColorTheme("nonexistent")).toBe(false);
  expect(isColorTheme(colorThemes[0].id.toUpperCase())).toBe(false);
  // The bare :root/.dark fallback has no id and must not validate.
  expect(isColorTheme(":root")).toBe(false);
});

test("color theme registry has unique ids and complete palettes", () => {
  const ids = colorThemes.map((theme) => theme.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(colorThemes.length).toBeGreaterThan(0);
  for (const theme of colorThemes) {
    expect(theme.label).not.toBe("");
    for (const pair of [theme.light, theme.dark]) {
      expect(pair.accent).toMatch(/^#[0-9a-f]{6}$/i);
      expect(pair.secondary).toMatch(/^#[0-9a-f]{6}$/i);
    }
  }
});
