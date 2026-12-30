import { describe, expect, test } from "vitest";
import {
  dedupeConsecutiveBodyweights,
  firstOfEachBodyweightRun,
  parseBodyweightInput,
} from "./bodyweight";

const identity = (value: number) => value;

describe("parseBodyweightInput", () => {
  test("empty and whitespace-only input clear the value", () => {
    expect(parseBodyweightInput("")).toBeUndefined();
    expect(parseBodyweightInput("   ")).toBeUndefined();
  });

  test("positive finite numbers are accepted", () => {
    expect(parseBodyweightInput("80")).toBe(80);
    expect(parseBodyweightInput(" 80.5 ")).toBe(80.5);
    expect(parseBodyweightInput(".5")).toBe(0.5);
  });

  test("zero, negatives, and non-numeric input are invalid", () => {
    expect(parseBodyweightInput("0")).toBeNull();
    expect(parseBodyweightInput("0.0")).toBeNull();
    expect(parseBodyweightInput("-5")).toBeNull();
    expect(parseBodyweightInput("-0.1")).toBeNull();
    expect(parseBodyweightInput("abc")).toBeNull();
    expect(parseBodyweightInput(".")).toBeNull();
    expect(parseBodyweightInput("Infinity")).toBeNull();
  });

  test("hex and scientific notation are invalid", () => {
    expect(parseBodyweightInput("0x10")).toBeNull();
    expect(parseBodyweightInput("1e2")).toBeNull();
  });
});

describe("dedupeConsecutiveBodyweights", () => {
  test("returns an empty array unchanged", () => {
    expect(dedupeConsecutiveBodyweights([], identity)).toEqual([]);
  });

  test("keeps a single point unchanged", () => {
    expect(dedupeConsecutiveBodyweights([80], identity)).toEqual([80]);
  });

  test("keeps both points when there are only two, even if equal", () => {
    expect(dedupeConsecutiveBodyweights([80, 80], identity)).toEqual([80, 80]);
    expect(dedupeConsecutiveBodyweights([80, 85], identity)).toEqual([80, 85]);
  });

  test("collapses interior runs to their leftmost point", () => {
    // The example from the request: first and last are untouched,
    // interior runs keep only their first value.
    expect(
      dedupeConsecutiveBodyweights([2, 2, 3, 3, 3, 3, 4, 4], identity),
    ).toEqual([2, 2, 3, 4, 4]);
  });

  test("collapses an interior run of length two", () => {
    expect(dedupeConsecutiveBodyweights([1, 2, 2, 3], identity)).toEqual([
      1, 2, 3,
    ]);
  });

  test("handles a series of length three", () => {
    expect(dedupeConsecutiveBodyweights([1, 1, 2], identity)).toEqual([
      1, 1, 2,
    ]);
    expect(dedupeConsecutiveBodyweights([1, 2, 2], identity)).toEqual([
      1, 2, 2,
    ]);
    expect(dedupeConsecutiveBodyweights([1, 1, 1], identity)).toEqual([
      1, 1, 1,
    ]);
  });

  test("keeps runs at the ends when the interior has no duplicates", () => {
    expect(dedupeConsecutiveBodyweights([1, 1, 2, 2], identity)).toEqual([
      1, 1, 2, 2,
    ]);
  });

  test("keeps a fully equal series down to first, interior-first and last", () => {
    expect(dedupeConsecutiveBodyweights([5, 5, 5, 5], identity)).toEqual([
      5, 5, 5,
    ]);
  });

  test("keeps non-consecutive repeats", () => {
    expect(dedupeConsecutiveBodyweights([1, 2, 2, 2, 1], identity)).toEqual([
      1, 2, 1,
    ]);
  });

  test("leaves a series with no duplicates unchanged", () => {
    expect(dedupeConsecutiveBodyweights([80, 81, 82, 83], identity)).toEqual([
      80, 81, 82, 83,
    ]);
  });

  test("keeps the leftmost point of an interior run, by identity", () => {
    const points = [
      { date: 1, bodyweight: 80 },
      { date: 2, bodyweight: 85 },
      { date: 3, bodyweight: 85 },
      { date: 4, bodyweight: 85 },
      { date: 5, bodyweight: 90 },
    ];
    const result = dedupeConsecutiveBodyweights(
      points,
      ({ bodyweight }) => bodyweight,
    );
    expect(result).toEqual([
      { date: 1, bodyweight: 80 },
      { date: 2, bodyweight: 85 },
      { date: 5, bodyweight: 90 },
    ]);
    expect(result[0]).toBe(points[0]);
    expect(result[1]).toBe(points[1]);
    expect(result[2]).toBe(points[4]);
  });

  test("does not mutate the input array", () => {
    const input = [2, 2, 3, 3, 4];
    const result = dedupeConsecutiveBodyweights(input, identity);
    expect(input).toEqual([2, 2, 3, 3, 4]);
    expect(result).not.toBe(input);
    expect(result).toEqual([2, 2, 3, 4]);
  });
});

describe("firstOfEachBodyweightRun", () => {
  test("returns an empty array unchanged", () => {
    expect(firstOfEachBodyweightRun([], identity)).toEqual([]);
  });

  test("keeps a single point unchanged", () => {
    expect(firstOfEachBodyweightRun([80], identity)).toEqual([80]);
  });

  test("keeps only the first of a pair of equal values", () => {
    expect(firstOfEachBodyweightRun([80, 80], identity)).toEqual([80]);
  });

  test("handles a series of length three", () => {
    expect(firstOfEachBodyweightRun([1, 1, 2], identity)).toEqual([1, 2]);
    expect(firstOfEachBodyweightRun([1, 2, 2], identity)).toEqual([1, 2]);
    expect(firstOfEachBodyweightRun([1, 1, 1], identity)).toEqual([1]);
  });

  test("keeps only the first entry of each run", () => {
    expect(
      firstOfEachBodyweightRun([2, 2, 3, 3, 3, 3, 4, 4], identity),
    ).toEqual([2, 3, 4]);
  });

  test("collapses an all-equal series down to its first entry", () => {
    expect(firstOfEachBodyweightRun([5, 5, 5, 5], identity)).toEqual([5]);
  });

  test("keeps non-consecutive repeats", () => {
    expect(firstOfEachBodyweightRun([1, 2, 2, 1, 1, 2], identity)).toEqual([
      1, 2, 1, 2,
    ]);
  });

  test("leaves a series with no duplicates unchanged", () => {
    expect(firstOfEachBodyweightRun([80, 81, 82, 83], identity)).toEqual([
      80, 81, 82, 83,
    ]);
  });

  test("keeps the leftmost point of each run, by identity", () => {
    const points = [
      { date: 1, bodyweight: 80 },
      { date: 2, bodyweight: 80 },
      { date: 3, bodyweight: 85 },
      { date: 4, bodyweight: 85 },
      { date: 5, bodyweight: 90 },
    ];
    const result = firstOfEachBodyweightRun(
      points,
      ({ bodyweight }) => bodyweight,
    );
    expect(result).toEqual([
      { date: 1, bodyweight: 80 },
      { date: 3, bodyweight: 85 },
      { date: 5, bodyweight: 90 },
    ]);
    expect(result[0]).toBe(points[0]);
    expect(result[1]).toBe(points[2]);
    expect(result[2]).toBe(points[4]);
  });

  test("does not mutate the input array", () => {
    const input = [2, 2, 3, 3, 4];
    const result = firstOfEachBodyweightRun(input, identity);
    expect(input).toEqual([2, 2, 3, 3, 4]);
    expect(result).not.toBe(input);
    expect(result).toEqual([2, 3, 4]);
  });
});
