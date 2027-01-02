import { describe, expect, test } from "vitest";
import {
  chooseSwipeTarget,
  projectEndpoint,
  releaseVelocity,
  rubberBandOffset,
  springStep,
} from "./swipe";

describe("projectEndpoint", () => {
  test("projects a flick in its direction, scaled by decay", () => {
    // (v / 1000) * 0.998 / (1 - 0.998): -500px/s travels 249.5px.
    expect(projectEndpoint(-500)).toBeCloseTo(-249.5);
    expect(projectEndpoint(500)).toBeCloseTo(249.5);
    expect(projectEndpoint(-1000)).toBeLessThan(projectEndpoint(-500));
  });

  test("projects a stationary release nowhere", () => {
    expect(projectEndpoint(0)).toBe(0);
  });
});

describe("chooseSwipeTarget", () => {
  test("opens past halfway and closes before it", () => {
    expect(chooseSwipeTarget(-60, 0, 96)).toBe(-96);
    expect(chooseSwipeTarget(-40, 0, 96)).toBe(0);
  });

  test("a fast leftward flick opens from a shallow drag", () => {
    expect(chooseSwipeTarget(-10, -600, 96)).toBe(-96);
  });

  test("a fast rightward flick closes from a deep drag", () => {
    expect(chooseSwipeTarget(-90, 600, 96)).toBe(0);
  });
});

describe("rubberBandOffset", () => {
  test("passes offsets inside the bounds through unchanged", () => {
    expect(rubberBandOffset(0, 96)).toBe(0);
    expect(rubberBandOffset(-48, 96)).toBe(-48);
    expect(rubberBandOffset(-96, 96)).toBe(-96);
  });

  test("resists dragging past either bound", () => {
    expect(rubberBandOffset(40, 96)).toBeGreaterThan(0);
    expect(rubberBandOffset(40, 96)).toBeLessThan(40);
    expect(rubberBandOffset(-140, 96)).toBeLessThan(-96);
    expect(rubberBandOffset(-140, 96)).toBeGreaterThan(-140);
  });
});

describe("releaseVelocity", () => {
  test("is zero without two samples", () => {
    expect(releaseVelocity([])).toBe(0);
    expect(releaseVelocity([{ x: 10, t: 0 }])).toBe(0);
  });

  test("measures px/s from the recent window", () => {
    expect(
      releaseVelocity([
        { x: 100, t: 0 },
        { x: 80, t: 100 },
      ]),
    ).toBe(-200);
  });
});

describe("springStep", () => {
  test("moves toward the target", () => {
    const next = springStep({ offset: 0, velocity: 0 }, -96, 1 / 60, 380, 30);
    expect(next.offset).toBeLessThan(0);
    expect(next.settled).toBe(false);
  });

  test("carries the incoming velocity (no brick wall on reversal)", () => {
    const withVelocity = springStep(
      { offset: -96, velocity: 600 },
      0,
      1 / 60,
      380,
      30,
    );
    const withoutVelocity = springStep(
      { offset: -96, velocity: 0 },
      0,
      1 / 60,
      380,
      30,
    );
    expect(withVelocity.offset).toBeGreaterThan(withoutVelocity.offset);
  });

  test("settles by snapping to the target once close and slow", () => {
    expect(
      springStep({ offset: -95.9, velocity: 0 }, -96, 1 / 60, 380, 30),
    ).toEqual({ offset: -96, velocity: 0, settled: true });
  });
});
