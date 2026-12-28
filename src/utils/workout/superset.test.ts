import { describe, expect, test } from "vitest";
import GetSupersetColor, { supersetRingClasses } from "./superset";

describe("GetSupersetColor", () => {
  test("maps superset indices 0-4 to colours in order", () => {
    expect(GetSupersetColor(0)).toBe("accent");
    expect(GetSupersetColor(1)).toBe("default");
    expect(GetSupersetColor(2)).toBe("success");
    expect(GetSupersetColor(3)).toBe("warning");
    expect(GetSupersetColor(4)).toBe("danger");
  });

  test("wraps around after the last colour", () => {
    expect(GetSupersetColor(5)).toBe("accent");
    expect(GetSupersetColor(9)).toBe("danger");
    expect(GetSupersetColor(10)).toBe("accent");
  });

  test("supersetRingClasses maps every color to a static ring class", () => {
    expect(supersetRingClasses.accent).toBe("ring-accent");
    expect(supersetRingClasses.default).toBe("ring-default");
    expect(supersetRingClasses.success).toBe("ring-success");
    expect(supersetRingClasses.warning).toBe("ring-warning");
    expect(supersetRingClasses.danger).toBe("ring-danger");
  });

  test("returns undefined for negative supersets", () => {
    // TODO: pinning current behaviour — negative % stays negative, so the
    // lookup misses; superset checks must use !== undefined (0 is valid).
    expect(GetSupersetColor(-1)).toBeUndefined();
  });
});
