import { expect, test } from "vitest";
import {
  expireViewerWindow,
  initialViewerWindow,
  isViewerUnknown,
  viewerWindowFor,
} from "./viewer-window";

const KNOWN_VIEWER = {
  isAuthLoading: false,
  user: { _id: "user_1" },
  isAuthenticated: true,
};

test("viewerWindowFor is a no-op for the current workout", () => {
  const state = initialViewerWindow("A");
  expect(viewerWindowFor(state, "A")).toBe(state);
});

test("viewerWindowFor re-arms on A -> B", () => {
  const expired = expireViewerWindow(initialViewerWindow("A"), "A");
  expect(viewerWindowFor(expired, "B")).toEqual({
    prevWorkoutId: "B",
    expiredWorkoutId: null,
  });
});

test("viewerWindowFor re-arms when revisiting a workout (A -> B -> A)", () => {
  const toB = viewerWindowFor(initialViewerWindow("A"), "B");
  const expiredB = expireViewerWindow(toB, "B");
  // The expiry recorded for B must not leak into the return to A.
  expect(viewerWindowFor(expiredB, "A")).toEqual({
    prevWorkoutId: "A",
    expiredWorkoutId: null,
  });
});

test("an expiry recorded for one workout does not suppress another", () => {
  const state = expireViewerWindow(initialViewerWindow("A"), "A");
  expect(
    isViewerUnknown(state, "B", { ...KNOWN_VIEWER, user: undefined }),
  ).toBe(true);
  expect(
    isViewerUnknown(state, "A", { ...KNOWN_VIEWER, user: undefined }),
  ).toBe(false);
});

test("isViewerUnknown suppresses while auth is loading or users.current is pending", () => {
  const state = initialViewerWindow("A");
  expect(
    isViewerUnknown(state, "A", { ...KNOWN_VIEWER, isAuthLoading: true }),
  ).toBe(true);
  expect(
    isViewerUnknown(state, "A", { ...KNOWN_VIEWER, user: undefined }),
  ).toBe(true);
});

test("isViewerUnknown suppresses an authenticated viewer whose users row has not synced", () => {
  const state = initialViewerWindow("A");
  expect(isViewerUnknown(state, "A", { ...KNOWN_VIEWER, user: null })).toBe(
    true,
  );
  // Signed-out viewers (no token) surface the error immediately.
  expect(
    isViewerUnknown(state, "A", {
      isAuthLoading: false,
      user: null,
      isAuthenticated: false,
    }),
  ).toBe(false);
});

test("isViewerUnknown is false for a synced viewer", () => {
  expect(isViewerUnknown(initialViewerWindow("A"), "A", KNOWN_VIEWER)).toBe(
    false,
  );
});

test("expiry ends suppression even while the viewer is still unknown", () => {
  const state = expireViewerWindow(initialViewerWindow("A"), "A");
  expect(isViewerUnknown(state, "A", { ...KNOWN_VIEWER, user: null })).toBe(
    false,
  );
});
