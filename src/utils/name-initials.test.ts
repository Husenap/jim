import { describe, expect, test } from "vitest";
import { nameInitials } from "./name-initials";

describe("nameInitials", () => {
  test("takes the first letter of the first two words", () => {
    expect(nameInitials("Jane Doe")).toBe("JD");
    expect(nameInitials("mary jane watson")).toBe("MJ");
  });

  test("ignores words past the second", () => {
    expect(nameInitials("John Ronald Reuel Tolkien")).toBe("JR");
  });

  test("handles a single word and empty input", () => {
    expect(nameInitials("Madonna")).toBe("M");
    expect(nameInitials("")).toBe("");
    expect(nameInitials("   ")).toBe("");
  });

  test("collapses repeated whitespace", () => {
    expect(nameInitials("  Jane   Doe  ")).toBe("JD");
  });
});
