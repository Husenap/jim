import { describe, expect, test } from "vitest";
import { expandSickLeaveDays } from "./dates";

// Sick leaves are stored as UTC midnights, end-inclusive.
const start = Date.UTC(2025, 0, 15);
const end = Date.UTC(2025, 0, 17);

describe("expandSickLeaveDays", () => {
  test("expands an inclusive UTC range into local start-of-day dates", () => {
    const days = expandSickLeaveDays(start, end);
    expect(days.map((d) => d.toISODate())).toEqual([
      "2025-01-15",
      "2025-01-16",
      "2025-01-17",
    ]);
    for (const day of days) {
      expect(day.hour).toBe(0);
      expect(day.minute).toBe(0);
    }
  });

  test("toJSDate values are local midnights of the UTC ISO dates", () => {
    const days = expandSickLeaveDays(start, end);
    expect(days.map((d) => d.toJSDate().getDate())).toEqual([15, 16, 17]);
  });

  test("a single-day leave yields one day", () => {
    expect(expandSickLeaveDays(start, start).map((d) => d.toISODate())).toEqual(
      ["2025-01-15"],
    );
  });
});
