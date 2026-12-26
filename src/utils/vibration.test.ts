import { afterEach, describe, expect, test, vi } from "vitest";
import { vibrate, zap } from "./vibration";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("vibration", () => {
  test("zap vibrates with a single 50ms pattern", () => {
    const vibrateMock = vi.fn();
    vi.stubGlobal("navigator", { vibrate: vibrateMock });

    zap();

    expect(vibrateMock).toHaveBeenCalledTimes(1);
    expect(vibrateMock).toHaveBeenCalledWith([50]);
  });

  test("vibrate defaults to a single 50ms pattern", () => {
    const vibrateMock = vi.fn();
    vi.stubGlobal("navigator", { vibrate: vibrateMock });

    vibrate();

    expect(vibrateMock).toHaveBeenCalledWith([50]);
  });

  test("vibrate forwards a custom pattern", () => {
    const vibrateMock = vi.fn();
    vi.stubGlobal("navigator", { vibrate: vibrateMock });

    vibrate([10, 20, 30]);

    expect(vibrateMock).toHaveBeenCalledWith([10, 20, 30]);
  });

  test("does nothing when navigator has no vibrate method", () => {
    vi.stubGlobal("navigator", {});

    expect(() => vibrate()).not.toThrow();
    expect(() => zap()).not.toThrow();
  });
});
