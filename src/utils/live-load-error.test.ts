import { expect, test } from "vitest";
import {
  NOT_AUTHORIZED_MESSAGE,
  classifyLiveLoadError,
} from "./live-load-error";

test("classifyLiveLoadError returns null when there is no error", () => {
  expect(classifyLiveLoadError(null)).toBeNull();
  expect(classifyLiveLoadError(undefined)).toBeNull();
  expect(classifyLiveLoadError("")).toBeNull();
});

test("classifyLiveLoadError matches the server's not-authorized message", () => {
  // The throw sites in activeWorkouts.ts import this constant, so the
  // discrimination cannot silently break when the message is reworded.
  expect(classifyLiveLoadError(NOT_AUTHORIZED_MESSAGE)).toBe("unauthorized");
  expect(classifyLiveLoadError(`Error: ${NOT_AUTHORIZED_MESSAGE}`)).toBe(
    "unauthorized",
  );
});

test("classifyLiveLoadError marks the owner-or-follower gate as unauthorized", () => {
  expect(classifyLiveLoadError("Not authorized to view this workout")).toBe(
    "unauthorized",
  );
  // Case-insensitive, but only the server's message — a bare
  // "NOT AUTHORIZED" fragment is not enough.
  expect(classifyLiveLoadError("NOT AUTHORIZED")).toBe("generic");
  expect(classifyLiveLoadError("NOT AUTHORIZED TO VIEW THIS WORKOUT")).toBe(
    "unauthorized",
  );
  expect(
    classifyLiveLoadError("Error: not authorized to view this workout"),
  ).toBe("unauthorized");
});

test("classifyLiveLoadError marks any other failure as generic", () => {
  expect(classifyLiveLoadError("Network error")).toBe("generic");
  expect(classifyLiveLoadError("Failed to load workout")).toBe("generic");
  expect(classifyLiveLoadError("unauthorizedx")).toBe("generic");
});
