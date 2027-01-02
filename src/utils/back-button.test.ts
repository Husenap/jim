import { describe, expect, test } from "vitest";
import { shouldUseFallback } from "./back-button";

describe("shouldUseFallback", () => {
  test("falls back on a single history entry", () => {
    expect(shouldUseFallback(1)).toBe(true);
  });

  test("falls back on an empty history", () => {
    expect(shouldUseFallback(0)).toBe(true);
  });

  test("goes back when a previous entry exists", () => {
    expect(shouldUseFallback(2)).toBe(false);
    expect(shouldUseFallback(10)).toBe(false);
  });
});
