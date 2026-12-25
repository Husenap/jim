import { describe, expect, test } from "vitest";
import { humanReadableDuration, humanReadableTimeDiff } from "./time-diff";

const START = 1_700_000_000_000;
const SECOND = 1_000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe("humanReadableTimeDiff", () => {
  test("returns Now for equal times", () => {
    expect(humanReadableTimeDiff({ startTime: START, endTime: START })).toBe(
      "Now",
    );
  });

  test("accepts Date objects", () => {
    expect(
      humanReadableTimeDiff({
        startTime: new Date(START + 2 * MINUTE),
        endTime: new Date(START),
      }),
    ).toBe("2 minutes from now");
  });

  test("formats seconds with past and future tense", () => {
    expect(
      humanReadableTimeDiff({ startTime: START - SECOND, endTime: START }),
    ).toBe("A second ago");
    expect(
      humanReadableTimeDiff({ startTime: START - 30 * SECOND, endTime: START }),
    ).toBe("30 seconds ago");
    expect(
      humanReadableTimeDiff({ startTime: START + 90 * SECOND, endTime: START }),
    ).toBe("2 minutes from now");
  });

  test("formats minutes", () => {
    expect(
      humanReadableTimeDiff({ startTime: START - MINUTE, endTime: START }),
    ).toBe("A minute ago");
    expect(
      humanReadableTimeDiff({ startTime: START - 3 * MINUTE, endTime: START }),
    ).toBe("3 minutes ago");
  });

  test("formats hours", () => {
    expect(
      humanReadableTimeDiff({ startTime: START - HOUR, endTime: START }),
    ).toBe("An hour ago");
    expect(
      humanReadableTimeDiff({ startTime: START - 3 * HOUR, endTime: START }),
    ).toBe("3 hours ago");
  });

  test("formats days, with Yesterday/Tomorrow for a single day", () => {
    expect(
      humanReadableTimeDiff({ startTime: START - DAY, endTime: START }),
    ).toBe("Yesterday");
    expect(
      humanReadableTimeDiff({ startTime: START + DAY, endTime: START }),
    ).toBe("Tomorrow");
    expect(
      humanReadableTimeDiff({ startTime: START - 2 * DAY, endTime: START }),
    ).toBe("2 days ago");
  });

  test("formats months using a 30-day month", () => {
    expect(
      humanReadableTimeDiff({ startTime: START - 30 * DAY, endTime: START }),
    ).toBe("A month ago");
    expect(
      humanReadableTimeDiff({ startTime: START - 60 * DAY, endTime: START }),
    ).toBe("2 months ago");
  });

  test("formats years using a 360-day year", () => {
    expect(
      humanReadableTimeDiff({ startTime: START - 360 * DAY, endTime: START }),
    ).toBe("A year ago");
    expect(
      humanReadableTimeDiff({ startTime: START - 720 * DAY, endTime: START }),
    ).toBe("2 years ago");
  });
});

describe("humanReadableDuration", () => {
  test("formats seconds only", () => {
    expect(humanReadableDuration({ startTime: START, endTime: START })).toBe(
      "0s",
    );
    expect(
      humanReadableDuration({ startTime: START, endTime: START + SECOND }),
    ).toBe("1s");
    expect(
      humanReadableDuration({ startTime: START, endTime: START + 45 * SECOND }),
    ).toBe("45s");
  });

  test("formats minutes and seconds", () => {
    expect(
      humanReadableDuration({ startTime: START, endTime: START + 90 * SECOND }),
    ).toBe("1min 30s");
  });

  test("formats hours, minutes and seconds", () => {
    expect(
      humanReadableDuration({
        startTime: START,
        endTime: START + HOUR + MINUTE + SECOND,
      }),
    ).toBe("1h 1min 1s");
    expect(
      humanReadableDuration({ startTime: START, endTime: START + 2 * HOUR }),
    ).toBe("2h");
  });

  test("omits seconds when includeSeconds is false, unless there is nothing else", () => {
    expect(
      humanReadableDuration({
        startTime: START,
        endTime: START + 90 * SECOND,
        includeSeconds: false,
      }),
    ).toBe("1min");
    // TODO: pinning current behaviour — with no hours/minutes the seconds
    // part is always emitted, even when includeSeconds is false.
    expect(
      humanReadableDuration({
        startTime: START,
        endTime: START + 30 * SECOND,
        includeSeconds: false,
      }),
    ).toBe("30s");
  });

  test("uses the absolute difference", () => {
    expect(
      humanReadableDuration({ startTime: START + 90 * SECOND, endTime: START }),
    ).toBe("1min 30s");
  });

  test("accepts Date objects", () => {
    expect(
      humanReadableDuration({
        startTime: new Date(START),
        endTime: new Date(START + 2 * HOUR),
      }),
    ).toBe("2h");
  });
});
