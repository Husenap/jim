import { describe, expect, test } from "vitest";
import GetSupersetColor, {
  cleanupSupersetAfterRemoval,
  supersetRingClasses,
} from "./superset";

describe("cleanupSupersetAfterRemoval", () => {
  test("clears a sole survivor's superset", () => {
    expect(cleanupSupersetAfterRemoval([{ superset: 1 }])).toEqual([
      { superset: undefined },
    ]);
  });

  test("leaves groups with 2+ members untouched", () => {
    const input = [
      { superset: 0 },
      { superset: 0 },
      { superset: 1 },
      { superset: 1 },
    ];
    expect(cleanupSupersetAfterRemoval(input)).toEqual(input);
  });

  test("clears every single-member group, preserving other fields", () => {
    expect(
      cleanupSupersetAfterRemoval([
        { name: "a", superset: 2 },
        { name: "b" },
        { name: "c", superset: 3 },
      ]),
    ).toEqual([
      { name: "a", superset: undefined },
      { name: "b" },
      { name: "c", superset: undefined },
    ]);
  });

  test("does not mutate the input", () => {
    const input = [{ superset: 1 }];
    cleanupSupersetAfterRemoval(input);
    expect(input).toEqual([{ superset: 1 }]);
  });
});

describe("GetSupersetColor", () => {
  test("maps superset indices 0-4 to colours in order", () => {
    expect(GetSupersetColor(0)).toBe("superset-0");
    expect(GetSupersetColor(1)).toBe("superset-1");
    expect(GetSupersetColor(2)).toBe("superset-2");
    expect(GetSupersetColor(3)).toBe("superset-3");
    expect(GetSupersetColor(4)).toBe("superset-4");
  });

  test("wraps around after the last colour", () => {
    expect(GetSupersetColor(5)).toBe("superset-0");
    expect(GetSupersetColor(9)).toBe("superset-4");
    expect(GetSupersetColor(10)).toBe("superset-0");
  });

  test("supersetRingClasses maps every color to a static ring class", () => {
    expect(supersetRingClasses["superset-0"]).toBe("ring-superset-0");
    expect(supersetRingClasses["superset-1"]).toBe("ring-superset-1");
    expect(supersetRingClasses["superset-2"]).toBe("ring-superset-2");
    expect(supersetRingClasses["superset-3"]).toBe("ring-superset-3");
    expect(supersetRingClasses["superset-4"]).toBe("ring-superset-4");
  });

  test("wraps negative supersets into range", () => {
    expect(GetSupersetColor(-1)).toBe("superset-4");
    expect(GetSupersetColor(-5)).toBe("superset-0");
    expect(GetSupersetColor(-6)).toBe("superset-4");
  });
});
