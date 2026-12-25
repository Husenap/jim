import { describe, expect, test } from "vitest";
import GetSupersetColor from "./superset";

describe("GetSupersetColor", () => {
  test("maps superset indices 0-4 to colours in order", () => {
    expect(GetSupersetColor(0)).toBe("primary");
    expect(GetSupersetColor(1)).toBe("secondary");
    expect(GetSupersetColor(2)).toBe("success");
    expect(GetSupersetColor(3)).toBe("warning");
    expect(GetSupersetColor(4)).toBe("danger");
  });

  test("wraps around after the last colour", () => {
    expect(GetSupersetColor(5)).toBe("primary");
    expect(GetSupersetColor(9)).toBe("danger");
    expect(GetSupersetColor(10)).toBe("primary");
  });

  test("returns undefined for negative supersets", () => {
    // TODO: pinning current behaviour — negative % stays negative, so the
    // lookup misses; superset checks must use !== undefined (0 is valid).
    expect(GetSupersetColor(-1)).toBeUndefined();
  });
});
